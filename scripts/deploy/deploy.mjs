#!/usr/bin/env node
// scripts/deploy/deploy.mjs — Deploy idempotente por digest com migração separada e rollback automático (Fase H4).
//
// Fluxo:
//   1. Valida `instance.json` e `release-lock.json` (tag `release-AAAAMMDD-HHMM` vinda do manifesto assinado).
//   2. Salva snapshot do estado anterior (para rollback automático).
//   3. Confere presença do `.env` fora do Git (sem ler/exibir segredos).
//   4. Faz `docker compose pull` dos digests imutáveis (zero build na VPS).
//   5. Executa migração em etapa SEPARADA (nunca no boot do container). Instância que já teve banco
//      (`banco_migrado_em` no instance.json, gravado aqui) passa `--exigir-banco`: banco ausente falha.
//   6. Atualiza `instance.json` atomicamente e sobe containers.
//   7. Monitora `/health/ready` por `--wait-seconds` (padrão 300s = 5 min), validando HTTP 200 + `release`.
//   8. Em falha, executa rollback automático para o digest anterior. Volta só o app: o banco fica como a
//      migração deixou, e a mensagem diz o backup feito antes dela. Restaurar não é automático (apaga dado).
//      Saída: 1 = falhou e o app anterior está de pé; 3 = o `up` do anterior também falhou; 2 = uso/entrada inválida.
//
// Uso:
//   node scripts/deploy/deploy.mjs --instance <instance.json> --release-lock <release-lock.json>
//                                  [--env-file <path>] [--wait-seconds 300] [--poll-interval 10]
//                                  [--dry-run] [--simulate-health-url <url>]

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateInstance, validateReleaseLock } from '../../deploy/schemas/instance.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BASE_COMPOSE = join(ROOT, 'deploy', 'base', 'docker-compose.base.yml');

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(`--${name}`);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : (args[i + 1] ?? fallback);
};

const instanceArg = flag('instance', null);
const lockArg = flag('release-lock', null);
if (!instanceArg || !lockArg) {
  console.error(
    'uso: node scripts/deploy/deploy.mjs --instance <instance.json> --release-lock <release-lock.json> ' +
    '[--env-file <path>] [--wait-seconds 300] [--poll-interval 10] [--dry-run] [--simulate-health-url <url>]',
  );
  process.exit(2);
}

const instancePath = resolve(instanceArg);
const lockPath = resolve(lockArg);
const envFile = flag('env-file', null) ? resolve(flag('env-file', null)) : null;
const waitSeconds = Number(flag('wait-seconds', '300'));
const pollInterval = Number(flag('poll-interval', '10'));
const dryRun = hasFlag('dry-run');
const simulateHealthUrl = flag('simulate-health-url', null);

function atomicWriteJson(path, obj) {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n', 'utf8');
  renameSync(tmp, path);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function composeEnv(inst) {
  return {
    ...process.env,
    IMAGE_SERVER_REF: inst.images.server_ref,
    IMAGE_WEB_REF: inst.images.web_ref,
    APP_RELEASE: inst.release,
    HOST_SERVER_PORT: String(inst.ports.server),
    HOST_WEB_PORT: String(inst.ports.web),
    MEM_LIMIT_SERVER: inst.limits?.server_mem ?? '1g',
    MEM_LIMIT_WEB: inst.limits?.web_mem ?? '1g',
  };
}

// `onStdout` captura a saída (e a repassa ao terminal depois); sem ele, tudo vai direto ao terminal.
function runCompose(inst, composeArgs, onStdout = null) {
  const cmd = [
    'compose',
    '-p', `luminaris-${inst.slug}`,
    '-f', BASE_COMPOSE,
    ...(envFile ? ['--env-file', envFile] : []),
    ...composeArgs,
  ];
  const capture = onStdout ? { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 } : { stdio: 'inherit' };
  const r = spawnSync('docker', cmd, { env: composeEnv(inst), ...capture });
  if (onStdout) {
    process.stdout.write(r.stdout ?? '');
    onStdout(r.stdout ?? '');
  }
  return r.status ?? 1;
}

/** O que dizer do banco quando o app volta atrás: a imagem reverte, o schema migrado não. */
function rollbackNote(migration, slug) {
  if (!migration.applied) return 'nenhuma migração foi aplicada neste deploy';
  const restore = migration.backup
    ? `backup feito antes da migração: ${migration.backup} (dentro do volume luminaris-${slug}_sqlite_data). ` +
      'Para voltar o banco: com o app parado, copie esse arquivo (e os sidecars .bak-wal/.bak-shm, se existirem) ' +
      'sobre /data/dev.db'
    : 'não há backup deste deploy na saída da migração (banco novo ou saída não reconhecida); confira /data/backups/migrate-deploy';
  return (
    `ATENÇÃO: o banco FICOU no schema novo, à frente da versão anterior do app. ${restore}. ` +
    'Não existe `prisma migrate down`; restaurar apaga o que foi gravado depois do backup, então a decisão é do dono.'
  );
}

async function watchHealth(healthUrl, expectedRelease, totalSec, intervalSec) {
  const deadline = Date.now() + totalSec * 1000;
  let checks = 0;
  while (true) {
    checks += 1;
    try {
      const r = await fetch(healthUrl, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) {
        return { ok: false, reason: `HTTP ${r.status} em ${healthUrl} (checagem #${checks})` };
      }
      const body = await r.json();
      if (body.status !== 'ok') {
        return { ok: false, reason: `status=${body.status} (esperado ok)` };
      }
      if (body.release && body.release !== expectedRelease) {
        return { ok: false, reason: `release divergente: recebido=${body.release}, esperado=${expectedRelease}` };
      }
    } catch (err) {
      return { ok: false, reason: `erro de rede em ${healthUrl}: ${err?.message ?? err}` };
    }
    if (Date.now() >= deadline) {
      return { ok: true, checks };
    }
    const remaining = Math.max(0, deadline - Date.now());
    await sleep(Math.min(intervalSec * 1000, remaining));
  }
}

const inst = JSON.parse(readFileSync(instancePath, 'utf8'));
const lock = JSON.parse(readFileSync(lockPath, 'utf8'));

const instErrs = validateInstance(inst);
if (instErrs.length) {
  console.error(`ERRO instance.json inválido: ${instErrs.join('; ')}`);
  process.exit(2);
}
const lockErrs = validateReleaseLock(lock);
if (lockErrs.length) {
  console.error(`ERRO release-lock.json inválido: ${lockErrs.join('; ')}`);
  process.exit(2);
}

const previous = structuredClone(inst);
const target = structuredClone(inst);
target.release = lock.release;
target.images = {
  server_ref: lock.images.server.ref,
  web_ref: lock.images.web.ref,
};

const healthUrl = simulateHealthUrl || `http://127.0.0.1:${target.ports.server}/health/ready`;

// Preenchido pela saída do migrate-deploy; em simulação nenhuma migração roda.
const migration = { applied: false, backup: null };

/** Volta o app para a versão anterior. Se o `up` dela falhar, o app NÃO voltou: sai 3 (rollback concluído sai 1). */
function revert() {
  atomicWriteJson(instancePath, previous);
  const status = simulateHealthUrl ? 0 : runCompose(previous, ['up', '-d', '--remove-orphans']);
  if (status === 0) {
    console.error(`ROLLBACK concluído: app revertido para ${previous.release}; ${rollbackNote(migration, previous.slug)}.`);
    process.exit(1);
  }
  console.error(
    `ROLLBACK FALHOU: o app NÃO voltou para ${previous.release} (docker compose up saiu ${status}); a instância pode estar fora do ar. ` +
    `O instance.json já aponta para a versão anterior; ${rollbackNote(migration, previous.slug)}.`,
  );
  process.exit(3);
}

console.log(
  `DEPLOY slug=${target.slug} ${previous.release} -> ${target.release} ` +
  `mode=${dryRun ? 'dry-run' : (simulateHealthUrl ? 'staging-sim' : 'vps')} wait=${waitSeconds}s`,
);

if (dryRun) {
  console.log(`DRY_RUN ok: server=${target.images.server_ref} web=${target.images.web_ref} health=${healthUrl}`);
  process.exit(0);
}

if (!simulateHealthUrl) {
  if (!envFile || !existsSync(envFile)) {
    console.error('ERRO --env-file obrigatório e existente fora do Git para deploy real.');
    process.exit(1);
  }
  if (runCompose(target, ['pull']) !== 0) {
    console.error('ERRO falha no docker compose pull; nenhuma alteração aplicada.');
    process.exit(1);
  }
  // Etapa SEPARADA de migração (ADR-M2 §2 decisão 4): executa antes do swap de container, DENTRO da imagem do
  // server, pelo scripts/migrate-deploy.mjs — ele faz backup do banco ANTES de `prisma migrate deploy`
  // (sem backup não há migração). Não chamar `prisma migrate deploy` direto aqui: contorna o backup.
  // O `release` do instance.json é obrigatório já no primeiro deploy, então não prova histórico; a marca prova.
  const exigirBanco = inst.banco_migrado_em ? ['--exigir-banco'] : [];
  let migrateOut = '';
  const migrateStatus = runCompose(
    target,
    ['run', '--rm', '-T', '--no-deps', 'server', 'node', '/app/scripts/migrate-deploy.mjs', '--backup-dir', '/data/backups/migrate-deploy', ...exigirBanco],
    (out) => { migrateOut = out; },
  );
  migration.applied = !/^MIGRACAO_APLICADA=nao\s*$/m.test(migrateOut);
  migration.backup = /^backup ok: (.+?)\s*$/m.exec(migrateOut)?.[1] ?? null;
  if (migrateStatus !== 0) {
    console.error(`ERRO migração separada falhou; swap abortado, o app anterior não foi trocado; ${rollbackNote(migration, previous.slug)}.`);
    process.exit(1);
  }
  // Gravada nos dois: o rollback reescreve `previous` e o banco continua existindo.
  previous.banco_migrado_em ??= target.release;
  target.banco_migrado_em ??= target.release;
  atomicWriteJson(instancePath, previous);
}

atomicWriteJson(instancePath, target);

if (!simulateHealthUrl) {
  if (runCompose(target, ['up', '-d', '--remove-orphans']) !== 0) {
    console.error('ERRO docker compose up falhou; iniciando rollback automático...');
    revert();
  }
}

const watch = await watchHealth(healthUrl, target.release, waitSeconds, pollInterval);
if (!watch.ok) {
  console.error(`ROLLBACK disparado: ${watch.reason}`);
  revert();
}

console.log(`OK deploy ${target.release} estável (${watch.checks} checagens em ${healthUrl}).`);
process.exit(0);
