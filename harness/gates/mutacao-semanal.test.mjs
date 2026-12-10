// node --import tsx --test "gates/*.test.mjs"  (de dentro de harness/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { prioridade } from '../../scripts/lacunas.mjs';
import { escores, lacunaDe, moduloDe, quedas } from './mutacao-semanal.mjs';

const relatorio = {
  files: {
    'src/features/accounting/services/A.ts': { mutants: [{ status: 'Killed' }, { status: 'Survived' }, { status: 'Timeout' }, { status: 'CompileError' }] },
    'src/features/accounting/B.ts': { mutants: [{ status: 'NoCoverage' }] },
    'src/lib/logger.ts': { mutants: [{ status: 'Survived' }] },
  },
};

test('escore por módulo crítico: morto e timeout contam, erro de compilação não, não crítico fica fora', () => {
  assert.deepEqual([...escores(relatorio, [{ glob: 'server/src/features/accounting/**' }])], [['features/accounting', 50]]);
  assert.equal(moduloDe('server/src/lib/cnab240.ts'), 'lib/cnab240');
});

test('só queda abaixo do baseline abre lacuna, e ela deriva P1', () => {
  const medidos = new Map([['a', 50], ['b', 80], ['c', 10]]);
  assert.deepEqual(quedas(medidos, { a: 60, b: 80 }), [{ modulo: 'a', escore: 50, antes: 60 }]);
  const args = lacunaDe({ modulo: 'a', escore: 50, antes: 60 });
  const campo = (n) => args[args.indexOf(`--${n}`) + 1];
  assert.equal(prioridade({ classe: campo('classe'), dominio: campo('dominio'), gravidade: campo('gravidade'), exposicao: campo('exposicao'), deteccao: campo('deteccao'), gatilhos: [campo('gatilho')] }), 'P1');
});
