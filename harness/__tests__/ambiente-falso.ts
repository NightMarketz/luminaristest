/** Um `Ambiente` de mentira em pasta temporária: nada toca a caixa, a fila do dono ou o estado reais. */
import { join } from 'node:path';
import type { Ambiente } from '../engine/ambiente.ts';
import type { Executor, Resultado } from '../engine/processo.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { pastaNova } from './pastas.ts';

export const SPEC = 'docs/demo-brief.md';
export const BASE = 'b'.repeat(40);
export const ok = (stdout = ''): Resultado => ({ status: 0, stdout, stderr: '' });

const naoUsado: Executor = (args) => { throw new Error(`programa não previsto no teste: ${args.join(' ')}`); };

export function ambienteFalso(muda: Partial<Ambiente> = {}): Ambiente {
  const pasta = pastaNova();
  return {
    repo: join(pasta, 'repo'), raiz: join(pasta, 'harness'), turno: join(pasta, 'turno'),
    agora: () => new Date('2026-12-03T15:00:00.000Z'),
    git: naoUsado, gh: naoUsado, classeRisco: naoUsado, caixa: naoUsado, saida: () => {}, erro: () => {}, origemTrocada: [],
    ...muda,
  };
}

export const tarefa = (muda: Partial<EstadoTarefa> = {}): EstadoTarefa => ({
  versao: 1, task_id: 'DEMO', tipo: 'no', estado: 'PLAN_APPROVED', spec_id: SPEC, autorizacao: 'executa', attempt: 0,
  rodada_revisao: 0, saidas: [], atualizado_em: '2026-12-03T15:00:00.000Z', ...muda,
});
