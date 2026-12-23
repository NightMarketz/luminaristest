/** BE-INCR-TEAMMATES PR-4, item 19: um job por turno, nas duas implementações (BullMQ com o cliente simulado). */
const mockAdd = jest.fn();
const mockStatus = { value: 'ready' };
let mockProcessor: (job: unknown) => Promise<void>;
let mockOnFailed: (job: unknown, error: Error) => void;
let mockWorkerOptions: { concurrency?: number };

jest.mock('ioredis', () => ({
  Redis: jest.fn().mockImplementation(() => ({
    on: jest.fn(),
    disconnect: jest.fn(),
    get status() {
      return mockStatus.value;
    },
  })),
}));
jest.mock('bullmq', () => {
  class UnrecoverableError extends Error {}
  return {
    UnrecoverableError,
    Queue: jest.fn().mockImplementation(() => ({ add: mockAdd, on: jest.fn(), close: jest.fn() })),
    Worker: jest.fn().mockImplementation((_name, processor, options) => {
      mockProcessor = processor;
      mockWorkerOptions = options;
      return { on: (event: string, fn: typeof mockOnFailed) => { if (event === 'failed') mockOnFailed = fn; }, close: jest.fn() };
    }),
  };
});

import { UnrecoverableError } from 'bullmq';
import { BullMqTurnQueue } from '../BullMqTurnQueue';
import { InMemoryTurnQueue } from '../InMemoryTurnQueue';
import { UnrecoverableTurnError } from '../../ports/TurnQueue';

const handlerOf = (process: jest.Mock = jest.fn()) => ({ process, failed: jest.fn() });

describe('InMemoryTurnQueue', () => {
  it('o mesmo turnId duas vezes gera um job só, inclusive depois de concluído', async () => {
    const queue = new InMemoryTurnQueue();
    const handler = handlerOf();
    queue.consume(handler);
    await queue.enqueue('t1');
    await queue.enqueue('t1');
    await queue.drain();
    await queue.enqueue('t1');
    await queue.drain();
    expect(handler.process).toHaveBeenCalledTimes(1);
  });

  it('tenta 3 vezes, marca a última como final e chama failed uma vez', async () => {
    const queue = new InMemoryTurnQueue();
    const handler = handlerOf(jest.fn().mockRejectedValue(new Error('x')));
    queue.consume(handler);
    await queue.enqueue('t1');
    await queue.drain();
    expect(handler.process.mock.calls.map((c) => c[1].finalAttempt)).toEqual([false, false, true]);
    expect(handler.failed).toHaveBeenCalledTimes(1);
  });

  it('falha sem repetição vai direto ao failed', async () => {
    const queue = new InMemoryTurnQueue();
    const handler = handlerOf(jest.fn().mockRejectedValue(new UnrecoverableTurnError('x')));
    queue.consume(handler);
    await queue.enqueue('t1');
    await queue.drain();
    expect(handler.process).toHaveBeenCalledTimes(1);
    expect(handler.failed).toHaveBeenCalledTimes(1);
  });
});

describe('BullMqTurnQueue', () => {
  beforeEach(() => {
    mockAdd.mockClear();
    mockStatus.value = 'ready';
  });

  it('jobId = turnId, payload só { turnId }, 3 tentativas com backoff exponencial', async () => {
    await new BullMqTurnQueue('redis://x').enqueue('t1');
    expect(mockAdd).toHaveBeenCalledWith('turn', { turnId: 't1' }, expect.objectContaining({
      jobId: 't1',
      attempts: 3,
      backoff: { type: 'exponential', delay: 30_000 },
    }));
  });

  it('conexão não pronta: enqueue recusa com 503 TEAMMATES_FILA_INDISPONIVEL', async () => {
    mockStatus.value = 'reconnecting';
    await expect(new BullMqTurnQueue('redis://x').enqueue('t1')).rejects.toMatchObject({ statusCode: 503, errorCode: 'TEAMMATES_FILA_INDISPONIVEL' });
    expect(mockAdd).not.toHaveBeenCalled();
  });

  it('worker: concorrência 1, payload com chave a mais não roda e falha sem repetição vira UnrecoverableError', async () => {
    const handler = handlerOf(jest.fn().mockRejectedValue(new UnrecoverableTurnError('CODIGO')));
    new BullMqTurnQueue('redis://x').consume(handler);
    expect(mockWorkerOptions.concurrency).toBe(1);
    await expect(mockProcessor({ data: { turnId: 't1', userId: 'u' }, attemptsMade: 0, opts: { attempts: 3 } })).rejects.toBeInstanceOf(UnrecoverableError);
    expect(handler.process).not.toHaveBeenCalled();
    await expect(mockProcessor({ data: { turnId: 't1' }, attemptsMade: 2, opts: { attempts: 3 } })).rejects.toBeInstanceOf(UnrecoverableError);
    expect(handler.process).toHaveBeenCalledWith('t1', { finalAttempt: true });
  });

  it('failed: só o final chega ao handler', () => {
    const handler = handlerOf();
    handler.failed.mockResolvedValue(undefined);
    new BullMqTurnQueue('redis://x').consume(handler);
    mockOnFailed({ id: 't1', attemptsMade: 1, opts: { attempts: 3 } }, new Error('a'));
    expect(handler.failed).not.toHaveBeenCalled();
    mockOnFailed({ id: 't1', attemptsMade: 3, opts: { attempts: 3 } }, new Error('a'));
    expect(handler.failed).toHaveBeenCalledWith('t1', expect.any(Error));
  });
});
