// node --import tsx --test "gates/*.test.mjs"  (de dentro de harness/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { globToRegex } from '../../scripts/paralelo.mjs';
import { ehDeDominio, gerar, serializar } from '../criticos.ts';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const versionado = () => readFileSync(new URL('../criticos.json', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const critico = (caminho) => gerar().some((e) => globToRegex(e.glob).test(caminho));

test('o criticos.json versionado é o gerado', () => {
  assert.equal(versionado(), serializar(gerar()));
});

test('cada família do E5 tem pelo menos um arquivo crítico', () => {
  for (const caminho of [
    'server/src/features/accounting/services/PostingService.ts',
    'server/src/features/accountingBinding/interpreter/money.ts',
    'server/src/features/legalParameters/policies/LegalParameterPolicy.ts',
    'server/src/lib/sped.ts',
    'server/src/lib/ecf.ts',
    'server/src/lib/nfe.ts',
    'server/src/lib/reinf.ts',
    'server/src/lib/ibsCbsApuracao.ts',
    'server/src/middleware/auth.ts',
    'server/src/middleware/dfeSignerDeviceAuth.ts',
    'server/src/features/users/policies/UserPolicy.ts',
    'server/src/features/accounting/scope/AccountingScope.ts',
    'server/src/features/dp/models/ferias.ts',
    'server/src/lib/decimalMoney.ts',
  ]) assert.ok(critico(caminho), caminho);
});

test('regra, gate, schema e teste de caminho vermelho não viram módulo crítico', () => {
  for (const glob of ['.github/**', 'harness/**', 'server/prisma/**', 'server/jest.config.js', 'my-app/vitest.config.ts', 'my-app/tsconfig.json', 'my-app/tsconfig.vitest.json', 'server/src/__tests__/**/jcp*', 'CLAUDE.md']) {
    assert.equal(ehDeDominio(glob), false, glob);
  }
  assert.equal(critico('server/src/lib/logger.ts'), false);
});

test('régua sem o domínio contábil reprova em vez de esvaziar a lista', () => {
  assert.throws(() => gerar([{ glob: '.github/**', motivo: 'CI' }]), /domínio contábil/);
});

test('todo glob extra casa com algum arquivo rastreado', () => {
  const rastreados = execFileSync('git', ['-C', RAIZ, 'ls-files', 'server/src', 'my-app'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n');
  const mortos = gerar().filter((e) => e.origem === 'extra' && !rastreados.some((f) => globToRegex(e.glob).test(f)));
  assert.deepEqual(mortos.map((e) => e.glob), []);
});
