#!/usr/bin/env node
// VCR com injeção de falha nos adapters novos ou alterados (A3, E3).
//   node harness/gates/vcr-adapters.mjs --base <ref>
// Adapter = arquivo de produção do server que chama para fora: importa (como valor) um SDK de SDKS, o outboundFetch ou
// request/get do https, ou chama fetch(). Cada adapter somado ou com código alterado precisa de um teste que:
//   1. importe o adapter;
//   2. leia uma gravação que exista em __cassettes__/ (resposta real gravada, sem segredo);
//   3. tenha um caso com cada marca de FALHAS no título.
// Limites: não confere se a gravação é fiel nem se o caso marcado injeta mesmo a falha (isso é da revisão); chamada
// para fora por outra biblioteca só entra somando-a a SDKS.
import { execFileSync } from 'node:child_process';
import { posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SDKS = ['openai', '@anthropic-ai/sdk', '@google/genai'];
export const FALHAS = ['[falha:timeout]', '[falha:5xx]', '[falha:truncada]'];

const TESTE = /(^|\/)__tests__\/.*\.[cm]?tsx?$|\.(test|spec)\.tsx?$/;
const PRODUCAO = /^server\/src\/(?!scripts\/).*\.ts$/;

export const semComentarios = (texto) =>
  texto.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (_, cadeia) => cadeia ?? '');

export function ehAdapter(caminho, texto) {
  if (!PRODUCAO.test(caminho) || TESTE.test(caminho) || caminho.endsWith('.d.ts')) return false;
  const codigo = semComentarios(texto);
  for (const [, clausula, modulo] of codigo.matchAll(/\bimport\s+(?!type\s)([^;'"]*?)\sfrom\s*['"]([^'"]+)['"]/g)) {
    if (SDKS.some((s) => modulo === s || modulo.startsWith(`${s}/`))) return true;
    if (modulo.endsWith('/outboundHttp') && /\boutboundFetch\b/.test(clausula)) return true;
    if (/^(node:)?https?$/.test(modulo) && /\b(request|get)\b/.test(clausula)) return true;
  }
  // fetch( solto ou pelo objeto global; this.fetch( e refetch( não contam
  return /(?<![.\w])fetch\s*\(|\b(window|globalThis)\.fetch\s*\(/.test(codigo.replace(/\b(async\s+)?fetch\s*\([^)]*\)\s*(:[^{;]+)?\{/g, ''));
}

/** O que falta a um adapter. `testes` e `gravacoes`: Map caminho → texto, e Set de caminhos. */
export function faltas(adapter, testes, gravacoes) {
  const nome = posix.basename(adapter, '.ts');
  const importa = new RegExp(`(?:from\\s*|import\\s*\\(\\s*|require\\s*\\(\\s*)['"][^'"]*/${nome.replaceAll('.', '\\.')}['"]`);
  const doAdapter = [...testes].map(([caminho, texto]) => [caminho, semComentarios(texto)]).filter(([, t]) => importa.test(t));
  if (!doAdapter.length) return [`nenhum teste importa ${nome}`];
  const lidas = doAdapter.flatMap(([caminho, t]) =>
    [...t.matchAll(/__cassettes__[/'",\s]+([\w.-]+\.\w+)/g)].map((m) => posix.join(posix.dirname(caminho), '__cassettes__', m[1])),
  );
  const pendentes = [];
  if (!lidas.some((g) => gravacoes.has(g))) pendentes.push('nenhum teste dele lê uma gravação existente em __cassettes__/ ao lado do teste');
  for (const marca of FALHAS) {
    const titulo = new RegExp(`\\b(?:it|test)(?:\\.\\w+)*(?:\\([^()]*\\))?\\s*\\(\\s*(['"\`])(?:(?!\\1).)*${marca.replace(/[[\]]/g, '\\$&')}`);
    if (!doAdapter.some(([, t]) => titulo.test(t))) pendentes.push(`falta caso com ${marca} no título`);
  }
  return pendentes;
}

function main(argv) {
  const base = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : undefined;
  if (!base) {
    console.error('uso: node harness/gates/vcr-adapters.mjs --base <ref>');
    return 2;
  }
  const raiz = resolve(argv.includes('--raiz') ? argv[argv.indexOf('--raiz') + 1] : fileURLToPath(new URL('../..', import.meta.url)));
  const git = (...a) => execFileSync('git', ['-C', raiz, '-c', 'core.quotepath=false', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 });
  const ancestral = git('merge-base', base, 'HEAD').trim();
  const mudados = git('diff', '--name-status', '--find-renames', '--diff-filter=AMR', ancestral, 'HEAD', '--', 'server/src')
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'))
    .map(([estado, a, b]) => ({ antes: estado === 'A' ? null : a, caminho: b ?? a }));
  const adapters = mudados.filter(({ antes, caminho }) => {
    if (!PRODUCAO.test(caminho)) return false;
    const agora = git('show', `HEAD:${caminho}`);
    if (!ehAdapter(caminho, agora)) return false;
    // só comentário ou espaço não é alteração do adapter
    const enxuto = (t) => semComentarios(t).replace(/\s+/g, '');
    return !antes || enxuto(git('show', `${ancestral}:${antes}`)) !== enxuto(agora);
  });
  if (!adapters.length) {
    console.log('vcr-adapters: nenhum adapter somado ou alterado');
    return 0;
  }
  const todos = git('ls-tree', '-r', '--name-only', 'HEAD', '--', 'server/src').split('\n').filter(Boolean);
  const gravacoes = new Set(todos.filter((c) => c.includes('/__cassettes__/')));
  const testes = new Map(todos.filter((c) => TESTE.test(c) && !c.includes('/__cassettes__/')).map((c) => [c, git('show', `HEAD:${c}`)]));
  let ok = true;
  for (const { caminho } of adapters) {
    const pendentes = faltas(caminho, testes, gravacoes);
    if (pendentes.length) ok = false;
    console.log(`${pendentes.length ? 'FAIL' : 'OK  '} ${caminho}${pendentes.map((p) => `\n  ${p}`).join('')}`);
  }
  return ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
