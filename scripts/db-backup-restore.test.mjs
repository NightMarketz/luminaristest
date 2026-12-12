// Testes do backup (server/scripts/db-backup.mjs) e do ensaio de restauração (server/scripts/restore-check.mjs).
// Regra: banco vazio, de 0 byte, sem tabelas-sentinela ou com DATABASE_URL apontando para o nada NUNCA sai "íntegro".
// Rodar: node --test scripts/db-backup-restore.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BACKUP = join(ROOT, 'server', 'scripts', 'db-backup.mjs');
const RESTORE = join(ROOT, 'server', 'scripts', 'restore-check.mjs');
const require = createRequire(join(ROOT, 'server', 'package.json'));
const Database = require('better-sqlite3');

const SENTINELS = ['journal_entries', 'users', 'units', 'accounting_bindings'];

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'luminaris-backup-test-'));
  return { dir, out: join(dir, 'out'), cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

function runBackup(dbPath, outDir) {
  return spawnSync(process.execPath, [BACKUP, '--db', dbPath, '--out-dir', outDir], { encoding: 'utf8' });
}

function runRestore(manifestPath) {
  return spawnSync(process.execPath, [RESTORE, '--manifest', manifestPath, '--json'], { encoding: 'utf8' });
}

/** Banco SQLite real com as quatro tabelas-sentinela e uma linha em cada. */
function makeFullDb(path) {
  const db = new Database(path);
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE units (id TEXT PRIMARY KEY);
    CREATE TABLE journal_entries (id TEXT PRIMARY KEY);
    CREATE TABLE accounting_bindings (id TEXT PRIMARY KEY);
    INSERT INTO users VALUES ('u1');
    INSERT INTO units VALUES ('un1');
    INSERT INTO journal_entries VALUES ('je1');
    INSERT INTO accounting_bindings VALUES ('ab1');
  `);
  db.close();
}

/** Banco SQLite válido, porém sem nenhuma tabela-sentinela (ex.: DATABASE_URL apontando para outro banco). */
function makeForeignDb(path) {
  const db = new Database(path);
  db.exec('CREATE TABLE outra_coisa (id TEXT PRIMARY KEY); INSERT INTO outra_coisa VALUES (\'x\');');
  db.close();
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function listBackupArtifacts(outDir) {
  try {
    return readdirSync(outDir).filter((f) => f.endsWith('.db') || f.endsWith('.manifest.json'));
  } catch {
    return [];
  }
}

test('db-backup: arquivo SQLite de 0 byte sai com erro e não gera backup', () => {
  const s = sandbox();
  try {
    const empty = join(s.dir, 'dev.db');
    writeFileSync(empty, '');
    const r = runBackup(empty, s.out);
    assert.notEqual(r.status, 0, `esperado exit != 0; stdout=${r.stdout} stderr=${r.stderr}`);
    assert.deepEqual(listBackupArtifacts(s.out), []);
  } finally {
    s.cleanup();
  }
});

test('db-backup: banco sem tabelas-sentinela sai com erro e não gera backup', () => {
  const s = sandbox();
  try {
    const foreign = join(s.dir, 'dev.db');
    makeForeignDb(foreign);
    const r = runBackup(foreign, s.out);
    assert.notEqual(r.status, 0, `esperado exit != 0; stdout=${r.stdout} stderr=${r.stderr}`);
    assert.deepEqual(listBackupArtifacts(s.out), []);
  } finally {
    s.cleanup();
  }
});

test('db-backup: DATABASE_URL apontando para arquivo inexistente sai com erro', () => {
  const s = sandbox();
  try {
    const r = runBackup(join(s.dir, 'nao-existe.db'), s.out);
    assert.notEqual(r.status, 0);
    assert.deepEqual(listBackupArtifacts(s.out), []);
  } finally {
    s.cleanup();
  }
});

test('db-backup: banco íntegro com as quatro tabelas-sentinela continua saindo OK (controle)', () => {
  const s = sandbox();
  try {
    const full = join(s.dir, 'dev.db');
    makeFullDb(full);
    const r = runBackup(full, s.out);
    assert.equal(r.status, 0, `stdout=${r.stdout} stderr=${r.stderr}`);
    const manifest = listBackupArtifacts(s.out).find((f) => f.endsWith('.manifest.json'));
    assert.ok(manifest, 'manifesto gerado');
  } finally {
    s.cleanup();
  }
});

test('restore-check: manifesto sem sentinelas + banco de 0 byte sai com erro', () => {
  const s = sandbox();
  try {
    mkdirSync(s.out, { recursive: true });
    const emptyBackup = join(s.out, 'dev-20261208000000.db');
    writeFileSync(emptyBackup, '');
    const manifest = join(s.out, 'backup-20261208000000.manifest.json');
    writeFileSync(
      manifest,
      JSON.stringify({
        version: 1,
        created_at: new Date().toISOString(),
        release: 'test',
        files: { db: { filename: 'dev-20261208000000.db', size_bytes: 0, sha256: sha256(emptyBackup) } },
        sentinels: {},
      }),
    );
    const r = runRestore(manifest);
    assert.notEqual(r.status, 0, `esperado exit != 0; stdout=${r.stdout} stderr=${r.stderr}`);
    const body = JSON.parse(r.stdout);
    assert.equal(body.ok, false);
  } finally {
    s.cleanup();
  }
});

test('restore-check: backup íntegro gerado pelo db-backup passa (controle)', () => {
  const s = sandbox();
  try {
    const full = join(s.dir, 'dev.db');
    makeFullDb(full);
    const b = runBackup(full, s.out);
    assert.equal(b.status, 0, `backup: stdout=${b.stdout} stderr=${b.stderr}`);
    const manifest = join(s.out, listBackupArtifacts(s.out).find((f) => f.endsWith('.manifest.json')));
    const r = runRestore(manifest);
    assert.equal(r.status, 0, `restore: stdout=${r.stdout} stderr=${r.stderr}`);
    assert.equal(JSON.parse(r.stdout).ok, true);
  } finally {
    s.cleanup();
  }
});

test('constantes: as quatro sentinelas do teste batem com o db-backup', () => {
  const src = readFileSync(BACKUP, 'utf8');
  for (const t of SENTINELS) assert.match(src, new RegExp(`'${t}'`));
});
