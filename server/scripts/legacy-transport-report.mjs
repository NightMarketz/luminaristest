#!/usr/bin/env node
/**
 * Lê o registro de acesso (`src/lib/accessLog.ts`) e diz por onde as sessões chegam: `cookie`, ou os dois caminhos
 * antigos, `bearer` e `legacy-cookie`. É a evidência que autoriza retirar o caminho antigo (BRIEF
 * BE-INCR-FIX-AUTH-CONTA-19, escolha 6): 30 dias corridos sem nenhuma linha antiga, contados da última.
 *
 *   node scripts/legacy-transport-report.mjs          # na máquina da instância; `LOG_ACCESS_DIR` troca a pasta
 *
 * Imprime a contagem por dia, a data da última linha antiga e, das linhas antigas dos últimos 30 dias, a conta e a
 * rota. Nunca o IP.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const LEGACY = new Set(['bearer', 'legacy-cookie']);
const COLUMNS = ['cookie', 'bearer', 'legacy-cookie', 'sem campo'];
const RECENT_MS = 30 * 24 * 60 * 60 * 1000;

const dir =
  process.env.LOG_ACCESS_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../logs/access');
const files = fs.existsSync(dir)
  ? fs.readdirSync(dir).filter((name) => /^access-\d{4}-\d{2}-\d{2}\.ndjson$/.test(name)).sort()
  : [];

// Pasta vazia não é "ninguém usa o caminho antigo": sai com erro para não passar por prova.
if (!files.length) {
  console.log(`Sem registro de acesso em ${dir}: este resultado não prova nada sobre o caminho antigo.`);
  process.exit(1);
}

const since = Date.now() - RECENT_MS;
const recent = new Map();
let lastLegacy = null;
let unreadable = 0;

console.log(`Registro de acesso: ${dir}\n\ndia         ${COLUMNS.map((c) => c.padStart(14)).join('')}`);

for (const name of files) {
  const count = Object.fromEntries(COLUMNS.map((c) => [c, 0]));
  for (const line of fs.readFileSync(path.join(dir, name), 'utf8').split('\n').filter(Boolean)) {
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      unreadable += 1;
      continue;
    }
    const transport = record.transport ?? 'sem campo';
    count[transport] = (count[transport] ?? 0) + 1;
    if (!LEGACY.has(transport)) continue;
    if (!lastLegacy || record.timestamp > lastLegacy) lastLegacy = record.timestamp;
    if (Date.parse(record.timestamp) >= since) {
      const key = `${record.userId}  ${transport}  ${record.method} ${record.route}`;
      recent.set(key, (recent.get(key) ?? 0) + 1);
    }
  }
  console.log(`${name.slice(7, 17)}  ${COLUMNS.map((c) => String(count[c]).padStart(14)).join('')}`);
}

console.log(`\nÚltima linha antiga (bearer ou legacy-cookie): ${lastLegacy ?? 'nenhuma'}`);
// Linha ilegível pode esconder uso antigo: aparece para quem vai decidir.
if (unreadable) console.log(`Linhas ilegíveis, fora da contagem: ${unreadable}`);

if (recent.size) {
  console.log('\nLinhas antigas dos últimos 30 dias (vezes · conta · transporte · rota):');
  for (const [key, times] of [...recent].sort((a, b) => b[1] - a[1])) console.log(`${String(times).padStart(6)}  ${key}`);
}
