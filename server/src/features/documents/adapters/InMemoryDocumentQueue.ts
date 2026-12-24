/**
 * Fila em memória (F-RAG-7 a: sem `REDIS_URL` o upload funciona). Mesmas regras da BullMQ: um job por documento, um por
 * vez, `DOCUMENT_JOB_ATTEMPTS` tentativas. O que estava na fila se perde num restart; a varredura do boot devolve os
 * documentos com arquivo em disco (F-RAG-E3).
 */
import {
  DOCUMENT_JOB_ATTEMPTS,
  DOCUMENT_JOB_BACKOFF_MS,
  DocumentJobSchema,
  UnrecoverableDocumentError,
  type DocumentJobHandler,
  type DocumentQueue,
} from '../ports/DocumentQueue';
import { logger } from '@/lib/logger';

type Waiting = { documentId: string; attempt: number };

export class InMemoryDocumentQueue implements DocumentQueue {
  private readonly known = new Set<string>();
  private readonly waiting: Waiting[] = [];
  private handler: DocumentJobHandler | null = null;
  private running = false;
  private readonly timers = new Set<NodeJS.Timeout>();
  private idle: (() => void)[] = [];

  constructor(private readonly options: { backoffMs?: number } = {}) {}

  async enqueue(documentId: string): Promise<void> {
    const job = DocumentJobSchema.parse({ documentId });
    if (this.known.has(job.documentId)) return;
    this.known.add(job.documentId);
    this.waiting.push({ documentId: job.documentId, attempt: 1 });
    void this.pump();
  }

  consume(handler: DocumentJobHandler): void {
    this.handler = handler;
    void this.pump();
  }

  async has(documentId: string): Promise<boolean> {
    return this.known.has(documentId);
  }

  /** Só de teste: resolve quando não há job esperando, agendado nem em execução. */
  drain(): Promise<void> {
    if (this.isIdle()) return Promise.resolve();
    return new Promise((resolve) => this.idle.push(resolve));
  }

  async close(): Promise<void> {
    this.handler = null;
    this.waiting.length = 0;
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.known.clear();
  }

  private isIdle(): boolean {
    return !this.running && this.timers.size === 0 && this.waiting.length === 0;
  }

  private retry(job: Waiting): void {
    const delay = (this.options.backoffMs ?? DOCUMENT_JOB_BACKOFF_MS) * 2 ** (job.attempt - 1);
    const next = { documentId: job.documentId, attempt: job.attempt + 1 };
    if (delay <= 0) {
      this.waiting.push(next);
      return;
    }
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.waiting.push(next);
      void this.pump();
    }, delay);
    timer.unref?.();
    this.timers.add(timer);
  }

  private async run(handler: DocumentJobHandler, job: Waiting): Promise<void> {
    const finalAttempt = job.attempt >= DOCUMENT_JOB_ATTEMPTS;
    try {
      await handler.process(job.documentId, { finalAttempt });
    } catch (error) {
      if (!finalAttempt && !(error instanceof UnrecoverableDocumentError)) return this.retry(job);
      this.known.delete(job.documentId);
      await handler.failed(job.documentId, error instanceof Error ? error : new Error('UNKNOWN'));
      return;
    }
    this.known.delete(job.documentId);
    await handler.completed?.(job.documentId);
  }

  private async pump(): Promise<void> {
    if (this.running || !this.handler) return;
    this.running = true;
    try {
      for (let job = this.waiting.shift(); job && this.handler; job = this.waiting.shift()) {
        try {
          await this.run(this.handler, job);
        } catch (error) {
          this.known.delete(job.documentId);
          logger.error('Document queue: handler failed', { documentId: job.documentId, errorName: error instanceof Error ? error.name : typeof error });
        }
      }
    } finally {
      this.running = false;
      if (this.isIdle()) this.idle.splice(0).forEach((resolve) => resolve());
    }
  }
}
