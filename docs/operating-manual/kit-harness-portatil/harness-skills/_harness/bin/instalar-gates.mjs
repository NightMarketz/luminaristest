#!/usr/bin/env node
// Copia para <alvo>/scripts/ só os gates que o NÍVEL de adoção pede (fonte: _harness/gates/, embarcada pelo instalar.mjs).
//   node instalar-gates.mjs --alvo <dir> [--nivel N0|N1|N2|N3] [--aplicar] [--forcar]
// Sem --nivel lê fluxo.nivel de <alvo>/harness.config.json. Sem --aplicar é SIMULAÇÃO. Sem --forcar não sobrescreve.
// Saída: 0 ok (inclui "nada a copiar em N0") · 1 conflito · 2 uso errado / config ilegível.
//   N0: nenhum · N1: dor-gate, lacunas · N2 e N3: + classe-risco, heavy-slot
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const GATES = path.join(AQUI, '..', 'gates');
export const POR_NIVEL = {
  N0: [],
  N1: ['dor-gate.mjs', 'dor-gate.test.mjs', 'lacunas.mjs'],
  N2: ['dor-gate.mjs', 'dor-gate.test.mjs', 'lacunas.mjs', 'classe-risco.mjs', 'heavy-slot.cjs', 'heavy-slot.test.mjs'],
  N3: ['dor-gate.mjs', 'dor-gate.test.mjs', 'lacunas.mjs', 'classe-risco.mjs', 'heavy-slot.cjs', 'heavy-slot.test.mjs'],
};

export function planoGates(nivel, alvo) {
  return (POR_NIVEL[nivel] ?? []).map((f) => ({ de: path.join(GATES, f), para: path.join(alvo, 'scripts', f) }));
}

function main(argv) {
  const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  const alvo = path.resolve(opt('--alvo') ?? '');
  if (!opt('--alvo') || !fs.existsSync(alvo)) { console.error('uso: instalar-gates.mjs --alvo <dir> [--nivel N0..N3] [--aplicar] [--forcar]'); return 2; }
  let nivel = opt('--nivel');
  if (!nivel) {
    try { nivel = JSON.parse(fs.readFileSync(path.join(alvo, 'harness.config.json'), 'utf8')).fluxo?.nivel; } catch (e) { console.error(`sem --nivel e config ilegível: ${e.message}`); return 2; }
  }
  if (!(nivel in POR_NIVEL)) { console.error(`nível inválido: ${nivel} (use N0, N1, N2 ou N3)`); return 2; }
  const itens = planoGates(nivel, alvo);
  if (!itens.length) { console.log(`${nivel}: nenhum gate a instalar`); return 0; }
  const faltam = itens.filter((i) => !fs.existsSync(i.de));
  if (faltam.length) { console.error(`gates ausentes no pacote: ${faltam.map((i) => path.basename(i.de)).join(', ')}`); return 2; }
  const conflitos = itens.filter((i) => fs.existsSync(i.para));
  if (conflitos.length && !argv.includes('--forcar')) { console.error(`CONFLITO: já existem (use --forcar):\n- ${conflitos.map((c) => c.para).join('\n- ')}`); return 1; }
  const aplicar = argv.includes('--aplicar');
  for (const i of itens) if (aplicar) { fs.mkdirSync(path.dirname(i.para), { recursive: true }); fs.copyFileSync(i.de, i.para); }
  console.log(`${aplicar ? 'COPIADOS' : 'SIMULAÇÃO (nada escrito)'} (${nivel}): ${itens.map((i) => path.basename(i.para)).join(', ')} → ${path.join(alvo, 'scripts')}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
