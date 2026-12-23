import { Queue, UnrecoverableError, Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import logger from '../../../lib/logger';
import { TurnJobSchema, type TurnJob } from '../dtos/TeammatesDto';
import {
  TURN_JOB_ATTEMPTS,
  TURN_JOB_BACKOFF_MS,
  TURN_QUEUE_NAME,
  turnQueueUnavailable,
  UnrecoverableTurnError,
  type EnqueueOptions,
  type TurnJobHandler,
  type TurnQueue,
} from '../ports/TurnQueue';

/** Retenção do job encerrado. Passado o prazo, quem impede rodar de novo é o `claim` do `AgentTurn` (só `PENDING`). */
const KEEP_FINISHED_S = 7 * 24 * 60 * 60;

/**
 * Só a classe do erro: a mensagem de conexão traz host e, às vezes, usuário. Um aviso por queda: o cliente tenta de
 * novo a cada poucos segundos.
 */
const connectionWarner = (where: string, connection: Redis) => {
  let warned = false;
  connection.on('ready', () => (warned = false));
  return (error: Error) => {
    if (warned) return;
    warned = true;
    logger.warn('Teammate: erro na conexão da fila de turnos', { where, errorName: error.name });
  };
};

/**
 * Fila BullMQ (item 19). Sem Redis a aplicação sobe: a conexão tenta sozinha em segundo plano e, enquanto não está
 * pronta, `isAvailable()` é `false` (item 22). O payload do job é só `{ turnId }` (item 20).
 */
export class BullMqTurnQueue implements TurnQueue {
  private readonly connection: Redis;
  private readonly queue: Queue<TurnJob>;
  private workerConnection: Redis | null = null;
  private worker: Worker<TurnJob> | null = null;

  constructor(private readonly url: string) {
    this.connection = new Redis(url, { enableOfflineQueue: false, maxRetriesPerRequest: 1 });
    const warn = connectionWarner('queue', this.connection);
    this.connection.on('error', warn);
    this.queue = new Queue<TurnJob>(TURN_QUEUE_NAME, { connection: this.connection });
    this.queue.on('error', warn);
  }

  async enqueue(turnId: string, opts: EnqueueOptions = {}): Promise<void> {
    if (!this.isAvailable()) throw turnQueueUnavailable();
    await this.queue.add('turn', TurnJobSchema.parse({ turnId }), {
      jobId: turnId,
      attempts: TURN_JOB_ATTEMPTS,
      backoff: { type: 'exponential', delay: TURN_JOB_BACKOFF_MS },
      removeOnComplete: { age: KEEP_FINISHED_S },
      removeOnFail: { age: KEEP_FINISHED_S },
      ...(opts.delayMs ? { delay: opts.delayMs } : {}),
    });
  }

  consume(handler: TurnJobHandler): void {
    if (this.worker) return;
    this.workerConnection = new Redis(this.url, { maxRetriesPerRequest: null });
    const warn = connectionWarner('worker', this.workerConnection);
    this.workerConnection.on('error', warn);
    this.worker = new Worker<TurnJob>(TURN_QUEUE_NAME, (job: Job<TurnJob>) => this.run(handler, job), {
      connection: this.workerConnection,
      concurrency: 1,
    });
    this.worker.on('error', warn);
    // `stalled` é da BullMQ: o job volta à fila uma vez e, na segunda, chega aqui como falha sem repetição.
    this.worker.on('failed', (job, error) => {
      if (!job) return;
      const final = error instanceof UnrecoverableError || job.attemptsMade >= (job.opts.attempts ?? 1);
      if (!final) return;
      void handler.failed(String(job.id), error).catch((failure: unknown) =>
        logger.error('Teammate: falha ao registrar o job que falhou', {
          turnId: String(job.id),
          errorName: failure instanceof Error ? failure.name : typeof failure,
        }),
      );
    });
  }

  isAvailable(): boolean {
    return this.connection.status === 'ready';
  }

  async close(): Promise<void> {
    // `force`: com o Redis fora, o fechamento normal espera a conexão voltar.
    await this.worker?.close(!this.isAvailable());
    this.workerConnection?.disconnect();
    if (this.isAvailable()) await this.queue.close();
    this.connection.disconnect();
  }

  private async run(handler: TurnJobHandler, job: Job<TurnJob>): Promise<void> {
    const payload = TurnJobSchema.safeParse(job.data);
    if (!payload.success) throw new UnrecoverableError('TURN_JOB_INVALIDO');
    try {
      await handler.process(payload.data.turnId, { finalAttempt: job.attemptsMade + 1 >= (job.opts.attempts ?? 1) });
    } catch (error) {
      if (error instanceof UnrecoverableTurnError) throw new UnrecoverableError(error.message);
      throw error;
    }
  }
}
