// Prova do deploy: a migração roda pela etapa separada scripts/migrate-deploy.mjs (com backup antes),
// dentro do container do server, ANTES do swap (`up -d`). Não chama o Docker de verdade: um preload
// troca spawnSync('docker') por um registrador que grava os argumentos e devolve o status pedido.
// Rodar: node --test scripts/deploy-migrate.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEPLOY = join(ROOT, 'scripts', 'deploy', 'deploy.mjs');

const PRELOAD = `
import cp from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { appendFileSync } from 'node:fs';
const realSpawn = cp.spawnSync;
cp.spawnSync = (cmd, args = [], opts = {}) => {
  if (cmd !== 'docker') return realSpawn(cmd, args, opts);
  const line = args.join(' ');
  appendFileSync(process.env.FAKE_DOCKER_LOG, line + '\\n');
  const failOn = process.env.FAKE_DOCKER_FAIL_ON;
  const status = failOn && line.includes(failOn) ? 1 : 0;
  return { status, signal: null, stdout: '', stderr: '', pid: 0, output: [], error: undefined };
};
syncBuiltinESMExports();
globalThis.fetch = async () => ({
  ok: true,
  status: 200,
  json: async () => ({ status: 'ok', release: process.env.FAKE_RELEASE }),
});
`;

const RELEASE = 'release-20261208-1200';

function fixtures(dir) {
  const instance = {
    version: 1,
    slug: 'teste-cliente',
    domain: 'teste.example.com',
    ports: { server: 4001, web: 4002 },
    release: 'release-20261201-0900',
    images: { server_ref: 'ghcr.io/x/server@sha256:aaa', web_ref: 'ghcr.io/x/web@sha256:bbb' },
    canary: false,
  };
  const lock = {
    version: 1,
    release: RELEASE,
    images: { server: { ref: 'ghcr.io/x/server@sha256:ccc' }, web: { ref: 'ghcr.io/x/web@sha256:ddd' } },
  };
  const instPath = join(dir, 'instance.json');
  const lockPath = join(dir, 'release-lock.json');
  const envPath = join(dir, '.env');
  writeFileSync(instPath, JSON.stringify(instance));
  writeFileSync(lockPath, JSON.stringify(lock));
  writeFileSync(envPath, 'SEGREDO_DE_TESTE=nao-usado\n');
  return { instPath, lockPath, envPath };
}

function runDeploy({ failOn, extraInstance } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'luminaris-deploy-migrate-'));
  try {
    const { instPath, lockPath, envPath } = fixtures(dir);
    if (extraInstance) {
      writeFileSync(instPath, JSON.stringify({ ...JSON.parse(readFileSync(instPath, 'utf8')), ...extraInstance }));
    }
    const preloadPath = join(dir, 'fake-docker-preload.mjs');
    writeFileSync(preloadPath, PRELOAD);
    const logPath = join(dir, 'docker.log');
    const r = spawnSync(
      process.execPath,
      [
        '--import', pathToFileURL(preloadPath).href,
        DEPLOY,
        '--instance', instPath,
        '--release-lock', lockPath,
        '--env-file', envPath,
        '--wait-seconds', '0',
        '--poll-interval', '1',
      ],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          FAKE_DOCKER_LOG: logPath,
          FAKE_RELEASE: RELEASE,
          FAKE_DOCKER_FAIL_ON: failOn ?? '',
        },
      },
    );
    const log = (() => {
      try {
        return readFileSync(logPath, 'utf8').split('\n').filter(Boolean);
      } catch {
        return [];
      }
    })();
    const instance = JSON.parse(readFileSync(instPath, 'utf8'));
    return { status: r.status, stdout: r.stdout, stderr: r.stderr, log, instance };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('deploy: migração passa por scripts/migrate-deploy.mjs com --backup-dir, antes do up -d', () => {
  const r = runDeploy();
  assert.equal(r.status, 0, `stdout=${r.stdout} stderr=${r.stderr}`);
  const migrateIdx = r.log.findIndex((l) => l.includes('migrate-deploy.mjs'));
  const upIdx = r.log.findIndex((l) => l.includes(' up -d'));
  assert.ok(migrateIdx >= 0, `chamada do migrate-deploy.mjs ausente. log:\n${r.log.join('\n')}`);
  assert.ok(upIdx > migrateIdx, 'o swap (up -d) tem de vir DEPOIS da migração com backup');
  assert.match(r.log[migrateIdx], /--backup-dir\s+\S+/, 'migrate-deploy.mjs precisa de --backup-dir');
  assert.match(r.log[migrateIdx], /\bnode\b.*\/app\/scripts\/migrate-deploy\.mjs/, 'caminho dentro da imagem');
});

test('deploy: nenhum prisma migrate deploy direto (contorna o backup)', () => {
  const r = runDeploy();
  assert.equal(r.status, 0, `stdout=${r.stdout} stderr=${r.stderr}`);
  assert.ok(r.log.length >= 3, `o preload não registrou o fluxo: ${r.log.join(' | ')}`);
  for (const l of r.log) {
    assert.doesNotMatch(l, /prisma\/build\/index\.js/, `comando direto do prisma: ${l}`);
    assert.doesNotMatch(l, /\bmigrate deploy\b/, `comando direto do prisma: ${l}`);
  }
});

test('deploy: falha na migração aborta o swap (sem up -d)', () => {
  const r = runDeploy({ failOn: 'migrate-deploy.mjs' });
  assert.equal(r.status, 1, `stdout=${r.stdout} stderr=${r.stderr}`);
  assert.ok(r.log.some((l) => l.includes('migrate-deploy.mjs')), 'a migração precisa ter sido tentada');
  assert.ok(!r.log.some((l) => l.includes(' up -d')), 'up -d não pode rodar com migração falha');
});

const migrateLine = (r) => r.log.find((l) => l.includes('migrate-deploy.mjs'));

test('deploy: primeiro deploy não exige banco e grava a marca de banco migrado', () => {
  const r = runDeploy();
  assert.equal(r.status, 0, `stderr=${r.stderr}`);
  assert.doesNotMatch(migrateLine(r), /--exigir-banco/);
  assert.equal(r.instance.banco_migrado_em, RELEASE);
});

test('deploy: instância que já teve banco passa --exigir-banco e mantém a marca original', () => {
  const r = runDeploy({ extraInstance: { banco_migrado_em: 'release-20261101-0900' } });
  assert.equal(r.status, 0, `stderr=${r.stderr}`);
  assert.match(migrateLine(r), /--exigir-banco/);
  assert.equal(r.instance.banco_migrado_em, 'release-20261101-0900');
});

test('deploy: migração que falha não marca a instância', () => {
  const r = runDeploy({ failOn: 'migrate-deploy.mjs' });
  assert.equal(r.instance.banco_migrado_em, undefined);
});

test('deploy: a marca sobrevive ao rollback (up -d falhou depois de migrar)', () => {
  const r = runDeploy({ failOn: ' up -d' });
  assert.equal(r.status, 1, `stdout=${r.stdout}`);
  assert.equal(r.instance.release, 'release-20261201-0900');
  assert.equal(r.instance.banco_migrado_em, RELEASE);
});
