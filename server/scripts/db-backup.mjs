#!/usr/bin/env node
// db-backup — cópia atômica e íntegra de dev.db (+ vectors.db quando presente) via SQLite VACUUM INTO
// com geração de manifesto JSON (SHA-256 + contagens-sentinela) para conferência pelo restore-check.mjs (H5).
//
// Uso:
//   node scripts/db-backup.mjs [--db <caminho>] [--vectors-db <caminho>] [--out-dir <pasta>] [--release <tag>]
//
// Saída:
//   dev-<ts>.db, vectors-<ts>.db (quando presente) e backup-<ts>.manifest.json.
//   Exit 0 se íntegro; Exit 1 em qualquer divergência de integridade ou contagem.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const SERVER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : (args[i + 1] ?? fallback);
};

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function atomicWriteJson(filePath, obj) {
  const tmp = `${filePath}.tmp`;
  writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n', 'utf8');
  renameSync(tmp, filePath);
}

function resolveSourcePath() {
  const dbArg = flag('db', null);
  if (dbArg) return resolve(dbArg);
  const envUrl = process.env.DATABASE_URL;
  if (envUrl && envUrl.startsWith('file:')) {
    return resolve(join(SERVER, 'prisma'), envUrl.slice('file:'.length));
  }
  return join(SERVER, 'prisma', 'prisma', 'dev.db');
}

function resolveVectorsPath(sourceDb) {
  const vArg = flag('vectors-db', null);
  if (vArg) return resolve(vArg);
  if (process.env.VECTOR_DB_PATH) return resolve(process.env.VECTOR_DB_PATH);
  const sibling = join(dirname(sourceDb), 'vectors.db');
  return existsSync(sibling) ? sibling : null;
}

function loadSqliteDriver() {
  try {
    const Database = require('better-sqlite3');
    return { kind: 'better-sqlite3', Database };
  } catch {
    const { PrismaClient } = require(join(SERVER, 'generated', 'prisma'));
    return { kind: 'prisma', PrismaClient };
  }
}

const SENTINEL_TABLES = ['journal_entries', 'users', 'units', 'accounting_bindings'];

async function readSentinels(driver, dbPath) {
  const counts = {};
  if (driver.kind === 'better-sqlite3') {
    const db = new driver.Database(dbPath, { readonly: true });
    try {
      const existing = new Set(
        db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name),
      );
      for (const tbl of SENTINEL_TABLES) {
        if (existing.has(tbl)) {
          counts[tbl] = Number(db.prepare(`SELECT COUNT(*) AS c FROM "${tbl}"`).get().c);
        }
      }
      return counts;
    } finally {
      db.close();
    }
  }
  const client = new driver.PrismaClient({ datasources: { db: { url: `file:${dbPath.replace(/\\/g, '/')}` } } });
  try {
    const rows = await client.$queryRawUnsafe(`SELECT name FROM sqlite_master WHERE type='table'`);
    const existing = new Set(rows.map((r) => r.name));
    for (const tbl of SENTINEL_TABLES) {
      if (existing.has(tbl)) {
        const [{ count }] = await client.$queryRawUnsafe(`SELECT COUNT(*) AS count FROM "${tbl}"`);
        counts[tbl] = Number(count);
      }
    }
    return counts;
  } finally {
    await client.$disconnect();
  }
}

async function vacuumInto(driver, srcPath, destPath) {
  const escapedDest = destPath.replace(/'/g, "''");
  if (driver.kind === 'better-sqlite3') {
    const db = new driver.Database(srcPath, { readonly: true });
    try {
      db.exec(`VACUUM INTO '${escapedDest}'`);
    } finally {
      db.close();
    }
    return;
  }
  const client = new driver.PrismaClient({ datasources: { db: { url: `file:${srcPath.replace(/\\/g, '/')}` } } });
  try {
    await client.$executeRawUnsafe(`VACUUM INTO '${escapedDest}'`);
  } finally {
    await client.$disconnect();
  }
}

async function checkIntegrity(driver, dbPath) {
  if (driver.kind === 'better-sqlite3') {
    const db = new driver.Database(dbPath, { readonly: true });
    try {
      const rows = db.pragma('integrity_check');
      return rows.length === 1 && rows[0].integrity_check === 'ok';
    } finally {
      db.close();
    }
  }
  const client = new driver.PrismaClient({ datasources: { db: { url: `file:${dbPath.replace(/\\/g, '/')}` } } });
  try {
    const rows = await client.$queryRawUnsafe(`PRAGMA integrity_check`);
    return rows.length === 1 && rows[0].integrity_check === 'ok';
  } finally {
    await client.$disconnect();
  }
}

const SOURCE = resolveSourcePath();
const VECTORS_SOURCE = resolveVectorsPath(SOURCE);
const OUT_DIR = resolve(flag('out-dir', join(SERVER, 'prisma', 'backups')));
const RELEASE = flag('release', process.env.APP_RELEASE || process.env.RELEASE_TAG || 'dev');

if (!existsSync(SOURCE)) {
  console.error(`FALHOU: banco de origem não existe: ${SOURCE}`);
  process.exit(1);
}
if (statSync(SOURCE).size === 0) {
  console.error(`FALHOU: banco de origem tem 0 byte (vazio): ${SOURCE}. Confira DATABASE_URL / --db.`);
  process.exit(1);
}

mkdirSync(OUT_DIR, { recursive: true });

const now = new Date();
const ts = now.toISOString().replace(/[-:T]/g, '').slice(0, 14); // YYYYMMDDHHMMSS
const destPath = join(OUT_DIR, `dev-${ts}.db`);
const vectorsDestPath = join(OUT_DIR, `vectors-${ts}.db`);
const manifestPath = join(OUT_DIR, `backup-${ts}.manifest.json`);

if (existsSync(destPath)) {
  console.error(`FALHOU: destino já existe (VACUUM INTO recusa sobrescrever): ${destPath}`);
  process.exit(1);
}

const driver = loadSqliteDriver();
console.log(`origem: ${SOURCE} (driver=${driver.kind})`);

const sentinelsBefore = await readSentinels(driver, SOURCE);
const ausentes = SENTINEL_TABLES.filter((t) => !(t in sentinelsBefore));
if (ausentes.length > 0) {
  console.error(
    `FALHOU: banco de origem não tem as tabelas-sentinela (${ausentes.join(', ')}) — não é o banco da aplicação. ` +
      'Confira DATABASE_URL / --db. Nenhum backup foi gerado.',
  );
  process.exit(1);
}
try {
  await vacuumInto(driver, SOURCE, destPath);
} catch (e) {
  console.error(`FALHOU: VACUUM INTO (dev.db): ${e.message ?? e}`);
  process.exit(1);
}
console.log(`backup gerado: ${destPath}`);

const integrityOk = await checkIntegrity(driver, destPath);
const sentinelsAfter = await readSentinels(driver, destPath);

console.log(`integrity_check: ${integrityOk ? 'ok' : 'FALHOU'}`);
console.log(`sentinels: fonte=${JSON.stringify(sentinelsBefore)} · cópia=${JSON.stringify(sentinelsAfter)}`);

if (!integrityOk) {
  console.error('\nFALHOU: integrity_check da cópia dev.db não retornou "ok".');
  process.exit(1);
}
for (const [tbl, expected] of Object.entries(sentinelsBefore)) {
  if (sentinelsAfter[tbl] !== expected) {
    console.error(`\nFALHOU: contagem de ${tbl} não bate (fonte=${expected}, cópia=${sentinelsAfter[tbl]}).`);
    process.exit(1);
  }
}

const filesMeta = {
  db: {
    filename: basename(destPath),
    size_bytes: statSync(destPath).size,
    sha256: sha256File(destPath),
  },
};

if (VECTORS_SOURCE && existsSync(VECTORS_SOURCE)) {
  try {
    await vacuumInto(driver, VECTORS_SOURCE, vectorsDestPath);
    const vecOk = await checkIntegrity(driver, vectorsDestPath);
    if (!vecOk) {
      console.error('\nFALHOU: integrity_check da cópia vectors.db não retornou "ok".');
      process.exit(1);
    }
    filesMeta.vectors = {
      filename: basename(vectorsDestPath),
      size_bytes: statSync(vectorsDestPath).size,
      sha256: sha256File(vectorsDestPath),
    };
    console.log(`backup vetores: ${vectorsDestPath} (integrity_check=ok)`);
  } catch (e) {
    console.error(`FALHOU: backup vectors.db: ${e.message ?? e}`);
    process.exit(1);
  }
}

const manifest = {
  version: 1,
  created_at: now.toISOString(),
  release: RELEASE,
  files: filesMeta,
  sentinels: sentinelsAfter,
};
atomicWriteJson(manifestPath, manifest);

console.log(`manifesto: ${manifestPath}`);
console.log(`\nOK: backup íntegro em ${destPath}.`);
