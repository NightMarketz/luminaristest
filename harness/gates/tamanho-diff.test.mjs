import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { julgar, medir } from './tamanho-diff.mjs';

const medicao = JSON.parse(readFileSync(new URL('./tamanho-diff.json', import.meta.url), 'utf8'));

test('contam linhas somadas e removidas de código de produção', () => {
  const numstat = [
    '10\t2\tserver/src/a.ts', '5\t0\tharness/gates/x.mjs', '900\t0\tserver/src/__tests__/a.test.ts', '800\t0\tdocs/x.md',
    '700\t700\tpackage-lock.json', '600\t0\tmy-app/types/api.gen.ts', '-\t-\timg.png', '500\t0\tpesquisas-legais/x/y.sql',
  ].join('\n');
  assert.deepEqual(medir(numstat), { arquivos: 2, linhas: 17 });
});

test('passa no limite, recusa acima dele em linhas ou em arquivos, e não mede branch de integração', () => {
  const limites = { linhas: 100, arquivos: 3 };
  assert.equal(julgar({ linhas: 100, arquivos: 3 }, limites).ok, true);
  assert.equal(julgar({ linhas: 101, arquivos: 1 }, limites).ok, false);
  assert.equal(julgar({ linhas: 1, arquivos: 4 }, limites).ok, false);
  assert.equal(julgar({ linhas: 999, arquivos: 99 }, limites, 'integration/x').ok, true);
});

test('os limites gravados são os da regra de escolha aplicada à amostra de 30 PRs', () => {
  assert.equal(medicao.amostra.length, 30);
  const p90 = (campo) => {
    const v = medicao.amostra.filter((a) => a.arquivos > 0).map((a) => a[campo]).sort((a, b) => a - b);
    return v[Math.ceil(0.9 * v.length) - 1];
  };
  assert.equal(medicao.limites.linhas, p90('linhas'));
  assert.equal(medicao.limites.arquivos, p90('arquivos'));
});

test('o limite de complexidade dos dois configs de lint é o medido', () => {
  for (const config of ['../../server/eslint.config.mjs', '../../my-app/eslint.config.mjs']) {
    const texto = readFileSync(new URL(config, import.meta.url), 'utf8');
    assert.equal(Number(/complexity: \[["']warn["'], (\d+)\]/.exec(texto)?.[1]), medicao.limites.complexidade, config);
  }
});
