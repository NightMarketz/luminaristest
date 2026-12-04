import { readFileSync } from 'node:fs';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { Limites } from '../schemas/limites.ts';
import type { Ambiente } from './ambiente.ts';
import { noDaLacuna } from './caixa.ts';

/** O que a transição e o envelope leem sobre uma tarefa. */

export const lerLimites = (): Limites =>
  Limites.parse(JSON.parse(readFileSync(new URL('../limits.json', import.meta.url), 'utf8')));

/** O nó do plano de uma tarefa. Para lacuna, o campo `no` da caixa. */
export const noDaTarefa = (amb: Ambiente, tarefa: EstadoTarefa): string | undefined =>
  (tarefa.tipo === 'no' ? tarefa.task_id : noDaLacuna(amb, tarefa.task_id));
