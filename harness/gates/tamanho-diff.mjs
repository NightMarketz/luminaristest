#!/usr/bin/env node
// Tamanho do diff (E3, "Sim"): o PR recusa quando passa do limite de linhas ou de arquivos de código.
//   node harness/gates/tamanho-diff.mjs --base <ref>
// Os limites são medidos (harness/gates/tamanho-diff.json, com a amostra; refazer: harness/gates/medir-limites.mjs).
// Contam linhas somadas e removidas em código de produção; teste, Markdown, JSON, lockfile, gerado e dossiê não contam.
// PR cuja branch é `integration/*` não é medido: ele junta fases que já passaram uma a uma.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CODIGO = /\.([cm]?[jt]sx?|css|scss|prisma|sql)$/;
const FORA = /(^|\/)(__tests__|test|tests|e2e|generated|node_modules)\/|\.(test|spec)\.[cm]?[jt]sx?$|\.gen\.ts$|^pesquisas-legais\//;

export const contaComoCodigo = (caminho) => CODIGO.test(caminho) && !FORA.test(caminho);

/** `git diff --numstat --no-renames` → linhas e arquivos que contam. */
export function medir(numstat) {
  const contam = numstat
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'))
    .filter(([soma, , caminho]) => soma !== '-' && contaComoCodigo(caminho));
  return { arquivos: contam.length, linhas: contam.reduce((s, [a, d]) => s + Number(a) + Number(d), 0) };
}

export function julgar(medida, limites, ramo = '') {
  const texto = `${medida.linhas} linhas (limite ${limites.linhas}) em ${medida.arquivos} arquivos de código (limite ${limites.arquivos})`;
  if (ramo.startsWith('integration/')) return { ok: true, motivo: `não medido (branch de integração): ${texto}` };
  const ok = medida.linhas <= limites.linhas && medida.arquivos <= limites.arquivos;
  return { ok, motivo: ok ? texto : `diff grande demais: ${texto}. Parta o PR por fase numa branch integration/<slug>.` };
}

function main(argv) {
  const base = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : undefined;
  if (!base) {
    console.error('uso: node harness/gates/tamanho-diff.mjs --base <ref>');
    return 2;
  }
  const raiz = fileURLToPath(new URL('../..', import.meta.url));
  const numstat = execFileSync('git', ['-C', raiz, 'diff', '--numstat', '--no-renames', `${base}...HEAD`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const { limites } = JSON.parse(readFileSync(new URL('./tamanho-diff.json', import.meta.url), 'utf8'));
  const { ok, motivo } = julgar(medir(numstat), limites, process.env.GITHUB_HEAD_REF ?? '');
  (ok ? console.log : console.error)(`tamanho-diff (base ${base}): ${motivo}`);
  return ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
