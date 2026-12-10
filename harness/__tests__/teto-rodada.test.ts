import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { mundo, NO } from './apoio.ts';

/**
 * L-20261203-212230-56ff, pela CLI: a reprova da rodada = teto para a tarefa no disjuntor, e o dono recebe o item no lote
 * "repensar a abordagem" (D-2026-11-06-REVISAO-CONVERGENCIA item 4).
 */
const filaDoDia = (m: ReturnType<typeof mundo>) => readFileSync(join(m.amb.turno, 'dono-2026-12-03.md'), 'utf8');

test('3ª reprova pela CLI: disjuntor, item do dono em "repensar a abordagem", e repetir não grava', async () => {
  const m = mundo();
  m.semear({ estado: 'RED_TEAM', attempt: 1, rodada_revisao: 2, pr: 7 });
  const r = await m.rodar('transicao', NO, 'revisao_reprova');
  assert.equal(r.codigo, 0, r.erro);
  const t = m.estado();
  assert.deepEqual([t?.estado, t?.rodada_revisao, t?.pr], ['CIRCUIT_BREAKER_TRIPPED', 3, 7]);
  assert.match(filaDoDia(m), /Travou: revisao_reprova em RED_TEAM: repensar a abordagem; tentativa 1, rodada 3/);
  const linhas = m.trilha().length;
  assert.equal((await m.rodar('transicao', NO, 'revisao_reprova')).codigo, 0);
  assert.equal(m.trilha().length, linhas);
});

test('3ª reprova de lacuna leva a lacuna a com-dono em "repensar a abordagem"', async () => {
  const m = mundo();
  const id = 'L-20261203-000000-aaaa';
  m.semear({ task_id: id, tipo: 'lacuna', estado: 'RED_TEAM', attempt: 1, rodada_revisao: 2, pr: 7 });
  const r = await m.rodar('transicao', id, 'revisao_reprova');
  assert.equal(r.codigo, 0, r.erro);
  const marcou = m.caixa.chamadas.find((a) => a[0] === 'set');
  assert.deepEqual(marcou?.slice(0, 4), ['set', id, '--estado', 'com-dono']);
  assert.match(marcou?.join(' ') ?? '', /repensar a abordagem/);
});

test('1ª reprova pela CLI volta a BUILDING sem item para o dono', async () => {
  const m = mundo();
  m.semear({ estado: 'RED_TEAM', attempt: 1, rodada_revisao: 0, pr: 7 });
  const r = await m.rodar('transicao', NO, 'revisao_reprova');
  assert.equal(r.codigo, 0, r.erro);
  assert.deepEqual([m.estado()?.estado, m.estado()?.rodada_revisao], ['BUILDING', 1]);
  assert.throws(() => filaDoDia(m), { code: 'ENOENT' });
});
