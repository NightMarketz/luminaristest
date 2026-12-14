#!/usr/bin/env node
// Renderiza um template substituindo {{NOME}} por `variaveis.NOME` do harness.config.json.
// Só casa NOME em MAIÚSCULAS colado às chaves — `${{ github.sha }}` (GitHub Actions) e `<…>` (campo de runtime) ficam intactos.
// Placeholder sem valor = ERRO (exit 1, lista os nomes): placeholder esquecido é decisão não coberta, nunca vira texto "undefined".
// Uso: node renderizar.mjs --tpl <arquivo> [--config harness.config.json] [--out <arquivo>] [--forcar]
// Saída: 0 ok · 1 variáveis sem valor / destino existe sem --forcar · 2 uso errado.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RE = /(?<!\$)\{\{([A-Z][A-Z0-9_]*)\}\}/g;

// Placeholder sozinho na linha com valor de várias linhas: preserva a indentação do placeholder em todas as linhas (YAML).
const RE_LINHA = /^([ \t]*)(?<!\$)\{\{([A-Z][A-Z0-9_]*)\}\}[ \t]*$/gm;

export function renderizar(texto, variaveis) {
  const faltam = new Set();
  texto = texto.replace(RE_LINHA, (todo, indent, nome) => {
    const v = variaveis?.[nome];
    if (typeof v !== 'string' || !v.includes('\n')) return todo;
    return v.split('\n').map((l) => (l ? indent + l : l)).join('\n');
  });
  const saida = texto.replace(RE, (_, nome) => {
    const v = variaveis?.[nome];
    if (v === undefined || v === null || v === '') { faltam.add(nome); return `{{${nome}}}`; }
    return String(v);
  });
  return { saida, faltam: [...faltam] };
}

export const nomesDoTemplate = (texto) => [...new Set([...texto.matchAll(RE)].map((m) => m[1]))];

function main(argv) {
  const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const tpl = opt('--tpl');
  if (!tpl) { console.error('uso: node renderizar.mjs --tpl <arquivo> [--config <json>] [--out <arquivo>] [--forcar]'); return 2; }
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(path.resolve(opt('--config', 'harness.config.json')), 'utf8')); } catch (e) { console.error(`config ilegível: ${e.message}`); return 2; }
  const { saida, faltam } = renderizar(fs.readFileSync(path.resolve(tpl), 'utf8'), cfg.variaveis);
  if (faltam.length) { console.error(`SEM VALOR em variaveis: ${faltam.join(', ')}`); return 1; }
  const out = opt('--out');
  if (!out) { process.stdout.write(saida); return 0; }
  const alvo = path.resolve(out);
  if (fs.existsSync(alvo) && !argv.includes('--forcar')) { console.error(`destino existe: ${alvo} (use --forcar)`); return 1; }
  fs.mkdirSync(path.dirname(alvo), { recursive: true });
  fs.writeFileSync(alvo, saida);
  console.log(`escrito ${alvo}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
