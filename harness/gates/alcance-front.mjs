#!/usr/bin/env node
// Presença de teste no front (BRIEF HARNESS-COBERTURA-FRONT §2.2 e §2.3). Hook e lógica pedem teste direto; componente e
// página pedem alcance por imports. As duas regras entram no ratchet (regras.mjs). Roda só com `git` e `node`.
//   node harness/gates/alcance-front.mjs --listar [--raiz <repo>]       o que está sem teste hoje
//   node harness/gates/alcance-front.mjs --base <ref> [--raiz <repo>]   hook ou lógica do baseline com linha executável
//                                                                       alterada reprova (o ratchet --base também roda)
// Saídas: 0 passa, 1 reprova, 2 uso errado ou ambiente.
// Limites: prova que há teste ligado ao arquivo, não que ele executa a linha alterada nem que assere o comportamento.
// A análise é por expressão regular: import só de tipo escrito sem `type` conta como import de valor.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { linhasAlteradas } from './diff-coverage.mjs';
import { classificarFront, lerConfig, semComentariosNasLinhas, soVisualQueDecide } from './front-papeis.mjs';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const BASELINE_DIRETO = 'harness/gates/baselines/my-app.sem-teste-direto.json';
const TESTE = /\.(test|spec)\.tsx?$/;
const APOIO = /(^|\/)(__tests__|__mocks__)\//;
const PREPARO = 'my-app/vitest.setup.ts';
const NAO_CODIGO = /\.(css|scss|json|svg|png|jpe?g|gif|webp|md)(\?.*)?$/;

// `import … from` e `export … from` no começo da linha (texto de fixture dentro de string não conta)
const ESTATICO = /^[ \t]*(?:import|export)\b(?!\s+type\s)([^'";=()]*?)(?:\bfrom\s*)?['"]([^'"\n]+)['"]/gm;
const DINAMICO = /(?<!typeof\s+)(?<![\w$.])(?:import|require)\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g;
const SUBSTITUI = /\bvi\.(?:mock|doMock)\s*\(\s*(?:import\s*\(\s*)?['"]([^'"\n]+)['"]/g;

const soTiposNaClausula = (clausula) => {
  const nomes = /^\s*\{([^}]*)\}\s*(?:from)?\s*$/.exec(clausula)?.[1].split(',').map((n) => n.trim()).filter(Boolean);
  return Boolean(nomes?.length) && nomes.every((n) => n.startsWith('type '));
};

/** Especificadores importados como valor (sem `import type`) e os substituídos por `vi.mock`. */
export function lerModulo(texto) {
  const codigo = semComentariosNasLinhas(texto);
  const estaticos = [...codigo.matchAll(ESTATICO)].filter((m) => !soTiposNaClausula(m[1])).map((m) => m[2]);
  return {
    importa: [...estaticos, ...[...codigo.matchAll(DINAMICO)].map((m) => m[1])],
    substitui: [...codigo.matchAll(SUBSTITUI)].map((m) => m[1]),
  };
}

/** Caminho no repo; `null` = pacote ou não é código; `''` = interno que não se resolve. */
function resolver(de, modulo, arquivos) {
  const interno = modulo.startsWith('@/') || modulo.startsWith('.');
  if (!interno || NAO_CODIGO.test(modulo)) return null;
  const alvo = modulo.startsWith('@/') ? `my-app/${modulo.slice(2)}` : posix.join(posix.dirname(de), modulo);
  const base = alvo.replace(/\/$/, '');
  return ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((s) => base + s).find((c) => arquivos.has(c)) ?? '';
}

function grafoDe(arquivos) {
  const naoResolvidos = new Set();
  const nos = new Map();
  for (const [caminho, texto] of arquivos) {
    const { importa, substitui } = lerModulo(texto);
    const paraCaminhos = (lista) => lista.flatMap((m) => {
      const r = resolver(caminho, m, arquivos);
      if (r === '') naoResolvidos.add(`${caminho} → ${m}`);
      return r ? [r] : [];
    });
    nos.set(caminho, { importa: paraCaminhos(importa), substitui: paraCaminhos(substitui) });
  }
  return { nos, naoResolvidos };
}

// `vi.mock` vale onde é declarado: no teste, no preparo e no apoio de teste que o teste carrega
function substituidosPor(teste, nos) {
  const fontes = [teste, PREPARO, ...(nos.get(teste)?.importa.filter((c) => APOIO.test(c)) ?? [])];
  return new Set(fontes.flatMap((c) => nos.get(c)?.substitui ?? []));
}

function alcancados(teste, nos, fora, vistos) {
  const fila = [teste];
  const daqui = new Set(fila);
  while (fila.length) {
    for (const alvo of nos.get(fila.pop()).importa) {
      if (daqui.has(alvo) || fora.has(alvo)) continue;
      daqui.add(alvo);
      fila.push(alvo);
      vistos.add(alvo);
    }
  }
}

/** `arquivos`: Map caminho → texto de tudo que é `.ts(x)` no my-app. */
export function analisar(arquivos, config) {
  const { nos, naoResolvidos } = grafoDe(arquivos);
  const diretos = new Set();
  const comAlcance = new Set();
  for (const teste of [...arquivos.keys()].filter((c) => TESTE.test(c))) {
    const fora = substituidosPor(teste, nos);
    for (const alvo of nos.get(teste).importa) if (!fora.has(alvo)) diretos.add(alvo);
    alcancados(teste, nos, fora, comAlcance);
  }
  const semProva = (regra, provados) => [...arquivos]
    .filter(([c, t]) => !provados.has(c) && classificarFront(c, t, config)?.regra === regra)
    .map(([c]) => c)
    .sort();
  return {
    semTesteDireto: semProva('teste-direto', diretos),
    semAlcance: semProva('alcance', comAlcance),
    naoResolvidos: [...naoResolvidos].sort(),
  };
}

export const semTesteDireto = (arquivos, config) => analisar(arquivos, config).semTesteDireto;
export const semAlcance = (arquivos, config) => analisar(arquivos, config).semAlcance;

const git = (raiz, ...a) => execFileSync('git', ['-C', raiz, '-c', 'core.quotepath=false', ...a], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

function lerArvore(raiz) {
  const lista = git(raiz, 'ls-files', '--cached', '--others', '--exclude-standard', '--', 'my-app').split('\n');
  const arquivos = new Map(
    lista.filter((c) => /\.tsx?$/.test(c) && !c.startsWith('my-app/e2e/') && existsSync(join(raiz, c))).map((c) => [c, readFileSync(join(raiz, c), 'utf8')]),
  );
  if (!arquivos.size) throw new Error('nenhum arquivo lido em my-app');
  return arquivos;
}

function medirArvore(raiz) {
  const config = lerConfig(raiz);
  const arquivos = lerArvore(raiz);
  const decidem = soVisualQueDecide(arquivos, config);
  if (decidem.length) throw new Reprova(`listado em soVisual e decide: ${decidem.join(', ')}. Tire da lista de front-cobertura.json.`);
  return analisar(arquivos, config);
}

class Reprova extends Error {}

const entradas = (nome, caminhos, mensagem) => caminhos.map((from) => ({ rule: { name: nome }, from, to: '#1', linha: 1, mensagem }));

export const entradasSemTesteDireto = (nome, raiz) => entradas(nome, medirArvore(raiz).semTesteDireto,
  'hook ou lógica sem teste direto: um teste precisa importar o arquivo, sem vi.mock sobre ele e sem passar por barril');

export function entradasSemAlcance(nome, raiz) {
  const { semAlcance: caminhos, naoResolvidos } = medirArvore(raiz);
  if (naoResolvidos.length) console.log(`aviso: ${naoResolvidos.length} import(s) interno(s) não resolvido(s); não contam como alcance (alcance-front.mjs --listar)`);
  return entradas(nome, caminhos, 'componente ou página que nenhum teste alcança por imports (módulo substituído por vi.mock não passa)');
}

const temCodigo = (linhas, numeros) => numeros.some((n) => (linhas[n - 1] ?? '').trim() !== '');

/**
 * CF-1.6 (F-CF-2): do baseline de teste direto, quem teve linha executável alterada. Linha executável = linha do lado
 * novo que, tirados os comentários, não fica vazia. `renomes`: novo → antigo (o arquivo movido leva a própria dívida).
 */
export function tocadosNoBaseline({ diff, baseline, textos, renomes = new Map(), config }) {
  const devem = new Set(baseline.map((e) => e.from));
  return [...linhasAlteradas(diff)]
    .filter(([caminho, numeros]) => {
      if (!devem.has(caminho) && !devem.has(renomes.get(caminho))) return false;
      const texto = textos.get(caminho);
      if (texto === undefined || classificarFront(caminho, texto, config)?.regra !== 'teste-direto') return false;
      return temCodigo(semComentariosNasLinhas(texto).split('\n'), numeros);
    })
    .map(([caminho]) => caminho)
    .sort();
}

/** @returns {{ ok: boolean, linhas: string[] }} */
export function julgarTocados(raiz, base) {
  const intervalo = ['--find-renames', '--no-ext-diff', `${base}...HEAD`, '--', 'my-app'];
  const diff = git(raiz, 'diff', '--unified=0', '--no-color', '--src-prefix=a/', '--dst-prefix=b/', ...intervalo);
  const renomes = new Map(
    git(raiz, 'diff', '--name-status', ...intervalo).split('\n').filter((l) => l.startsWith('R')).map((l) => l.split('\t')).map(([, antigo, novo]) => [novo, antigo]),
  );
  const textos = new Map([...linhasAlteradas(diff).keys()].map((c) => [c, git(raiz, 'show', `HEAD:${c}`)]));
  const baseline = JSON.parse(readFileSync(join(raiz, BASELINE_DIRETO), 'utf8'));
  const devem = tocadosNoBaseline({ diff, baseline, textos, renomes, config: lerConfig(raiz) });
  const linhas = devem.map((c) => `sem-teste-direto: ${c} teve linha executável alterada e continua no baseline. Escreva o teste direto dele e tire a linha de ${BASELINE_DIRETO} neste PR.`);
  return { ok: !devem.length, linhas: linhas.length ? linhas : ['sem-teste-direto: nenhum arquivo do baseline teve linha executável alterada'] };
}

const USO = 'uso: node harness/gates/alcance-front.mjs (--listar | --base <ref>) [--raiz <repo>]';

function lerArgs(argv) {
  const lidos = {};
  for (let i = 0; i < argv.length; i++) {
    const nome = argv[i];
    if (nome === '--listar') lidos.listar = true;
    else if ((nome === '--base' || nome === '--raiz') && argv[i + 1] && !argv[i + 1].startsWith('-')) lidos[nome.slice(2)] = argv[++i];
    else return null;
  }
  return Boolean(lidos.listar) === Boolean(lidos.base) ? null : lidos;
}

function listar(raiz) {
  const r = medirArvore(raiz);
  for (const [titulo, lista] of [['sem teste direto', r.semTesteDireto], ['sem alcance', r.semAlcance], ['import interno não resolvido (aviso; não conta como alcance)', r.naoResolvidos]]) {
    console.log(`${titulo}: ${lista.length}`);
    for (const c of lista) console.log(`  ${c}`);
  }
  return 0;
}

function main(argv) {
  const args = lerArgs(argv);
  if (!args) {
    console.error(USO);
    return 2;
  }
  const raiz = resolve(args.raiz ?? RAIZ);
  try {
    if (args.listar) return listar(raiz);
    const { ok, linhas } = julgarTocados(raiz, args.base);
    (ok ? console.log : console.error)(linhas.join('\n'));
    return ok ? 0 : 1;
  } catch (e) {
    console.error(`alcance-front: ${e.message}`);
    if (e instanceof Reprova) return 1;
    console.error(USO);
    return 2;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
