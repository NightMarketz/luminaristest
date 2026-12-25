// Banco ausente numa instância com histórico (volume trocado, DATABASE_URL errado) NÃO é primeiro deploy.
// Roda o scripts/migrate-deploy.mjs de verdade contra um caminho temporário; precisa do client do Prisma
// gerado em server/ (o job scripts-tests roda `npm ci`).
// Rodar: node --test scripts/deploy-banco-ausente.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'scripts', 'migrate-deploy.mjs');

function migrate(extra = []) {
  const dir = mkdtempSync(join(tmpdir(), 'luminaris-banco-ausente-'));
  const db = join(dir, 'dados', 'dev.db');
  const backups = join(dir, 'backups');
  try {
    const r = spawnSync(process.execPath, [SCRIPT, '--db', db, '--backup-dir', backups, ...extra], {
      encoding: 'utf8',
      env: { ...process.env, VECTOR_DB_PATH: '' },
    });
    return { status: r.status, out: r.stdout + r.stderr, criouBanco: existsSync(db), criouBackups: existsSync(backups) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('migrate-deploy --exigir-banco: banco ausente falha com mensagem clara e não cria nada', () => {
  const r = migrate(['--exigir-banco']);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /BANCO AUSENTE em .*dev\.db/);
  assert.match(r.out, /nada foi criado/);
  assert.equal(r.criouBanco, false, 'não pode criar banco vazio');
  assert.equal(r.criouBackups, false, 'nem a pasta de backup');
});

test('migrate-deploy sem a flag: primeiro deploy de verdade continua criando e migrando', () => {
  const r = migrate();
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /primeiro deploy/);
  assert.equal(r.criouBanco, true);
});
