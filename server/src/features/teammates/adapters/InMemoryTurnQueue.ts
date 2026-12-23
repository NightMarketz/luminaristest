import { TURN_JOB_ATTEMPTS, type EnqueueOptions, type TurnJobHandler, type TurnQueue, UnrecoverableTurnError } from '../ports/TurnQueue';

/**
 * Fila em memória (item 19), para testes. Mesmas regras da BullMQ: um job por `turnId` (inclusive depois de
 * concluído), um job por vez, `TURN_JOB_ATTEMPTS` tentativas com espera que dobra.
 */
export class InMemoryTurnQueue implements TurnQueue {
  private readonly known = new Set<string>();
  private readonly waiting: { turnId: string; attempt: number }[] = [];
  private handler: TurnJobHandler | null = null;
  private running = false;
  private pendingTimers = 0;
  private idle: (() => void)[] = [];

  constructor(private readonly options: { backoffMs?: number } = {}) {}

  async enqueue(turnId: string, opts: EnqueueOptions = {}): Promise<void> {
    if (this.known.has(turnId)) return;
    this.known.add(turnId);
    this.schedule({ turnId, attempt: 1 }, opts.delayMs ?? 0);
  }

  consume(handler: TurnJobHandler): void {
    this.handler = handler;
    void this.pump();
  }

  isAvailable(): boolean {
    return true;
  }

  /** Só de teste: resolve quando não há job esperando, agendado nem em execução. */
  drain(): Promise<void> {
    if (this.isIdle()) return Promise.resolve();
    return new Promise((resolve) => this.idle.push(resolve));
  }

  async close(): Promise<void> {
    this.handler = null;
    this.waiting.length = 0;
  }

  private isIdle(): boolean {
    return !this.running && this.pendingTimers === 0 && this.waiting.length === 0;
  }

  private schedule(job: { turnId: string; attempt: number }, delayMs: number): void {
    const push = () => {
      this.waiting.push(job);
      void this.pump();
    };
    if (delayMs <= 0) return push();
    this.pendingTimers++;
    setTimeout(() => {
      this.pendingTimers--;
      push();
    }, delayMs);
  }

  private async pump(): Promise<void> {
    if (this.running || !this.handler) return;
    this.running = true;
    try {
      for (let job = this.waiting.shift(); job && this.handler; job = this.waiting.shift()) {
        const finalAttempt = job.attempt >= TURN_JOB_ATTEMPTS;
        try {
          await this.handler.process(job.turnId, { finalAttempt });
        } catch (error) {
          if (finalAttempt || error instanceof UnrecoverableTurnError) {
            await this.handler.failed(job.turnId, error instanceof Error ? error : new Error('falha sem erro'));
          } else {
            this.schedule({ turnId: job.turnId, attempt: job.attempt + 1 }, (this.options.backoffMs ?? 0) * 2 ** (job.attempt - 1));
          }
        }
      }
    } finally {
      this.running = false;
      if (this.isIdle()) this.idle.splice(0).forEach((resolve) => resolve());
    }
  }
}
