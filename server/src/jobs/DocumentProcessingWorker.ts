/**
 * DocumentProcessingWorker — BE-INCR-RAG-DOCUMENTOS RAG-PR-D, item 25. Consome a fila `document-processing`, um documento
 * por vez, até 3 tentativas com backoff. Na falha final o alerta remoto sai (`job_failed`, OBS-R11). O erro que chega
 * aqui já é só um código.
 */
import logger, { type EventLogger } from '../lib/logger';
import { sendAlertWebhook, type AlertPayload } from '../lib/alertWebhook';
import { getFactory } from '../lib/factory';
import type { DocumentQueue } from '../features/documents/ports/DocumentQueue';
import { getDocumentQueue } from '../features/documents/adapters/documentQueueRegistry';
import type { DocumentJobService } from '../features/documents/services/DocumentJobService';

const JOB = 'document_processing';

type Jobs = Pick<DocumentJobService, 'process' | 'failed' | 'completed'>;

export interface DocumentProcessingWorkerDeps {
  queue?: DocumentQueue;
  jobs?: Jobs;
  log?: EventLogger;
  alert?: (payload: AlertPayload) => void;
}

export class DocumentProcessingWorker {
  private queue: DocumentQueue | null = null;
  private readonly log: EventLogger;
  private readonly alert: (payload: AlertPayload) => void;

  constructor(private readonly deps: DocumentProcessingWorkerDeps = {}) {
    this.log = deps.log ?? logger;
    this.alert = deps.alert ?? sendAlertWebhook;
  }

  /** Pedido à factory só quando há job: o import deste arquivo não monta a aplicação. */
  private jobs(): Jobs {
    return this.deps.jobs ?? getFactory().getDocumentJobService();
  }

  async process(documentId: string, attempt: { finalAttempt: boolean }): Promise<void> {
    await this.jobs().process(documentId, attempt);
    this.log.event('info', 'job.completed', JOB, { job: JOB, documentId });
  }

  async failed(documentId: string, error: Error): Promise<void> {
    const code = error.message;
    this.log.event('error', 'job.failed', JOB, { job: JOB, documentId, error: code });
    this.alert({ source: 'document_processing', event: 'job_failed', timestamp: new Date().toISOString(), job: JOB, error: code });
    await this.jobs().failed(documentId);
  }

  start(): void {
    this.queue = this.deps.queue ?? getDocumentQueue();
    this.queue.consume({
      process: (documentId, attempt) => this.process(documentId, attempt),
      failed: (documentId, error) => this.failed(documentId, error),
      completed: (documentId) => this.jobs().completed(documentId),
    });
    this.log.event('info', 'job.scheduled', JOB, { job: JOB });
  }

  async stop(): Promise<void> {
    await this.queue?.close();
    this.queue = null;
  }
}

export const documentProcessingWorker = new DocumentProcessingWorker();
