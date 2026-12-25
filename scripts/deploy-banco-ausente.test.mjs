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

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'luminaris-banco-ausente-'));
  const db = join(dir, 'dados', 'dev.db');
  const backups = join(dir, 'backups');
  const migrate = (extra = []) => {
    const r = spawnSync(process.execPath, [SCRIPT, '--db', db, '--backup-dir', backups, ...extra], {
      encoding: 'utf8',
      env: { ...process.env, VECTOR_DB_PATH: '' },
    });
    return { status: r.status, out: r.stdout + r.stderr };
  };
  return { db, backups, migrate, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test('migrate-deploy --exigir-banco: banco ausente falha com mensagem clara e não cria nada', () => {
  const s = sandbox();
  try {
    const r = s.migrate(['--exigir-banco']);
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /BANCO AUSENTE em .*dev\.db/);
    assert.match(r.out, /nada foi criado/);
    assert.equal(existsSync(s.db), false, 'não pode criar banco vazio');
    assert.equal(existsSync(s.backups), false, 'nem a pasta de backup');
  } finally {
    s.cleanup();
  }
});

test('migrate-deploy sem a flag: primeiro deploy continua; com o banco presente, a flag não atrapalha', () => {
  const s = sandbox();
  try {
    const first = s.migrate();
    assert.equal(first.status, 0, first.out);
    assert.match(first.out, /primeiro deploy/);
    assert.equal(existsSync(s.db), true);
    assert.match(first.out, /^MIGRACAO_APLICADA=sim$/m);

    const second = s.migrate(['--exigir-banco']);
    assert.equal(second.status, 0, second.out);
    assert.match(second.out, /^backup ok: /m);
    assert.match(second.out, /^MIGRACAO_APLICADA=nao$/m);
  } finally {
    s.cleanup();
  }
});
