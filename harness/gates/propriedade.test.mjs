import test from 'node:test';
import assert from 'node:assert/strict';
import { semPropriedade } from './propriedade.mjs';

const CRITICOS = [
  { glob: 'server/src/features/accounting/**', motivo: 'contábil/fiscal' },
  { glob: 'server/src/lib/decimalMoney*', motivo: 'conversão de dinheiro em centavos' },
];
const REGRA = 'server/src/features/accounting/models/rateio.ts';
const DINHEIRO = 'server/src/lib/decimalMoney.ts';
const TESTE = 'server/src/features/accounting/models/__tests__/rateio.test.ts';
const funcao = 'export function ratear(total: number) {\n  return total;\n}\n';
const propriedade = "import fc from 'fast-check';\nimport { ratear } from '../rateio';\nit('soma', () => fc.assert(fc.property(fc.integer(), (n) => ratear(n) === n)));\n";

test('só módulo de invariante crítico que exporta função entra', () => {
  const arquivos = new Map([
    [REGRA, funcao],
    [DINHEIRO, 'export const paraCentavos = (v: string) => Number(v);\n'],
    ['server/src/features/accounting/models/tipos.ts', 'export interface Linha { a: number }\nexport const TETO = 3;\n'],
    ['server/src/features/accounting/services/RazaoService.ts', funcao],
    ['server/src/features/agenda/models/slot.ts', funcao],
  ]);
  assert.deepEqual(semPropriedade(arquivos, CRITICOS), [REGRA, DINHEIRO]);
});

test('só teste com fast-check, property() e import do módulo tira da lista', () => {
  const com = (texto) => semPropriedade(new Map([[REGRA, funcao], [TESTE, texto]]), CRITICOS);
  assert.deepEqual(com(propriedade), []);
  assert.deepEqual(com(propriedade.replace("import fc from 'fast-check';", '')), [REGRA]);
  assert.deepEqual(com(propriedade.replace("from '../rateio'", "from '../outro'")), [REGRA]);
  assert.deepEqual(com(propriedade.replace('import { ratear }', 'import type { ratear }')), [REGRA]);
  assert.deepEqual(com("import fc from 'fast-check';\nimport { ratear } from '../rateio';\nit('x', () => ratear(1));\n"), [REGRA]);
  assert.deepEqual(com(propriedade.replace(/^it\(/m, '// it(')), [REGRA]);
});
