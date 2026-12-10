#!/usr/bin/env node
// FE (E3, fase E-3 item 7).
//  - i18n sem texto fixo: `entradasDeTextoFixo` entra no ratchet (regra my-app:harness/texto-fixo).
//  - axe nos componentes tocados: componente somado ou com código alterado precisa de um teste que o importe e rode o axe.
//  - branded types (só aviso): linha adicionada no server que declara `…Cents: number`.
//   node harness/gates/front-acessivel.mjs --base <ref>
// Limites: o do axe é estático (há teste que importa o componente e chama o axe; não que o axe veja todos os estados).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { linhasAlteradas } from './diff-coverage.mjs';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const TELA = /^my-app\/(pages|features|components)\/.*\.tsx$/;
const TESTE = /(^|\/)(__tests__|__mocks__)\/|\.(test|spec)\.tsx?$/;
const ATRIBUTOS = new Set(['placeholder', 'title', 'alt', 'aria-label', 'label']);
const PALAVRA = /\p{L}{2,}/u;

const ehTela = (c) => TELA.test(c) && !TESTE.test(c) && !/^my-app\/pages\/(_app|_document)\.tsx$/.test(c);

/** Linhas (1..n) com texto de tela escrito direto no JSX. */
export function textosFixos(texto, caminho) {
  const fonte = ts.createSourceFile(caminho, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const linhas = [];
  const marca = (no) => linhas.push(fonte.getLineAndCharacterOfPosition(no.getStart()).line + 1);
  const visita = (no) => {
    if (ts.isJsxText(no) && PALAVRA.test(no.text.replace(/&\w+;/g, ''))) marca(no);
    else if (ts.isJsxAttribute(no) && ATRIBUTOS.has(no.name.getText()) && no.initializer) {
      const v = ts.isJsxExpression(no.initializer) ? no.initializer.expression : no.initializer;
      if (v && ts.isStringLiteralLike(v) && PALAVRA.test(v.text)) marca(no);
    } else if (ts.isJsxExpression(no) && no.expression && ts.isStringLiteralLike(no.expression) && !ts.isJsxAttribute(no.parent) && PALAVRA.test(no.expression.text)) marca(no);
    ts.forEachChild(no, visita);
  };
  visita(fonte);
  return linhas;
}

export function entradasDeTextoFixo(nome, raiz) {
  const arquivos = execFileSync('git', ['-C', raiz, 'ls-files', '-z', '--', 'my-app'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(ehTela);
  return arquivos.sort().flatMap((from) => textosFixos(readFileSync(join(raiz, from), 'utf8'), from).map((linha, i) => ({
    rule: { name: nome }, from, to: `#${i + 1}`, linha, mensagem: 'texto fixo no JSX: use a chave de tradução (t(...)), em pt e en',
  })));
}

const rodaAxe = (texto) => /from\s+['"](axe-core|vitest-axe|jest-axe)['"]/.test(texto) && /\baxe(\.run)?\s*\(/.test(texto);

/** Componentes sem teste que os importe e rode o axe. `testes`: Map caminho → texto. */
export function semAxe(componentes, testes) {
  const comAxe = [...testes].filter(([, t]) => rodaAxe(t));
  return componentes.filter((c) => {
    const alvo = c.replace(/(\/index)?\.tsx$/, '');
    return !comAxe.some(([caminho, t]) => [...t.matchAll(/(?:from\s+|import\(\s*)['"]([^'"]+)['"]/g)].some(([, m]) => {
      if (!m.startsWith('.') && !m.startsWith('@/')) return false;
      const r = m.startsWith('@/') ? `my-app/${m.slice(2)}` : posix.join(posix.dirname(caminho), m);
      return r.replace(/(\/index)?(\.tsx)?$/, '') === alvo;
    }));
  });
}

/** `…Cents: number` em linha adicionada do server: [{ arquivo, linha }]. */
export function semMarca(diff, textos) {
  return [...linhasAlteradas(diff)].flatMap(([arquivo, numeros]) => {
    const linhas = textos.get(arquivo)?.split('\n') ?? [];
    return numeros.filter((n) => /\b\w*Cents\??\s*:\s*number\b/.test(linhas[n - 1] ?? '')).map((linha) => ({ arquivo, linha }));
  });
}

function main(argv) {
  const base = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : undefined;
  if (!base) {
    console.error('uso: node harness/gates/front-acessivel.mjs --base <ref>');
    return 2;
  }
  const git = (...a) => execFileSync('git', ['-C', RAIZ, '-c', 'core.quotepath=false', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 });
  const ancestral = git('merge-base', base, 'HEAD').trim();
  const enxuto = (t) => t.replace(/\/\*[\s\S]*?\*\/|(?<![:\\])\/\/[^\n]*/g, '').replace(/\s+/g, '');
  const tocados = git('diff', '--name-status', '--find-renames', '--diff-filter=AMR', ancestral, 'HEAD', '--', 'my-app')
    .split('\n').filter(Boolean).map((l) => l.split('\t'))
    .map(([estado, a, b]) => ({ antes: estado === 'A' ? null : a, caminho: b ?? a }))
    .filter(({ antes, caminho }) => ehTela(caminho) && (!antes || enxuto(git('show', `${ancestral}:${antes}`)) !== enxuto(git('show', `HEAD:${caminho}`))))
    .map(({ caminho }) => caminho);
  const testes = new Map(tocados.length
    ? git('ls-tree', '-r', '--name-only', 'HEAD', '--', 'my-app').split('\n').filter((c) => /\.(test|spec)\.tsx?$/.test(c)).map((c) => [c, git('show', `HEAD:${c}`)])
    : []);
  const faltam = semAxe(tocados, testes);
  for (const c of faltam) console.error(`FAIL ${c}: componente tocado sem teste que o importe e rode o axe (import axe from 'axe-core'; await axe.run(container))`);
  if (!faltam.length) console.log(`axe: ok (${tocados.length} componente(s) tocado(s))`);

  const diff = git('diff', '--unified=0', '--no-color', ancestral, 'HEAD', '--', 'server/src');
  const textos = new Map([...linhasAlteradas(diff).keys()].map((c) => [c, git('show', `HEAD:${c}`)]));
  for (const { arquivo, linha } of semMarca(diff, textos)) {
    console.log(`::warning file=${arquivo},line=${linha},title=branded type::valor em centavos como number puro`);
  }
  return faltam.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
