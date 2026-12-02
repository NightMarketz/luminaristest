// Teste-guarda da lacuna L-20261202-002836-23cb: os seeds de `server/scripts/` gravam direto pelo Prisma e só podem
// rodar em ambiente de desenvolvimento, contra o banco do próprio repositório.
//
// Regra cobrada (dono, chat, 01/12/2026: "Fail-closed no #1469"):
//   1. `NODE_ENV` precisa estar definido no processo ou em `server/.env`, e toda fonte que o define precisa dizer
//      `development` ou `test`. O cliente Prisma só carrega o `server/.env` depois do `require`, então a trava lê o
//      arquivo por conta própria.
//   2. O banco-alvo (`DATABASE_URL` do processo; sem ele, o de `server/.env`) precisa ser um arquivo dentro de
//      `server/`. Fora dele, o seed só roda com `--confirma-banco=<alvo>`, com o alvo escrito por extenso.
//
// Cada caso monta uma cópia dos seeds numa árvore temporária (`<tmp>/server/scripts/` e o `server/.env` do caso),
// sem `generated/` nem `node_modules`: o seed que passa da trava morre no `require('../generated/prisma')`, e nenhum
// caso chega perto de um banco. Roda no job "Scripts – node --test" do CI, que não instala dependência.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGEM = join(RAIZ, 'server', 'scripts');
const SEEDS = ['seed-test-data.js', 'seed-crm-demo.js'];
const RECUSA = /recusado: /;
const CODIGO_DE_RECUSA = 2;
const PASSOU_DA_TRAVA = /Cannot find module '\.\.\/generated\/prisma'/;

const tmp = mkdtempSync(join(tmpdir(), 'seeds-trava-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

const barra = (p) => p.replace(/\\/g, '/');
const FORA = barra(join(tmp, 'fora-do-repositorio', 'producao.db'));
const OUTRO = barra(join(tmp, 'fora-do-repositorio', 'outro.db'));
const DENTRO = 'DATABASE_URL=file:./prisma/dev.db';

let n = 0;
/** Monta `<tmp>/caso-N/server` com os seeds, a `lib/` (se existir) e o `.env` do caso, e roda o seed lá. */
function roda(seed, { dotenv, env = {}, args = [] }) {
  const server = join(tmp, `caso-${++n}`, 'server');
  mkdirSync(join(server, 'scripts'), { recursive: true });
  mkdirSync(join(server, 'prisma'), { recursive: true });
  for (const s of SEEDS) cpSync(join(ORIGEM, s), join(server, 'scripts', s));
  if (existsSync(join(ORIGEM, 'lib'))) cpSync(join(ORIGEM, 'lib'), join(server, 'scripts', 'lib'), { recursive: true });
  if (dotenv !== undefined) writeFileSync(join(server, '.env'), dotenv);
  const ambiente = { ...process.env, ...env };
  for (const k of ['NODE_ENV', 'DATABASE_URL']) if (!(k in env)) delete ambiente[k];
  const r = spawnSync(process.execPath, [join(server, 'scripts', seed), ...args], { cwd: tmp, env: ambiente, encoding: 'utf8', timeout: 60_000 });
  r.visto = `saiu com ${r.status}; stderr: ${JSON.stringify((r.stderr || '').slice(0, 300))}; stdout: ${JSON.stringify((r.stdout || '').slice(0, 200))}`;
  return r;
}

const RECUSAM = [
  ['NODE_ENV=production no processo', { dotenv: `NODE_ENV=development\n${DENTRO}\n`, env: { NODE_ENV: 'production' } }, /NODE_ENV=production/],
  ['NODE_ENV=production só no server/.env', { dotenv: `NODE_ENV=production\n${DENTRO}\n` }, /NODE_ENV=production/],
  ['NODE_ENV = "production" no server/.env, com espaço e aspas', { dotenv: `NODE_ENV = "production"\n${DENTRO}\n` }, /NODE_ENV=production/],
  ['development no processo e production no server/.env', { dotenv: `NODE_ENV=production\n${DENTRO}\n`, env: { NODE_ENV: 'development' } }, /NODE_ENV=production/],
  ['NODE_ENV que não é development nem test (staging)', { dotenv: `${DENTRO}\n`, env: { NODE_ENV: 'staging' } }, /NODE_ENV=staging/],
  ['NODE_ENV sem definição em lugar nenhum', { dotenv: `${DENTRO}\n` }, /NODE_ENV/],
  ['server/.env ausente e processo sem NODE_ENV', {}, /NODE_ENV/],
  ['banco-alvo fora do repositório, vindo do processo', { dotenv: `NODE_ENV=development\n${DENTRO}\n`, env: { DATABASE_URL: `file:${FORA}` } }, /producao\.db/],
  ['banco-alvo fora do repositório, vindo do server/.env', { dotenv: `NODE_ENV=development\nDATABASE_URL="file:${FORA}"\n` }, /producao\.db/],
  ['banco-alvo que não é arquivo (URL de servidor)', { dotenv: 'NODE_ENV=development\n', env: { DATABASE_URL: 'postgresql://app@db.interno:5432/producao' } }, /db\.interno/],
  ['DATABASE_URL sem definição em lugar nenhum', { dotenv: 'NODE_ENV=development\n' }, /DATABASE_URL/],
  ['--confirma-banco apontando outro arquivo', { dotenv: 'NODE_ENV=development\n', env: { DATABASE_URL: `file:${FORA}` }, args: [`--confirma-banco=${OUTRO}`] }, /producao\.db/],
];

const PASSAM = [
  ['development e banco do repositório, os dois só no server/.env', { dotenv: `NODE_ENV=development\n${DENTRO}\n` }],
  ['test no processo, development no server/.env', { dotenv: `NODE_ENV=development\n${DENTRO}\n`, env: { NODE_ENV: 'test' } }],
  ['banco fora do repositório com --confirma-banco=<o mesmo alvo>', { dotenv: 'NODE_ENV=development\n', env: { DATABASE_URL: `file:${FORA}` }, args: [`--confirma-banco=${FORA}`] }],
];

for (const seed of SEEDS) {
  for (const [nome, caso, motivo] of RECUSAM) {
    test(`${seed} recusa: ${nome}`, () => {
      const r = roda(seed, caso);
      assert.match(r.stderr || '', RECUSA, `${seed} não recusou — ${r.visto}`);
      assert.match(r.stderr || '', motivo, `${seed} recusou sem dizer o motivo — ${r.visto}`);
      assert.equal(r.status, CODIGO_DE_RECUSA, `${seed} recusou sem o código de recusa — ${r.visto}`);
      assert.equal(r.stdout, '', `${seed} escreveu no stdout antes de recusar (começou a rodar) — ${r.visto}`);
      assert.doesNotMatch(r.stderr || '', PASSOU_DA_TRAVA, `${seed} chegou ao require do Prisma — ${r.visto}`);
    });
  }

  for (const [nome, caso] of PASSAM) {
    test(`${seed} passa da trava: ${nome}`, () => {
      const r = roda(seed, caso);
      assert.doesNotMatch(r.stderr || '', RECUSA, `${seed} recusou — ${r.visto}`);
      assert.match(r.stderr || '', PASSOU_DA_TRAVA, `${seed} não chegou ao require do Prisma — ${r.visto}`);
    });
  }
}
