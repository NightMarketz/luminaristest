import type { DocumentQueue } from '../ports/DocumentQueue';
import { BullMqDocumentQueue } from './BullMqDocumentQueue';
import { InMemoryDocumentQueue } from './InMemoryDocumentQueue';

let current: DocumentQueue | null = null;

/** A fila do processo, criada no primeiro uso: BullMQ com `REDIS_URL`, em memória sem (F-RAG-7 a). */
export function getDocumentQueue(env: NodeJS.ProcessEnv = process.env): DocumentQueue {
  if (!current) current = env.REDIS_URL ? new BullMqDocumentQueue(env.REDIS_URL) : new InMemoryDocumentQueue();
  return current;
}

/** Testes trocam a fila do processo; `null` volta à criação por ambiente. */
export function setDocumentQueue(queue: DocumentQueue | null): void {
  current = queue;
}
