/** BE-INCR-TEAMMATES PR-4, item 21: worker + fila em memória + runner de verdade, com provedor e repositórios simulados. */
import { TeammateTurnWorker } from '../TeammateTurnWorker';
import { InMemoryTurnQueue } from '../../features/teammates/adapters/InMemoryTurnQueue';
import { TeammateRunner } from '../../features/teammates/services/TeammateRunner';
import { TeammateTurnExecutor } from '../../features/teammates/services/TeammateTurnExecutor';
import { LlmProviderError } from '../../lib/llm/LlmProvider';

const NOW = new Date('2026-12-23T12:00:00.000Z');

function setup(complete: jest.Mock, ids: string[] = ['t1']) {
  const rows = new Map(ids.map((id) => [id, {
    id, userId: 'u1', teammateId: 'tm1', trigger: 'MANUAL' as const, routineId: 'r1', channelMessageId: null,
    input: null, hop: 0, status: 'PENDING' as string, attempts: 0, error: null as string | null,
  }]));
  const turns = {
    findById: jest.fn(async (id: string) => (rows.has(id) ? { ...rows.get(id)! } : null)),
    claim: async (id: string) => {
      const row = rows.get(id)!;
      if (row.status !== 'PENDING') return false;
      row.status = 'RUNNING';
      row.attempts++;
      return true;
    },
    release: async (id: string) => void (rows.get(id)!.status = 'PENDING'),
    finish: async (id: string, data: { status: string; error: string | null }) => void Object.assign(rows.get(id)!, data),
    failOpen: jest.fn(async (id: string, data: { error: string }) => {
      const row = rows.get(id);
      if (!row || !['PENDING', 'RUNNING'].includes(row.status)) return false;
      Object.assign(row, { status: 'FAILED', ...data });
      return true;
    }),
    runTransaction: async <T>(fn: (tx: never) => Promise<T>) => fn(undefined as never),
  };
  const teammate = { id: 'tm1', name: 'T', role: 'r', playbook: 'p', provider: 'anthropic', model: 'm', allowedTools: [], toolOverrides: null };
  const runner = new TeammateRunner(
    turns as never,
    { findActor: async () => ({ id: 'u1', userId: 'u1' }), findRoutinePrompt: async () => 'faça' } as never,
    { findLiveById: async () => teammate as never },
    { getGraphPrompt: async () => '' },
    { getTools: async () => [], handleToolCall: jest.fn() },
    {} as never,
    { create: jest.fn() },
    { complete },
    { memoryLimit: 50, proposalTtlMs: 1, maxTokens: 10 },
    () => NOW,
  );
  const queue = new InMemoryTurnQueue();
  const alert = jest.fn();
  new TeammateTurnWorker({ queue, executor: new TeammateTurnExecutor(turns as never, runner, { admit: async () => true }, () => NOW), log: { event: jest.fn() }, alert }).start();
  return { queue, rows, alert, turns };
}

const answer = { message: { role: 'assistant', content: 'ok' }, usage: { promptTokens: 1, completionTokens: 1 }, provider: 'anthropic', model: 'm' };
const timeout = () => new LlmProviderError('TIMEOUT', 'segredo da dependência', 'anthropic');

describe('TeammateTurnWorker', () => {
  it('turno concluído: um segundo job do mesmo turno não roda de novo (aceite 1)', async () => {
    const complete = jest.fn().mockResolvedValue(answer);
    const first = setup(complete);
    await first.queue.enqueue('t1');
    await first.queue.drain();
    // 2º job (fila sem memória do primeiro): o status do AgentTurn segura.
    await expect(new TeammateTurnExecutor(first.turns as never, { runTurn: complete }, { admit: async () => true }).execute('t1', { finalAttempt: true })).resolves.toBe('SKIPPED');
    expect(complete).toHaveBeenCalledTimes(1);
    expect(first.rows.get('t1')!.status).toBe('DONE');
  });

  it('timeout do provedor: 3 tentativas, FAILED, um alerta sem a mensagem original, e o worker pega o próximo (aceite 8)', async () => {
    const complete = jest.fn()
      .mockRejectedValueOnce(timeout()) // t1, 1ª
      .mockResolvedValueOnce(answer) // t2: o worker pega o próximo enquanto t1 espera
      .mockRejectedValue(timeout()); // t1, 2ª e 3ª
    const { queue, rows, alert } = setup(complete, ['t1', 't2']);
    await queue.enqueue('t1');
    await queue.enqueue('t2');
    await queue.drain();
    expect(complete).toHaveBeenCalledTimes(4);
    expect(rows.get('t1')).toMatchObject({ status: 'FAILED', attempts: 3, error: expect.stringContaining('TIMEOUT') });
    expect(rows.get('t2')!.status).toBe('DONE');
    expect(alert).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(alert.mock.calls)).not.toContain('segredo');
  });

  it('erro transitório que passa na 2ª tentativa: DONE, sem alerta', async () => {
    const { queue, rows, alert } = setup(jest.fn().mockRejectedValueOnce(timeout()).mockResolvedValue(answer));
    await queue.enqueue('t1');
    await queue.drain();
    expect(rows.get('t1')).toMatchObject({ status: 'DONE', attempts: 2 });
    expect(alert).not.toHaveBeenCalled();
  });

  it('erro de credencial não repete', async () => {
    const complete = jest.fn().mockRejectedValue(new LlmProviderError('AUTH', 'x', 'anthropic'));
    const { queue, rows, alert } = setup(complete);
    await queue.enqueue('t1');
    await queue.drain();
    expect(complete).toHaveBeenCalledTimes(1);
    expect(rows.get('t1')!.status).toBe('FAILED');
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('turno que ficou RUNNING (processo caiu) vira FAILED sem rodar de novo', async () => {
    const complete = jest.fn();
    const { queue, rows, alert } = setup(complete);
    rows.get('t1')!.status = 'RUNNING';
    await queue.enqueue('t1');
    await queue.drain();
    expect(complete).not.toHaveBeenCalled();
    expect(rows.get('t1')).toMatchObject({ status: 'FAILED', error: 'TURNO_INTERROMPIDO' });
    expect(alert).toHaveBeenCalledTimes(1);
  });
});
