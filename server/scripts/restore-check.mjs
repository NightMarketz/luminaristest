#!/usr/bin/env node
// restore-check.mjs — Ensaio automatizado de restauração (Fase H5 / Game Day SRE).
//
// Valida um backup gerado por `server/scripts/db-backup.mjs`:
//   1. Lê o manifesto JSON e confere RPO (idade do backup <= --max-rpo-hours, padrão 24h).
//   2. Confere SHA-256 de dev.db e vectors.db (quando presente).
//   3. Restaura em diretório temporário limpo (nunca sobre o banco ativo).
//   4. Executa `PRAGMA integrity_check` e `PRAGMA foreign_key_check`.
//   5. Compara contagens-sentinela com o manifesto.
//   6. Opcionalmente verifica boot de `/health/ready` (quando `--boot-check` e `dist/app.js` presente).
//   7. Mede RTO (tempo total de restauração) contra `--max-rto-seconds` (padrão 600s).
//
// Uso:
//   node server/scripts/restore-check.mjs --manifest <caminho>
//                                         [--max-rpo-hours 24] [--max-rto-seconds 600]
//                                         [--boot-check] [--json]
//
// Saídas: 0 OK, 1 falha de integridade/RPO/RTO/contagem, 2 uso inválido.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const SERVER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

// Mesmo conjunto de tabelas-sentinela do db-backup.mjs (SENTINEL_TABLES).
const REQUIRED_SENTINELS = ['journal_entries', 'users', 'units', 'accounting_bindings'];

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(`--${name}`);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : (args[i + 1] ?? fallback);
};

const manifestArg = flag('manifest', null);
if (!manifestArg) {
  console.error('uso: node server/scripts/restore-check.mjs --manifest <backup-*.manifest.json> [--max-rpo-hours 24] [--max-rto-seconds 600] [--boot-check] [--json]');
  process.exit(2);
}

const manifestPath = resolve(manifestArg);
const maxRpoHours = Number(flag('max-rpo-hours', '24'));
const maxRtoSeconds = Number(flag('max-rto-seconds', '600'));
const bootCheck = hasFlag('boot-check');
const asJson = hasFlag('json');

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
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

async function inspectRestoredDb(driver, dbPath, sentinelKeys) {
  if (driver.kind === 'better-sqlite3') {
    const db = new driver.Database(dbPath, { readonly: true });
    try {
      const integ = db.pragma('integrity_check');
      const integrityOk = integ.length === 1 && integ[0].integrity_check === 'ok';
      const fk = db.pragma('foreign_key_check');
      const sentinels = {};
      for (const tbl of sentinelKeys) {
        sentinels[tbl] = Number(db.prepare(`SELECT COUNT(*) AS c FROM "${tbl}"`).get().c);
      }
      return { integrityOk, fkViolations: fk.length, sentinels };
    } finally {
      db.close();
    }
  }
  const client = new driver.PrismaClient({ datasources: { db: { url: `file:${dbPath.replace(/\\/g, '/')}` } } });
  try {
    const integ = await client.$queryRawUnsafe(`PRAGMA integrity_check`);
    const integrityOk = integ.length === 1 && integ[0].integrity_check === 'ok';
    const fk = await client.$queryRawUnsafe(`PRAGMA foreign_key_check`);
    const sentinels = {};
    for (const tbl of sentinelKeys) {
      const [{ count }] = await client.$queryRawUnsafe(`SELECT COUNT(*) AS count FROM "${tbl}"`);
      sentinels[tbl] = Number(count);
    }
    return { integrityOk, fkViolations: fk.length, sentinels };
  } finally {
    await client.$disconnect();
  }
}

async function checkVectorsIntegrity(driver, vecPath) {
  if (driver.kind === 'better-sqlite3') {
    const db = new driver.Database(vecPath, { readonly: true });
    try {
      const integ = db.pragma('integrity_check');
      return integ.length === 1 && integ[0].integrity_check === 'ok';
    } finally {
      db.close();
    }
  }
  const client = new driver.PrismaClient({ datasources: { db: { url: `file:${vecPath.replace(/\\/g, '/')}` } } });
  try {
    const integ = await client.$queryRawUnsafe(`PRAGMA integrity_check`);
    return integ.length === 1 && integ[0].integrity_check === 'ok';
  } finally {
    await client.$disconnect();
  }
}

const t0 = performance.now();
const failures = [];
const result = {
  ok: false,
  manifest: manifestPath,
  rpo_hours: null,
  max_rpo_hours: maxRpoHours,
  rto_seconds: null,
  max_rto_seconds: maxRtoSeconds,
  sha256_ok: false,
  integrity_ok: false,
  fk_violations: null,
  sentinels_ok: false,
  vectors_ok: null,
  boot_health: bootCheck ? 'pending' : 'skipped',
  failures,
};

const tempDir = mkdtempSync(join(tmpdir(), 'luminaris-restore-check-'));
try {
  if (!existsSync(manifestPath)) {
    throw new Error(`manifesto não encontrado: ${manifestPath}`);
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (!manifest?.files?.db?.filename || !manifest?.files?.db?.sha256) {
    throw new Error('manifesto inválido: faltam campos files.db.filename/sha256');
  }

  // Mesmo conjunto que server/scripts/db-backup.mjs (SENTINEL_TABLES). Manifesto sem essas contagens
  // não prova que o backup é do banco da aplicação — um banco vazio passaria sem elas.
  const ausentesNoManifesto = REQUIRED_SENTINELS.filter((t) => !(t in (manifest.sentinels ?? {})));
  if (ausentesNoManifesto.length > 0) {
    failures.push(`manifesto sem sentinelas obrigatórias: ${ausentesNoManifesto.join(', ')}`);
  }

  const createdMs = Date.parse(manifest.created_at);
  if (Number.isNaN(createdMs)) {
    failures.push('created_at inválido no manifesto');
  } else {
    const ageHours = Number(((Date.now() - createdMs) / 3_600_000).toFixed(2));
    result.rpo_hours = ageHours;
    if (ageHours > maxRpoHours) {
      failures.push(`RPO excedido: backup tem ${ageHours}h (limite ${maxRpoHours}h)`);
    }
  }

  const backupDir = dirname(manifestPath);
  const srcDb = join(backupDir, manifest.files.db.filename);
  if (!existsSync(srcDb)) {
    throw new Error(`arquivo db ausente: ${srcDb}`);
  }

  if (statSync(srcDb).size === 0) {
    failures.push(`backup ${manifest.files.db.filename} tem 0 byte (vazio)`);
  }

  const actualDbSha = sha256File(srcDb);
  let shaOk = actualDbSha === manifest.files.db.sha256;
  if (!shaOk) {
    failures.push(`SHA-256 divergente em ${manifest.files.db.filename}`);
  }

  const restoredDb = join(tempDir, 'restored-dev.db');
  copyFileSync(srcDb, restoredDb);

  let restoredVec = null;
  if (manifest.files.vectors?.filename) {
    const srcVec = join(backupDir, manifest.files.vectors.filename);
    if (!existsSync(srcVec)) {
      failures.push(`arquivo vectors ausente: ${srcVec}`);
      shaOk = false;
    } else {
      const actualVecSha = sha256File(srcVec);
      if (actualVecSha !== manifest.files.vectors.sha256) {
        failures.push(`SHA-256 divergente em ${manifest.files.vectors.filename}`);
        shaOk = false;
      } else {
        restoredVec = join(tempDir, 'restored-vectors.db');
        copyFileSync(srcVec, restoredVec);
      }
    }
  }
  result.sha256_ok = shaOk;

  const driver = loadSqliteDriver();
  const sentinelKeys = Object.keys(manifest.sentinels ?? {});
  const inspected = await inspectRestoredDb(driver, restoredDb, sentinelKeys);
  result.integrity_ok = inspected.integrityOk;
  result.fk_violations = inspected.fkViolations;

  if (!inspected.integrityOk) failures.push('PRAGMA integrity_check falhou em restored-dev.db');
  if (inspected.fkViolations > 0) failures.push(`PRAGMA foreign_key_check retornou ${inspected.fkViolations} violações`);

  let sentinelsMatch = true;
  for (const [tbl, expected] of Object.entries(manifest.sentinels ?? {})) {
    if (inspected.sentinels[tbl] !== expected) {
      sentinelsMatch = false;
      failures.push(`contagem divergente em ${tbl}: esperado=${expected}, restaurado=${inspected.sentinels[tbl]}`);
    }
  }
  result.sentinels_ok = sentinelsMatch;

  if (restoredVec) {
    const vecOk = await checkVectorsIntegrity(driver, restoredVec);
    result.vectors_ok = vecOk;
    if (!vecOk) failures.push('PRAGMA integrity_check falhou em restored-vectors.db');
  }

  if (bootCheck) {
    const appPath = join(SERVER, 'dist', 'app.js');
    if (!existsSync(appPath)) {
      failures.push(`--boot-check pediu boot mas ${appPath} não existe (rode build antes)`);
      result.boot_health = 'missing_dist';
    } else {
      process.env.NODE_ENV = 'test';
      process.env.DATABASE_URL = `file:${restoredDb.replace(/\\/g, '/')}`;
      if (restoredVec) process.env.VECTOR_DB_PATH = restoredVec;
      const { createApp } = require(appPath);
      const app = createApp();
      const srv = await new Promise((res) => {
        const s = app.listen(0, '127.0.0.1', () => res(s));
      });
      try {
        const { port } = srv.address();
        const r = await fetch(`http://127.0.0.1:${port}/health/ready`);
        result.boot_health = r.ok ? `ok:${r.status}` : `fail:${r.status}`;
        if (!r.ok) failures.push(`/health/ready retornou HTTP ${r.status}`);
      } finally {
        await new Promise((res) => srv.close(res));
      }
    }
  }

  const rtoSeconds = Number(((performance.now() - t0) / 1000).toFixed(3));
  result.rto_seconds = rtoSeconds;
  if (rtoSeconds > maxRtoSeconds) {
    failures.push(`RTO excedido: ${rtoSeconds}s (limite ${maxRtoSeconds}s)`);
  }
  result.ok = failures.length === 0;
} catch (err) {
  result.rto_seconds = Number(((performance.now() - t0) / 1000).toFixed(3));
  failures.push(err?.message ?? String(err));
  result.ok = false;
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

if (asJson) {
  console.log(JSON.stringify(result, null, 2));
} else if (result.ok) {
  console.log(
    `OK rpo=${result.rpo_hours}h/<=${maxRpoHours}h rto=${result.rto_seconds}s/<=${maxRtoSeconds}s ` +
    `sha256=ok integrity=ok fk=0 sentinels=ok vectors=${result.vectors_ok === null ? 'n/a' : 'ok'} boot=${result.boot_health}`,
  );
} else {
  console.error(`FALHOU (${failures.length}): ${failures.join(' | ')}`);
}
process.exit(result.ok ? 0 : 1);
