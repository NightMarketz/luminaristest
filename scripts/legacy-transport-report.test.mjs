// node --test scripts/legacy-transport-report.test.mjs
// Relatório do transporte da sessão (BE-INCR-FIX-AUTH-CONTA-19, escolha 6), sobre uma pasta de exemplo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../server/scripts/legacy-transport-report.mjs');
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();

function exampleDir(records) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luminaris-transporte-'));
  for (const record of records) {
    const line = typeof record === 'string' ? record : JSON.stringify({ ip: '203.0.113.7', method: 'GET', ...record });
    const day = (typeof record === 'string' ? daysAgo(1) : record.timestamp).slice(0, 10);
    fs.appendFileSync(path.join(dir, `access-${day}.ndjson`), `${line}\n`);
  }
  return dir;
}
const env = (dir) => ({ ...process.env, LOG_ACCESS_DIR: dir });

test('conta por dia e transporte, data a última linha antiga e lista conta e rota recentes, sem IP', () => {
  const old = daysAgo(45);
  const legacy = daysAgo(3);
  const dir = exampleDir([
    { timestamp: old, userId: 'u-antigo', route: '/api/velho', transport: 'bearer' },
    { timestamp: daysAgo(4), userId: 'u-bearer', route: '/api/a', transport: 'bearer' },
    { timestamp: legacy, userId: 'u-cookie-velho', route: '/api/b', transport: 'legacy-cookie' },
    { timestamp: daysAgo(1), userId: 'u-novo', route: '/api/c', transport: 'cookie' },
    { timestamp: daysAgo(1), userId: 'u-sem', route: '/api/d' },
    '{quebrada',
  ]);
  try {
    const out = execFileSync(process.execPath, [SCRIPT], { env: env(dir), encoding: 'utf8' });
    const rowOf = (iso) => out.split('\n').find((l) => l.startsWith(iso.slice(0, 10))).trim().split(/\s+/).slice(1);
    assert.deepEqual(rowOf(daysAgo(1)), ['1', '0', '0', '1']);
    assert.deepEqual(rowOf(legacy), ['0', '0', '1', '0']);
    assert.deepEqual(rowOf(old), ['0', '1', '0', '0']);
    assert.match(out, new RegExp(`Última linha antiga \\(bearer ou legacy-cookie\\): ${legacy.slice(0, 16)}`));
    assert.match(out, /Linhas ilegíveis, fora da contagem: 1/);
    assert.match(out, /u-bearer {2}bearer {2}GET \/api\/a/);
    assert.match(out, /u-cookie-velho {2}legacy-cookie {2}GET \/api\/b/);
    assert.doesNotMatch(out, /u-antigo|u-novo|203\.0\.113\.7/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('pasta sem registro sai com erro: não vale como prova de que o caminho antigo parou', () => {
  const dir = exampleDir([]);
  try {
    const run = spawnSync(process.execPath, [SCRIPT], { env: env(dir), encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stdout, /não prova nada/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
