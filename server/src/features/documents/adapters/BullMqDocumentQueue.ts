import { Queue, UnrecoverableError, Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import { logger } from '@/lib/logger';
import { AppError } from '@/lib/errors';
import {
  DOCUMENT_JOB_ATTEMPTS,
  DOCUMENT_JOB_BACKOFF_MS,
  DOCUMENT_QUEUE_NAME,
  DocumentJobSchema,
  UnrecoverableDocumentError,
  type DocumentJob,
  type DocumentJobHandler,
  type DocumentQueue,
} from '../ports/DocumentQueue';

const queueUnavailable = () => new AppError('A fila de documentos está indisponível. Tente de novo em instantes.', 503, 'DOCUMENTO_FILA_INDISPONIVEL');

/** Só a classe do erro: a mensagem de conexão traz host e, às vezes, usuário. Um aviso por queda. */
const connectionWarner = (where: string, connection: Redis) => {
  let warned = false;
  connection.on('ready', () => (warned = false));
  return (error: Error) => {
    if (warned) return;
    warned = true;
    logger.warn('Documents: erro na conexão da fila', { where, errorName: error.name });
  };
};

/**
 * Fila BullMQ `document-processing` (item 24), no mesmo Redis dos teammates (F-RAG-6 b). `jobId = documentId` e o job
 * encerrado sai na hora: assim o mesmo documento pode voltar à fila (reindexação).
 */
export class BullMqDocumentQueue implements DocumentQueue {
  private readonly connection: Redis;
  private readonly queue: Queue<DocumentJob>;
  private workerConnection: Redis | null = null;
  private worker: Worker<DocumentJob> | null = null;

  constructor(
    private readonly url: string,
    private readonly options: { backoffMs?: number; queueName?: string } = {},
  ) {
    this.connection = new Redis(url, { enableOfflineQueue: false, maxRetriesPerRequest: 1 });
    const warn = connectionWarner('queue', this.connection);
    this.connection.on('error', warn);
    this.queue = new Queue<DocumentJob>(this.name(), { connection: this.connection });
    this.queue.on('error', warn);
  }

  async enqueue(documentId: string): Promise<void> {
    const job = DocumentJobSchema.parse({ documentId });
    await this.ready();
    await this.queue.add('document', job, {
      jobId: job.documentId,
      attempts: DOCUMENT_JOB_ATTEMPTS,
      backoff: { type: 'exponential', delay: this.options.backoffMs ?? DOCUMENT_JOB_BACKOFF_MS },
      removeOnComplete: true,
      removeOnFail: true,
    });
  }

  consume(handler: DocumentJobHandler): void {
    if (this.worker) return;
    this.workerConnection = new Redis(this.url, { maxRetriesPerRequest: null });
    const warn = connectionWarner('worker', this.workerConnection);
    this.workerConnection.on('error', warn);
    // Um documento por vez: as indexações não correm juntas contra o teto de IA do mesmo usuário.
    this.worker = new Worker<DocumentJob>(this.name(), (job: Job<DocumentJob>) => this.run(handler, job), {
      connection: this.workerConnection,
      concurrency: 1,
    });
    this.worker.on('error', warn);
    const report = (documentId: string, what: Promise<void> | undefined) =>
      void what?.catch((failure: unknown) =>
        logger.error('Documents: falha ao registrar o fim do job', { documentId, errorName: failure instanceof Error ? failure.name : typeof failure }),
      );
    this.worker.on('completed', (job) => report(String(job.id), handler.completed?.(String(job.id))));
    this.worker.on('failed', (job, error) => {
      if (!job) return;
      const final = error instanceof UnrecoverableError || job.attemptsMade >= (job.opts.attempts ?? 1);
      if (final) report(String(job.id), handler.failed(String(job.id), error));
    });
  }

  async has(documentId: string): Promise<boolean> {
    await this.ready();
    return (await this.queue.getJob(documentId)) !== undefined;
  }

  async close(): Promise<void> {
    const connected = this.connection.status === 'ready';
    // `force`: com o Redis fora, o fechamento normal espera a conexão voltar.
    await this.worker?.close(!connected);
    this.workerConnection?.disconnect();
    if (connected) await this.queue.close();
    this.connection.disconnect();
  }

  private name(): string {
    return this.options.queueName ?? DOCUMENT_QUEUE_NAME;
  }

  /** Sem a conexão pronta não há como aceitar o job; no primeiro uso, espera ela subir por até 2 s. */
  private async ready(): Promise<void> {
    if (this.connection.status === 'ready') return;
    await new Promise<void>((resolve, reject) => {
      const onReady = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        this.connection.off('ready', onReady);
        reject(queueUnavailable());
      }, 2000);
      this.connection.once('ready', onReady);
    });
  }

  private async run(handler: DocumentJobHandler, job: Job<DocumentJob>): Promise<void> {
    const payload = DocumentJobSchema.safeParse(job.data);
    if (!payload.success) throw new UnrecoverableError('DOCUMENT_JOB_INVALIDO');
    try {
      await handler.process(payload.data.documentId, { finalAttempt: job.attemptsMade + 1 >= (job.opts.attempts ?? 1) });
    } catch (error) {
      if (error instanceof UnrecoverableDocumentError) throw new UnrecoverableError(error.message);
      throw error;
    }
  }
}
