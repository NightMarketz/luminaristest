#!/usr/bin/env node
// Trava do "só encolhe" dos baselines do dependency-cruiser, regra por regra, no `my-app/` e no `server/`.
// Origem: a U10 (dono, 01/12/2026, F-VH-4 de docs/architecture/FE-VIEW-VIA-HOOK-brief.md); estendida a todas as
// regras dos dois baselines pelo dono em 20/12/2026 ("sim para as três"; ADR-ARCH-BOUNDARIES, emenda 2026-12-20).
//
// O `check:arch` barra aresta nova, mas quem regenera o baseline absorve o que quiser. Este script compara a
// CONTAGEM de entradas de CADA regra, separada, no baseline do checkout com a do mesmo arquivo na base. Nunca o
// total: uma regra não cresce às custas de outra.
//   regra cresceu                         → falha (nomeia as arestas novas)
//   regra definida na base, 0 lá          → também não pode crescer (0 → N falha)
//   base ilegível                         → falha (nunca pula)
//   regra que a config da base não define → dispensa (é o PR que cria a regra: 0 → N)
//
// A dispensa olha o NOME DEFINIDO na config (`name: '<regra>'`, lido sem os comentários), nunca um pedaço de texto.
// Config que não rende nenhuma regra é ilegível: falha, para a dispensa não valer por engano. Regra renomeada ou
// dividida: o nome novo só ganha a dispensa até a soma das entradas que as regras retiradas da config tinham na base
// (regra retirada com 0 entradas dá teto 0); mais do que isso falha. Efeito aceito: PR que retira uma regra e cria
// outra, sem relação, já com mais entradas do que a retirada tinha também reprova (a trava não sabe se é renome). Sem chave de dispensa, sem exceção por PR: emenda que alarga o alcance de uma regra e faz a
// contagem subir de propósito tira, no mesmo PR, o que a faz subir (como o F-VH-11 fez com a U10).
//
// O que NÃO pega (declarado no ADR): trocar uma aresta por outra com a contagem igual, e mover arquivo
// regenerando o baseline; regra criada já com entradas passa pela dispensa (o diff do baseline e o CODEOWNERS
// seguram); regra renomeada com a mesma contagem não é vista como crescimento.
//
// Uso (CI: job `frontend` com `--escopo my-app`, job `server-static` com `--escopo server`):
//   node scripts/baseline-so-encolhe.mjs --base <ref> [--escopo my-app|server|todos]
// Teste: node --test scripts/baseline-so-encolhe.test.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Os dois projetos com baseline do dependency-cruiser. */
export const ALVOS = [
  { nome: 'my-app', baseline: 'my-app/.dependency-cruiser-known-violations.json', config: 'my-app/.dependency-cruiser.cjs' },
  { nome: 'server', baseline: 'server/.dependency-cruiser-known-violations.json', config: 'server/.dependency-cruiser.cjs' },
];

/**
 * Texto da config sem comentários (`//` e bloco). Com `mascarar`, cada string vira `\u0000<n>\u0000` e o conteúdo
 * vai para `cadeias[n]`: assim um `name: '…'` escrito DENTRO de uma string (um `comment`, por exemplo) não conta.
 */
function varrer(texto, mascarar) {
  const cadeias = [];
  let saida = '';
  let i = 0;
  const n = texto.length;
  while (i < n) {
    const c = texto[i];
    const d = texto[i + 1];
    if (c === '/' && d === '/') {
      while (i < n && texto[i] !== '\n') i += 1;
      continue;
    }
    if (c === '/' && d === '*') {
      const fim = texto.indexOf('*/', i + 2);
      i = fim < 0 ? n : fim + 2;
      saida += ' ';
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      let conteudo = '';
      i += 1;
      while (i < n && texto[i] !== c) {
        if (texto[i] === '\\' && i + 1 < n) {
          conteudo += texto[i];
          i += 1;
        }
        conteudo += texto[i];
        i += 1;
      }
      i += 1;
      if (mascarar) {
        saida += `\u0000${cadeias.length}\u0000`;
        cadeias.push(conteudo);
      } else {
        saida += `${c}${conteudo}${c}`;
      }
      continue;
    }
    saida += c;
    i += 1;
  }
  return { saida, cadeias };
}

/** Texto da config sem comentários (`//` e bloco); o conteúdo de strings fica como está. */
export function semComentarios(texto) {
  return varrer(texto, false).saida;
}

/** Nomes de regra definidos na config (`name: '<regra>'`), sem contar comentário. */
export function regrasDaConfig(textoConfig) {
  const nomes = new Set();
  const { saida, cadeias } = varrer(textoConfig, true);
  for (const m of saida.matchAll(/\bname\s*:\s*\u0000(\d+)\u0000/g)) {
    const nome = cadeias[Number(m[1])];
    if (nome && !nome.includes('\n')) nomes.add(nome);
  }
  return nomes;
}

/** Entradas do baseline agrupadas pela regra. Lança se o texto não for o array esperado. */
export function entradasPorRegra(textoBaseline) {
  const lista = JSON.parse(textoBaseline);
  if (!Array.isArray(lista)) throw new Error('baseline não é um array');
  const mapa = new Map();
  for (const v of lista) {
    const nome = v && v.rule && v.rule.name;
    if (typeof nome !== 'string' || !nome) throw new Error('entrada do baseline sem o nome da regra');
    if (!mapa.has(nome)) mapa.set(nome, []);
    mapa.get(nome).push(v);
  }
  return mapa;
}

const chave = (v) => `${v.from} → ${v.to}`;
const contagem = (mapa, regra) => (mapa.get(regra) ? mapa.get(regra).length : 0);

/**
 * Decide a trava de UM projeto. Textos `null` = arquivo ilegível.
 * @param {{ nome: string, configBase: string | null, baselineBase: string | null, configAtual: string | null, baselineAtual: string }} entrada
 * @returns {{ ok: boolean, linhas: string[] }}
 */
export function decidirAlvo({ nome, configBase, baselineBase, configAtual, baselineAtual }) {
  const falha = (msg) => ({ ok: false, linhas: [`${nome}: ${msg}`] });

  let atual;
  try {
    atual = entradasPorRegra(baselineAtual);
  } catch (e) {
    return falha(`baseline do checkout ilegível: ${e.message}`);
  }
  if (configBase === null) return falha('não consegui ler a config na base; sem a base a trava não compara, e não pula.');
  if (configAtual === null) return falha('não consegui ler a config do checkout; sem ela não sei quais regras existem.');
  const regrasBase = regrasDaConfig(configBase);
  const regrasAtual = regrasDaConfig(configAtual);
  if (regrasBase.size === 0) return falha('a config da base não rendeu nenhuma regra (name: …); config ilegível, não pulo a trava.');
  if (regrasAtual.size === 0) return falha('a config do checkout não rendeu nenhuma regra (name: …); config ilegível, não pulo a trava.');

  let base = null;
  let erroBase = null;
  try {
    if (baselineBase === null) throw new Error('arquivo ausente');
    base = entradasPorRegra(baselineBase);
  } catch (e) {
    erroBase = e.message;
  }

  const falhas = [];
  const oks = [];
  const dispensas = [];
  let entradasNovas = 0;

  for (const [regra, entradas] of [...atual.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (!regrasBase.has(regra)) {
      if (!regrasAtual.has(regra)) {
        falhas.push(`a regra ${regra} tem ${entradas.length} entradas no baseline e não está definida na config do checkout nem na da base.`);
        continue;
      }
      entradasNovas += entradas.length;
      dispensas.push(`dispensa: a base ainda não define a regra ${regra} (este é o PR que a cria). Entra com ${entradas.length} entradas.`);
      continue;
    }
    if (base === null) {
      falhas.push(`baseline da base ilegível (${erroBase}); sem a base não comparo a regra ${regra}.`);
      continue;
    }
    const naBase = contagem(base, regra);
    if (entradas.length > naBase) {
      const conhecidas = new Set((base.get(regra) ?? []).map(chave));
      const novas = entradas.map(chave).filter((k) => !conhecidas.has(k));
      falhas.push(
        `o baseline da ${regra} cresceu: ${naBase} na base → ${entradas.length} aqui. Ele só encolhe, regra por regra ` +
          `(ADR-ARCH-BOUNDARIES): corrija a aresta em vez de acrescentá-la ao baseline.\n` +
          novas.map((k) => `    + ${k}`).join('\n') +
          `\n    Se a base encolheu depois que esta branch saiu dela, atualize a branch com a base.`,
      );
      continue;
    }
    oks.push(`${regra} ${entradas.length} (base ${naBase})`);
  }

  // Regra renomeada ou dividida: o nome novo não ganha dispensa para mais entradas do que as regras retiradas tinham.
  const retiradas = [...regrasBase].filter((r) => !regrasAtual.has(r));
  if (entradasNovas > 0 && retiradas.length > 0) {
    if (base === null) {
      falhas.push(`baseline da base ilegível (${erroBase}); sem a base não confiro as regras retiradas da config (${retiradas.join(', ')}).`);
    } else {
      // O teto vale também quando as regras retiradas tinham 0 entradas: teto 0, e regra zerada renomeada não abre folga.
      const entradasRetiradas = retiradas.reduce((soma, r) => soma + contagem(base, r), 0);
      if (entradasNovas > entradasRetiradas) {
        falhas.push(
          `regra retirada da config (${retiradas.map((r) => `${r}: ${contagem(base, r)}`).join(', ')}) e regra nova com ` +
            `${entradasNovas} entradas: o nome novo só ganha a dispensa até ${entradasRetiradas}, a soma do que as regras retiradas tinham na base. ` +
            `Renomear ou dividir regra não é motivo para o baseline crescer.`,
        );
      }
    }
  }

  if (falhas.length > 0) return { ok: false, linhas: falhas.map((f) => `${nome}: ${f}`) };
  const resumo = oks.length > 0 ? `ok: ${oks.join(' · ')}` : 'ok';
  return { ok: true, linhas: [`${nome}: ${resumo}`, ...dispensas.map((d) => `${nome}: ${d}`)] };
}

function gitShow(raiz, ref, caminho) {
  try {
    return execFileSync('git', ['show', `${ref}:${caminho}`], {
      cwd: raiz,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    return null;
  }
}

function lerDisco(raiz, caminho) {
  try {
    return readFileSync(join(raiz, caminho), 'utf8');
  } catch {
    return null;
  }
}

function main(argv) {
  const i = argv.indexOf('--base');
  const ref = i >= 0 ? argv[i + 1] : undefined;
  const e = argv.indexOf('--escopo');
  const escopo = e >= 0 ? argv[e + 1] : 'todos';
  const alvos = escopo === 'todos' ? ALVOS : ALVOS.filter((a) => a.nome === escopo);
  if (!ref || alvos.length === 0) {
    console.error('uso: node scripts/baseline-so-encolhe.mjs --base <ref> [--escopo my-app|server|todos]');
    return 2;
  }
  let raiz;
  try {
    raiz = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  } catch {
    console.error('baseline-so-encolhe: fora de um repositório git.');
    return 1;
  }
  let codigo = 0;
  for (const alvo of alvos) {
    const baselineAtual = lerDisco(raiz, alvo.baseline);
    if (baselineAtual === null) {
      console.error(`baseline-so-encolhe (base ${ref}): ${alvo.nome}: não li ${alvo.baseline}.`);
      codigo = 1;
      continue;
    }
    const configBase = gitShow(raiz, ref, alvo.config);
    const baselineBase = configBase === null ? null : gitShow(raiz, ref, alvo.baseline);
    const configAtual = lerDisco(raiz, alvo.config);
    const { ok, linhas } = decidirAlvo({ nome: alvo.nome, configBase, baselineBase, configAtual, baselineAtual });
    for (const linha of linhas) (ok ? console.log : console.error)(`baseline-so-encolhe (base ${ref}): ${linha}`);
    if (!ok) codigo = 1;
  }
  return codigo;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
