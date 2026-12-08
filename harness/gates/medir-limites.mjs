#!/usr/bin/env node
// Mede os limites de complexidade e tamanho do diff sobre os últimos 30 PRs mergeados (BRIEF E-2, item 3) e grava
// harness/gates/tamanho-diff.json. Precisa do `gh` autenticado e dos commits de merge no clone.
//   node harness/gates/medir-limites.mjs
// Regra de escolha: tamanho = P90 dos PRs da amostra que têm código; complexidade = P95 das funções tocadas por eles.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { contaComoCodigo, medir } from './tamanho-diff.mjs';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const require = createRequire(import.meta.url);
const { Linter } = require('eslint');
const tseslint = require('typescript-eslint');
const git = (...a) => execFileSync('git', ['-C', RAIZ, ...a], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const LINTADO = /^(server\/src|my-app\/(pages|features|components|lib|types)|harness|scripts)\/.*\.[cm]?[jt]sx?$/;

/** Complexidade de cada função do texto, com as linhas que ela ocupa. */
function funcoes(arquivo, texto) {
  let faixas = [];
  const anota = (n) => {
    const p = n.parent;
    const alvo = p && (p.type === 'MethodDefinition' || p.type === 'PropertyDefinition' || (p.type === 'Property' && p.value === n)) ? p : n;
    faixas.push([alvo.loc.start.line, alvo.loc.end.line, alvo.loc.start.column]);
  };
  const coleta = { rules: { faixas: { create: () => ({ FunctionDeclaration: anota, FunctionExpression: anota, ArrowFunctionExpression: anota }) } } };
  const msgs = new Linter({ configType: 'flat' }).verify(texto, [{
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { c: coleta },
    rules: { complexity: ['warn', 0], 'c/faixas': 'warn' },
    linterOptions: { noInlineConfig: true },
  }], { filename: arquivo });
  const fatal = msgs.find((m) => m.fatal);
  if (fatal) throw new Error(`${arquivo}: ${fatal.message}`);
  return msgs.filter((m) => m.ruleId === 'complexity').map((m) => {
    const valor = Number(/complexity of (\d+)/.exec(m.message)[1]);
    const faixa = faixas.filter(([i, f]) => i <= m.line && m.line <= f).sort((a, b) => a[1] - a[0] - (b[1] - b[0]) || b[2] - a[2])[0];
    return { valor, ini: faixa?.[0] ?? m.line, fim: faixa?.[1] ?? m.line };
  });
}

export const percentil = (valores, p) => [...valores].sort((a, b) => a - b)[Math.ceil((p / 100) * valores.length) - 1];

const prs = JSON.parse(execFileSync('gh', ['pr', 'list', '--state', 'merged', '--limit', '120', '--json', 'number,mergedAt,mergeCommit,baseRefName'], { cwd: RAIZ, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }))
  .sort((a, b) => b.mergedAt.localeCompare(a.mergedAt))
  .slice(0, 30);
const tocadas = [];
const amostra = prs.map((pr) => {
  const sha = pr.mergeCommit.oid;
  const numstat = git('diff', '--numstat', '--no-renames', `${sha}^1`, sha);
  let maxima = 0;
  for (const caminho of numstat.split('\n').map((l) => l.split('\t')[2]).filter((c) => c && contaComoCodigo(c) && LINTADO.test(c))) {
    let texto;
    try { texto = git('show', `${sha}:${caminho}`); } catch { continue; } // arquivo apagado pelo PR
    const trechos = [...git('diff', '-U0', '--no-renames', `${sha}^1`, sha, '--', caminho).matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)]
      .map((m) => [Number(m[1]), m[2] === undefined ? 1 : Number(m[2])])
      .filter(([, n]) => n > 0);
    for (const f of funcoes(caminho, texto)) {
      if (!trechos.some(([i, n]) => i <= f.fim && i + n - 1 >= f.ini)) continue;
      tocadas.push(f.valor);
      maxima = Math.max(maxima, f.valor);
    }
  }
  return { pr: pr.number, base: pr.baseRefName, commit: sha.slice(0, 9), ...medir(numstat), complexidadeMaxima: maxima };
});

const comCodigo = amostra.filter((a) => a.arquivos > 0);
const quadro = (campo, lista) => Object.fromEntries([50, 75, 90, 95, 100].map((p) => [`p${p}`, percentil(lista.map((a) => a[campo]), p)]));
const saida = {
  limites: { linhas: percentil(comCodigo.map((a) => a.linhas), 90), arquivos: percentil(comCodigo.map((a) => a.arquivos), 90), complexidade: percentil(tocadas, 95) },
  regra: 'linhas e arquivos: P90 dos PRs com código; complexidade: P95 das funções tocadas',
  medidoEm: new Date().toISOString().slice(0, 10),
  distribuicao: {
    prs: amostra.length,
    prsComCodigo: comCodigo.length,
    linhasComCodigo: quadro('linhas', comCodigo),
    linhasTodos: quadro('linhas', amostra),
    arquivosComCodigo: quadro('arquivos', comCodigo),
    funcoesTocadas: { total: tocadas.length, ...Object.fromEntries([50, 75, 90, 95, 99, 100].map((p) => [`p${p}`, percentil(tocadas, p)])) },
  },
  amostra,
};
writeFileSync(new URL('./tamanho-diff.json', import.meta.url), `${JSON.stringify(saida, null, 2)}\n`);
console.log(JSON.stringify({ limites: saida.limites, distribuicao: saida.distribuicao }));
