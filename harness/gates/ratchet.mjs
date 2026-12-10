#!/usr/bin/env node
// Ratchet por regra (E2): roda o ESLint do lado, conta as violações por arquivo e compara com o baseline da regra.
//   node harness/gates/ratchet.mjs [--base <ref>] [--lado server|my-app]
//   node harness/gates/ratchet.mjs --atualizar [--lado server|my-app]    regrava os baselines com o que o lint acha
// Bloqueia: arquivo com mais violações que o baseline; com --base, baseline com mais entradas que o da base (a trava é a
// `decidir` do scripts/baseline-so-encolhe.mjs, a mesma da U10); regra que não está ligada no config do lado.
// Pagar dívida não obriga a regravar o baseline (regravar tornaria vermelho todo PR de produto que apaga uma violação);
// a folga que sobra no arquivo aparece na saída. O ESLint roda com --no-inline-config: eslint-disable não conta.
// Com --base e o lado my-app, roda também o CF-1.6 do alcance-front.mjs: hook ou lógica do baseline com linha tocada.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decidir, entradasDaRegra } from '../../scripts/baseline-so-encolhe.mjs';
import { entradasSemAlcance, entradasSemTesteDireto, julgarTocados } from './alcance-front.mjs';
import { entradasDeTextoFixo } from './front-acessivel.mjs';
import { entradasSemPropriedade } from './propriedade.mjs';
import { LADOS, REGISTRO, baselineDe, partes } from './regras.mjs';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const REGISTRO_NA_ARVORE = 'harness/gates/regras.mjs';
// regra que o ESLint não sabe medir (precisa cruzar arquivos): o próprio harness produz as entradas
const PROPRIAS = {
  'server:harness/invariante-sem-propriedade': entradasSemPropriedade,
  'my-app:harness/sem-teste-direto': entradasSemTesteDireto,
  'my-app:harness/texto-fixo': entradasDeTextoFixo,
  'my-app:harness/sem-alcance-de-teste': entradasSemAlcance,
};
const posix = (c) => c.replaceAll('\\', '/');

/** Relatório JSON do ESLint → entradas no formato de baseline do dependency-cruiser (uma por violação). */
export function entradasDoRelatorio(relatorio, nome, raiz) {
  const { regra } = partes(nome);
  const saida = [];
  for (const arquivo of relatorio) {
    const from = posix(relative(raiz, arquivo.filePath));
    const achadas = arquivo.messages.filter((m) => m.ruleId === regra);
    achadas.forEach((m, i) => saida.push({ rule: { name: nome }, from, to: `#${i + 1}`, linha: m.line, mensagem: m.message }));
  }
  return saida.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

export const serializar = (entradas) =>
  entradas.length ? `[\n${entradas.map((e) => `  ${JSON.stringify({ rule: e.rule, from: e.from, to: e.to })}`).join(',\n')}\n]\n` : '[]\n';

function porArquivo(entradas) {
  const m = new Map();
  for (const e of entradas) m.set(e.from, (m.get(e.from) ?? 0) + 1);
  return m;
}

/**
 * Compara o que o lint achou com o baseline. `renomes` (novo → antigo) deixa o arquivo movido levar a própria dívida.
 * @returns {{ acima: Array<{arquivo:string, antes:number, agora:number}>, folga: number }}
 */
export function comparar(atual, baseline, renomes = new Map()) {
  const antes = porArquivo(baseline);
  const agora = porArquivo(atual);
  const acima = [];
  let usado = 0;
  for (const [arquivo, n] of agora) {
    const permitido = antes.get(arquivo) ?? antes.get(renomes.get(arquivo)) ?? 0;
    usado += Math.min(n, permitido);
    if (n > permitido) acima.push({ arquivo, antes: permitido, agora: n });
  }
  return { acima, folga: baseline.length - usado };
}

/**
 * Julga uma regra. `registroBase`/`baselineBase` nulos = sem comparação com a base (rodada local).
 * @returns {{ ok: boolean, linhas: string[] }}
 */
export function julgar({ nome, atual, textoBaseline, renomes, comBase = false, registroBase = null, baselineBase = null }) {
  const linhas = [];
  let baseline;
  try {
    baseline = entradasDaRegra(textoBaseline ?? '', nome);
  } catch (e) {
    return { ok: false, linhas: [`${nome}: baseline ilegível (${baselineDe(nome)}): ${e.message}`] };
  }
  let ok = true;
  const { acima, folga } = comparar(atual, baseline, renomes);
  for (const a of acima) {
    ok = false;
    linhas.push(`${nome}: ${a.arquivo} tem ${a.agora} violação(ões); o baseline permite ${a.antes}`);
    for (const e of atual.filter((x) => x.from === a.arquivo)) linhas.push(`    linha ${e.linha}: ${e.mensagem}`);
  }
  // Canário: regra que deixou de rodar daria zero achado e passaria; baseline cheio com zero achado reprova.
  if (baseline.length > 0 && atual.length === 0) {
    ok = false;
    linhas.push(`${nome}: o lint não achou nada e o baseline tem ${baseline.length}. Dívida zerada: regrave o baseline (--atualizar); senão a regra parou de rodar.`);
  }
  if (comBase) {
    const trava = decidir({ configBase: registroBase, baselineBase, baselineAtual: textoBaseline, regra: nome });
    if (!trava.ok) {
      ok = false;
      let antes = 'ilegível';
      try { antes = String(entradasDaRegra(baselineBase, nome).length); } catch { /* o rótulo acima já diz */ }
      linhas.push(`${nome}: ${baselineDe(nome)} só encolhe: ${antes} na base, ${baseline.length} aqui. Corrija o código novo; não regrave o baseline.`);
    }
  }
  if (ok) linhas.push(`${nome}: ok (${atual.length} no código, ${baseline.length} no baseline${folga ? `, ${folga} já pagas: dá para regravar` : ''})`);
  return { ok, linhas };
}

const git = (...a) => execFileSync('git', ['-C', RAIZ, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const mostrar = (ref, caminho) => {
  try { return git('show', `${ref}:${caminho}`); } catch { return null; }
};

export function renomesDe(nameStatus) {
  const m = new Map();
  for (const l of nameStatus.split('\n')) {
    const [s, antigo, novo] = l.split('\t');
    if (s?.startsWith('R')) m.set(novo, antigo);
  }
  return m;
}

function eslint(lado, args) {
  const cwd = join(RAIZ, lado);
  const bin = join(dirname(createRequire(join(cwd, 'package.json')).resolve('eslint/package.json')), 'bin', 'eslint.js');
  return spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function lintar(lado, regrasDoLado) {
  const { alvos, config, sonda } = LADOS[lado];
  const efetivo = eslint(lado, ['--config', config, '--print-config', sonda]);
  if (efetivo.status !== 0) throw new Error(`eslint --print-config (${lado}) falhou:\n${efetivo.stderr}`);
  const ligadas = JSON.parse(efetivo.stdout).rules ?? {};
  for (const { regra, nome } of regrasDoLado) {
    const sev = [ligadas[regra]].flat()[0];
    if (sev === undefined || sev === 0 || sev === 'off') throw new Error(`${nome}: a regra não está ligada em ${lado}/${config} (sonda ${sonda})`);
  }
  const pasta = mkdtempSync(join(tmpdir(), 'ratchet-'));
  try {
    const saida = join(pasta, 'eslint.json');
    const r = eslint(lado, ['--config', config, '--no-inline-config', '--format', 'json', '--output-file', saida, ...alvos]);
    if (r.status !== 0 && r.status !== 1) throw new Error(`eslint (${lado}) saiu ${r.status}:\n${r.stderr}`);
    const relatorio = JSON.parse(readFileSync(saida, 'utf8'));
    const quebrados = relatorio.filter((a) => a.messages.some((m) => m.fatal));
    if (quebrados.length) throw new Error(`eslint (${lado}) não conseguiu ler: ${quebrados.map((a) => a.filePath).join(', ')}`);
    if (!relatorio.length) throw new Error(`eslint (${lado}) não leu nenhum arquivo`);
    return relatorio;
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
}

function main(argv) {
  const valor = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
  const base = valor('--base');
  const so = valor('--lado');
  const atualizar = argv.includes('--atualizar');
  if ((argv.includes('--base') && !base) || (argv.includes('--lado') && !LADOS[so])) {
    console.error('uso: node harness/gates/ratchet.mjs [--base <ref>] [--lado server|my-app] [--atualizar]');
    return 2;
  }
  let renomes = new Map();
  let registroBase = '';
  if (base) {
    git('rev-parse', '--verify', `${base}^{commit}`); // base ausente lança: a trava nunca pula
    registroBase = mostrar(base, REGISTRO_NA_ARVORE) ?? '';
    renomes = renomesDe(git('diff', '-M', '--name-status', base, 'HEAD'));
  }
  const regras = REGISTRO.map(partes).filter((r) => !so || r.lado === so);
  if (!regras.length) {
    console.log('ratchet: nenhuma regra registrada para o lado pedido');
    return 0;
  }
  let falhou = false;
  for (const lado of new Set(regras.map((r) => r.lado))) {
    const doLado = regras.filter((r) => r.lado === lado);
    const doLint = doLado.filter(({ nome }) => !PROPRIAS[nome]);
    const relatorio = doLint.length ? lintar(lado, doLint) : [];
    for (const { nome } of doLado) {
      const atual = PROPRIAS[nome]?.(nome, RAIZ) ?? entradasDoRelatorio(relatorio, nome, RAIZ);
      const arquivo = join(RAIZ, baselineDe(nome));
      if (atualizar) {
        mkdirSync(dirname(arquivo), { recursive: true });
        writeFileSync(arquivo, serializar(atual));
        console.log(`${nome}: ${atual.length} gravadas em ${baselineDe(nome)}`);
        continue;
      }
      let textoBaseline = null;
      try { textoBaseline = readFileSync(arquivo, 'utf8'); } catch { /* julgar reprova o baseline ilegível */ }
      const { ok, linhas } = julgar({
        nome, atual, textoBaseline, renomes, comBase: Boolean(base), registroBase,
        baselineBase: base ? mostrar(base, baselineDe(nome)) : null,
      });
      falhou ||= !ok;
      (ok ? console.log : console.error)(linhas.join('\n'));
    }
  }
  if (base && !atualizar && regras.some((r) => r.lado === 'my-app')) {
    const { ok, linhas } = julgarTocados(RAIZ, base);
    falhou ||= !ok;
    (ok ? console.log : console.error)(linhas.join('\n'));
  }
  return falhou ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
