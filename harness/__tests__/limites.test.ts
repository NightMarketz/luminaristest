// BRIEF HARNESS C-8: harness/limits.json passa no esquema e carrega os valores de hoje (§4.6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Limites } from '../schemas/limites.ts';

test('limits.json: válido e com os valores do §4.6', () => {
  const limites = Limites.parse(JSON.parse(readFileSync(new URL('../limits.json', import.meta.url), 'utf8')));
  assert.deepEqual(limites, {
    versao: 1, posse_h: 12, despachos_max: 3, sessoes_dia: 8, rodadas_revisao: 3, vagas_pesadas: 2, builders_paralelos: 3,
    orcamento: { percentil: 90, fator: 1.5, janela_dias: 30 },
  });
});
