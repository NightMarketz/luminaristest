import { BullMqTurnQueue } from './BullMqTurnQueue';
import { turnQueueUnavailable, type TurnQueue } from '../ports/TurnQueue';

/** Sem `REDIS_URL` (item 22): nada roda e nada é aceito. */
export class UnavailableTurnQueue implements TurnQueue {
  async enqueue(): Promise<void> {
    throw turnQueueUnavailable();
  }
  consume(): void {}
  isAvailable(): boolean {
    return false;
  }
  async close(): Promise<void> {}
}

let current: TurnQueue | null = null;

/** A fila do processo, criada no primeiro uso a partir de `REDIS_URL`. */
export function getTurnQueue(env: NodeJS.ProcessEnv = process.env): TurnQueue {
  if (!current) current = env.REDIS_URL ? new BullMqTurnQueue(env.REDIS_URL) : new UnavailableTurnQueue();
  return current;
}

/** Testes trocam a fila do processo; `null` volta à criação por ambiente. */
export function setTurnQueue(queue: TurnQueue | null): void {
  current = queue;
}
