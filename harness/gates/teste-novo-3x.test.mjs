// A execução real das 3 rodadas é o job do CI; aqui fica o que decide o que roda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { agrupar } from './teste-novo-3x.mjs';

const GATE = fileURLToPath(new URL('./teste-novo-3x.mjs', import.meta.url));

test('cada arquivo de teste cai no runner que o executa', () => {
  const g = agrupar([
    'server/src/lib/__tests__/a.test.ts',
    'server/src/lib/__tests__/a.integration.test.ts',
    'my-app/features/x/__tests__/y.test.tsx',
    'harness/gates/z.test.mjs',
    'scripts/w.test.mjs',
    'my-app/e2e/fluxo.spec.ts',
    'server/test/solto.test.ts',
    'server/src/lib/__tests__/a.acceptance.test.ts',
    'server/src/lib/__tests__/a.e2e.integration.test.ts',
    'server/src/lib/a.ts',
  ]);
  assert.deepEqual(g.unit, ['server/src/lib/__tests__/a.test.ts']);
  assert.deepEqual(g.integration, ['server/src/lib/__tests__/a.integration.test.ts']);
  assert.deepEqual(g.acceptance, ['server/src/lib/__tests__/a.acceptance.test.ts', 'server/src/lib/__tests__/a.e2e.integration.test.ts']);
  assert.deepEqual(g.front, ['my-app/features/x/__tests__/y.test.tsx']);
  assert.deepEqual(g.node, ['harness/gates/z.test.mjs', 'scripts/w.test.mjs']);
  assert.deepEqual(g.fora, ['my-app/e2e/fluxo.spec.ts', 'server/test/solto.test.ts']);
});

test('--listar responde no formato do GITHUB_OUTPUT e arquivo inexistente reprova', () => {
  const rodar = (...args) => spawnSync(process.execPath, [GATE, ...args], { encoding: 'utf8' });
  const lista = rodar('--listar', '--arquivos', 'harness/gates/teste-novo-3x.test.mjs');
  assert.equal(rodar('--arquivos', 'harness/gates/nao-existe.test.mjs').status, 1);
  assert.equal(lista.status, 0);
  assert.match(lista.stdout, /^tem=true\nserver=false$/m);
});
