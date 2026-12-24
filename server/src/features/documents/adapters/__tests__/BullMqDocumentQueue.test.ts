/** RAG-PR-D item 24: a fila de documentos em BullMQ, com o cliente simulado (molde de `turnQueue.test.ts`). */
const mockAdd = jest.fn();
const mockGetJob = jest.fn();
const mockStatus = { value: 'ready' };
let mockProcessor: (job: unknown) => Promise<void>;
let mockWorkerOptions: { concurrency?: number };
const mockEvents: Record<string, (...args: unknown[]) => void> = {};

jest.mock('ioredis', () => ({
  Redis: jest.fn().mockImplementation(() => ({
    on: jest.fn(),
    once: jest.fn(),
    off: jest.fn(),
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
    Queue: jest.fn().mockImplementation(() => ({ add: mockAdd, getJob: mockGetJob, on: jest.fn(), close: jest.fn() })),
    Worker: jest.fn().mockImplementation((_name, processor, options) => {
      mockProcessor = processor;
      mockWorkerOptions = options;
      return { on: (event: string, fn: (...args: unknown[]) => void) => (mockEvents[event] = fn), close: jest.fn() };
    }),
  };
});

import { UnrecoverableError } from 'bullmq';
import { BullMqDocumentQueue } from '../BullMqDocumentQueue';
import { UnrecoverableDocumentError } from '../../ports/DocumentQueue';

const handlerOf = (process: jest.Mock = jest.fn()) => ({
  process,
  failed: jest.fn().mockResolvedValue(undefined),
  completed: jest.fn().mockResolvedValue(undefined),
});
const ID = 'cdocumento0000000000000001';

beforeEach(() => {
  mockAdd.mockClear();
  mockGetJob.mockReset();
  mockStatus.value = 'ready';
});

it('jobId = documentId, payload só o id, 3 tentativas e o job encerrado sai (o documento pode voltar)', async () => {
  await new BullMqDocumentQueue('redis://x').enqueue(ID);
  expect(mockAdd).toHaveBeenCalledWith('document', { documentId: ID }, {
    jobId: ID,
    attempts: 3,
    backoff: { type: 'exponential', delay: 30_000 },
    removeOnComplete: true,
    removeOnFail: true,
  });
});

it('conexão não pronta: enqueue e has recusam com 503', async () => {
  mockStatus.value = 'reconnecting';
  jest.useFakeTimers();
  const queue = new BullMqDocumentQueue('redis://x');
  const refused = { statusCode: 503, errorCode: 'DOCUMENTO_FILA_INDISPONIVEL' };
  const enqueue = expect(queue.enqueue(ID)).rejects.toMatchObject(refused);
  const has = expect(queue.has(ID)).rejects.toMatchObject(refused);
  await jest.advanceTimersByTimeAsync(2000);
  await Promise.all([enqueue, has]);
  expect(mockAdd).not.toHaveBeenCalled();
  jest.useRealTimers();
});

it('has responde pelo job que está na fila', async () => {
  const queue = new BullMqDocumentQueue('redis://x');
  expect(await queue.has(ID)).toBe(false);
  mockGetJob.mockResolvedValue({ id: ID });
  expect(await queue.has(ID)).toBe(true);
});

it('worker: um por vez, payload com chave a mais não roda, falha sem repetição vira UnrecoverableError', async () => {
  const handler = handlerOf(jest.fn().mockRejectedValue(new UnrecoverableDocumentError('CODIGO')));
  new BullMqDocumentQueue('redis://x').consume(handler);
  expect(mockWorkerOptions.concurrency).toBe(1);
  await expect(mockProcessor({ data: { documentId: ID, extra: 1 }, attemptsMade: 0, opts: { attempts: 3 } })).rejects.toBeInstanceOf(UnrecoverableError);
  expect(handler.process).not.toHaveBeenCalled();
  await expect(mockProcessor({ data: { documentId: ID }, attemptsMade: 2, opts: { attempts: 3 } })).rejects.toBeInstanceOf(UnrecoverableError);
  expect(handler.process).toHaveBeenCalledWith(ID, { finalAttempt: true });
});

it('só a falha final chega ao handler; o job concluído também', () => {
  const handler = handlerOf();
  new BullMqDocumentQueue('redis://x').consume(handler);
  mockEvents.failed({ id: ID, attemptsMade: 1, opts: { attempts: 3 } }, new Error('a'));
  expect(handler.failed).not.toHaveBeenCalled();
  mockEvents.failed({ id: ID, attemptsMade: 3, opts: { attempts: 3 } }, new Error('a'));
  expect(handler.failed).toHaveBeenCalledWith(ID, expect.any(Error));
  mockEvents.completed({ id: ID });
  expect(handler.completed).toHaveBeenCalledWith(ID);
});
