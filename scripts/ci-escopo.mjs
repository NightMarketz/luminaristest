#!/usr/bin/env node
// Detector de escopo do job `changes` do ci.yml (F3 fail-closed, BRIEF F3-DOC-ONLY-FAIL-CLOSED).
// `code=false` (só documento) só quando o diff inteiro é Markdown comum. Qualquer dúvida vira `code=true`
// (roda tudo). Sem lista de pastas protegidas aqui: a faixa que não entra sem o dono vive em classe-risco.mjs.
//
// Uso: node scripts/ci-escopo.mjs <base> <head>   (imprime `code=true` ou `code=false`; sai sempre com 0)
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Spec do gate C5, lida pelo `debt-ledger-check`: mexer nela exige rodar os testes mesmo sendo .md.
const SPEC_C5 = 'docs/architecture/lint-layer-gate.md';
const STATUS_DOC = new Set(['A', 'M', 'D']);

/**
 * @param {string} saida texto de `git -c core.quotePath=false diff --no-renames --name-status -z <base> <head>`
 *   (registros `status\0caminho\0`).
 * @returns {{ code: boolean, motivo: string }}
 */
export function decidirEscopo(saida) {
  if (typeof saida !== 'string') return { code: true, motivo: 'entrada não é texto' };
  const campos = saida.split('\0');
  if (campos[campos.length - 1] === '') campos.pop(); // terminador final do último registro
  if (campos.length === 0) return { code: true, motivo: 'diff vazio' };
  if (campos.length % 2 !== 0) return { code: true, motivo: 'número ímpar de campos' };
  for (let i = 0; i < campos.length; i += 2) {
    const status = campos[i];
    const caminho = campos[i + 1];
    if (!STATUS_DOC.has(status)) return { code: true, motivo: `status não documental: ${JSON.stringify(status)}` };
    if (typeof caminho !== 'string' || caminho === '') return { code: true, motivo: 'registro sem caminho' };
    if (!caminho.endsWith('.md')) return { code: true, motivo: `não é .md: ${caminho}` };
    if (caminho === SPEC_C5) return { code: true, motivo: `spec lida pelo debt-ledger-check: ${caminho}` };
  }
  return { code: false, motivo: `${campos.length / 2} arquivo(s) .md` };
}

function main(argv) {
  const [base, head] = argv;
  let code = true;
  try {
    if (!base || !head) throw new Error('uso: ci-escopo.mjs <base> <head>');
    const saida = execFileSync(
      'git',
      ['-c', 'core.quotePath=false', 'diff', '--no-renames', '--name-status', '-z', base, head],
      { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const r = decidirEscopo(saida);
    code = r.code;
    console.error(`ci-escopo: ${r.motivo}`);
  } catch (e) {
    code = true;
    console.error(`ci-escopo: falha, rodando tudo: ${e instanceof Error ? e.message : String(e)}`);
  }
  console.log(`code=${code}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main(process.argv.slice(2));
  } catch {
    console.log('code=true');
  }
}
