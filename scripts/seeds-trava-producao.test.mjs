// Teste-guarda da lacuna L-20261202-002836-23cb: os seeds de `server/scripts/` gravam direto pelo Prisma e não tinham
// trava de produção (regra JOB-006: guard `process.env.NODE_ENV === 'production'` no topo do seed).
//
// Cada seed é rodado como processo, do jeito que o dev roda (`node scripts/seed-….js`), com o banco apontado para um
// arquivo temporário que não existe e o diretório de trabalho fora do repositório: nenhum caso toca banco de verdade.
// Roda no job "Scripts – node --test" do CI, que não instala dependência: a recusa precisa vir antes do `require` do
// Prisma, e é isso que o caso de produção cobra.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SEEDS = ['seed-test-data.js', 'seed-crm-demo.js'];
const RECUSA = /recusado: NODE_ENV=production/;
const CODIGO_DE_RECUSA = 2;

const tmp = mkdtempSync(join(tmpdir(), 'seeds-trava-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

function roda(seed, nodeEnv) {
  const env = { ...process.env, DATABASE_URL: `file:${join(tmp, 'nao-existe.db').replace(/\\/g, '/')}` };
  delete env.NODE_ENV;
  if (nodeEnv) env.NODE_ENV = nodeEnv;
  return spawnSync(process.execPath, [join(RAIZ, 'server', 'scripts', seed)], { cwd: tmp, env, encoding: 'utf8', timeout: 120_000 });
}

for (const seed of SEEDS) {
  test(`${seed} recusa rodar com NODE_ENV=production, antes de abrir o banco`, () => {
    const r = roda(seed, 'production');
    const visto = `saiu com ${r.status}; stderr: ${JSON.stringify((r.stderr || '').slice(0, 300))}; stdout: ${JSON.stringify((r.stdout || '').slice(0, 200))}`;
    assert.match(r.stderr || '', RECUSA, `${seed} não recusou produção — ${visto}`);
    assert.equal(r.status, CODIGO_DE_RECUSA, `${seed} recusou sem o código de recusa — ${visto}`);
    assert.equal(r.stdout, '', `${seed} escreveu no stdout antes de recusar (começou a rodar) — ${visto}`);
  });

  test(`${seed} não recusa fora de produção (NODE_ENV=development)`, () => {
    const r = roda(seed, 'development');
    assert.doesNotMatch(r.stderr || '', RECUSA, `${seed} recusou em development`);
    assert.notEqual(r.status, CODIGO_DE_RECUSA, `${seed} saiu com o código de recusa em development`);
  });
}
