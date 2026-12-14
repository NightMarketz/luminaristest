#!/usr/bin/env node
// Classe de risco de um PR (genérico, dirigido por harness.config.json → red_paths). Versão portátil do
// classe-risco.mjs do Luminaris: a MECÂNICA é a mesma (glob → motivo; qualquer arquivo vermelho torna o PR vermelho;
// em dúvida, vermelho) e a LISTA é do projeto.
//   node scripts/classe-risco.mjs pr <n> [--json] [--config harness.config.json]   → lê os arquivos com `gh pr view`
//   node scripts/classe-risco.mjs arquivos <caminho...> [--json]                   → lista local (ex.: git diff --name-only)
//   node scripts/classe-risco.mjs stdin [--json]                                   → um caminho por linha
// Saída (1 linha, é o que a tabela de merge indexa):
//   verde
//   vermelho · revisor: obrigatório|não (só texto) · lote: sim|não (entra com revisor PASS)
// Regras (INFERIDAS da tabela de merge do Luminaris, não do código dele):
//   revisor: obrigatório  ⇔  algum arquivo casa com entrada de red_paths com texto != true
//   revisor: não (só texto) ⇔ todas as entradas casadas têm texto: true (decisão/ADR/gate humano: não há código a revisar)
//   lote: sim  ⇔  alguma entrada casada tem lote: "sempre" (padrão quando omitido); senão "não (entra com revisor PASS)"
// Exit: 0 classificado · 2 uso errado / config ilegível / lista vazia.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function globParaRegex(glob) {
  let r = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') { i++; if (glob[i + 1] === '/') { i++; r += '(?:.*/)?'; } else r += '.*'; } else r += '[^/]*';
    } else if (c === '?') r += '[^/]';
    else r += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${r}$`);
}

export function classificar(arquivos, redPaths) {
  const casadas = [];
  for (const arq of arquivos.map((a) => a.replace(/\\/g, '/'))) {
    for (const rp of redPaths) if (globParaRegex(rp.glob).test(arq)) casadas.push({ arquivo: arq, glob: rp.glob, motivo: rp.motivo, texto: rp.texto === true, lote: rp.lote ?? 'sempre' });
  }
  if (!casadas.length) return { classe: 'verde', linha: 'verde', casadas };
  const revisor = casadas.some((c) => !c.texto);
  const lote = casadas.some((c) => c.lote === 'sempre');
  const linha = `vermelho · revisor: ${revisor ? 'obrigatório' : 'não (só texto)'} · lote: ${lote ? 'sim' : 'não (entra com revisor PASS)'}`;
  return { classe: 'vermelho', revisor, lote, linha, casadas };
}

function main(argv) {
  const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const json = argv.includes('--json');
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(path.resolve(opt('--config', 'harness.config.json')), 'utf8')); } catch (e) { console.error(`config ilegível: ${e.message}`); return 2; }
  const modo = argv[0];
  let arquivos;
  if (modo === 'pr') {
    const n = argv[1];
    if (!/^\d+$/.test(n ?? '')) { console.error('uso: classe-risco.mjs pr <n>'); return 2; }
    try { arquivos = JSON.parse(execFileSync('gh', ['pr', 'view', n, '--json', 'files'], { encoding: 'utf8' })).files.map((f) => f.path); } catch (e) { console.error(`gh pr view falhou: ${e.message}`); return 2; }
  } else if (modo === 'arquivos') arquivos = argv.slice(1).filter((a) => !a.startsWith('--') && a !== opt('--config'));
  else if (modo === 'stdin') arquivos = fs.readFileSync(0, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
  else { console.error('uso: classe-risco.mjs pr <n> | arquivos <caminho...> | stdin [--json]'); return 2; }
  if (!arquivos.length) { console.error('lista de arquivos vazia: em dúvida, trate como vermelho'); return 2; }
  const r = classificar(arquivos, cfg.red_paths ?? []);
  if (json) console.log(JSON.stringify(r, null, 2));
  else { console.log(r.linha); for (const c of r.casadas) console.log(`  - ${c.arquivo} ← ${c.glob} (${c.motivo})`); }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
