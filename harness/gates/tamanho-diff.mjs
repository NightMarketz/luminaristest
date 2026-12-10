#!/usr/bin/env node
// Tamanho do diff (E3, "Sim"): o PR recusa quando passa do limite de linhas ou de arquivos de código.
//   node harness/gates/tamanho-diff.mjs --base <ref>
// Os limites são medidos (harness/gates/tamanho-diff.json, com a amostra; refazer: harness/gates/medir-limites.mjs).
// Contam linhas somadas e removidas em código de produção; teste, Markdown, JSON, lockfile, gerado e dossiê não contam.
// PR cuja branch é `integration/*` não é medido: ele junta fases que já passaram uma a uma.
// O que o PR trouxe de `origin/main` por merge é descontado: mede-se HEAD contra o merge automático de (base do PR + o
// último commit da main que HEAD contém). Código posto no commit de merge, resolução de conflito e linha da main mudada
// ou descartada não estão nesse merge, então contam. Sem `refs/remotes/origin/main`, nada é descontado.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CODIGO = /\.([cm]?[jt]sx?|css|scss|prisma|sql)$/;
const FORA = /(^|\/)(__tests__|test|tests|e2e|generated|node_modules)\/|\.(test|spec)\.[cm]?[jt]sx?$|\.gen\.ts$|^pesquisas-legais\//;

// nome completo: `origin/main` curto resolve antes numa tag ou branch local de mesmo nome
const MAIN = 'refs/remotes/origin/main';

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

/** A árvore de (base do PR + main que HEAD já contém) e o commit descontado; `null` = nada a descontar com segurança. */
function referenciaComMain(raiz, base) {
  const git = (...args) => spawnSync('git', ['-C', raiz, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const commit = (...args) => {
    const r = git(...args);
    return r.status === 0 ? r.stdout.trim() : null;
  };
  const comum = commit('merge-base', base, 'HEAD');
  const daMain = commit('merge-base', 'HEAD', MAIN);
  if (!comum || !daMain) return null;
  // saída 1 = conflito: a árvore sai com os marcadores, e a resolução conta
  const r = git('merge-tree', '--write-tree', '--no-messages', comum, daMain);
  const arvore = r.status === 0 || r.status === 1 ? r.stdout.split('\n')[0] : '';
  return arvore ? { arvore, daMain } : null;
}

function main(argv) {
  const base = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : undefined;
  if (!base) {
    console.error('uso: node harness/gates/tamanho-diff.mjs --base <ref>');
    return 2;
  }
  const raiz = fileURLToPath(new URL('../..', import.meta.url));
  const ref = referenciaComMain(raiz, base);
  const alvo = ref ? [ref.arvore, 'HEAD'] : [`${base}...HEAD`];
  const numstat = execFileSync('git', ['-C', raiz, 'diff', '--numstat', '--no-renames', ...alvo], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const desconto = ref ? `descontado o que veio de origin/main até ${ref.daMain.slice(0, 9)}` : 'origin/main indisponível: nada descontado';
  const { limites } = JSON.parse(readFileSync(new URL('./tamanho-diff.json', import.meta.url), 'utf8'));
  const { ok, motivo } = julgar(medir(numstat), limites, process.env.GITHUB_HEAD_REF ?? '');
  (ok ? console.log : console.error)(`tamanho-diff (base ${base}; ${desconto}): ${motivo}`);
  return ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
