/**
 * DocumentSweepScheduler — BE-INCR-RAG-DOCUMENTOS RAG-PR-D. No boot e de hora em hora: devolve à fila o documento com
 * arquivo em disco que ficou sem job (F-RAG-E3) e o que espera orçamento de IA (item 22: virada de mês), e apaga do
 * disco a sobra de documento encerrado. Molde de `VecOrphanSweepScheduler`.
 */
import logger, { type EventLogger } from '../lib/logger';
import { sendAlertWebhook, type AlertPayload } from '../lib/alertWebhook';
import { getFactory } from '../lib/factory';
import { readMsEnv } from './readMsEnv';

const JOB = 'document_sweep';
const DEFAULT_INTERVAL_MS = 3_600_000;
const DEFAULT_INITIAL_DELAY_MS = 5_000;

export type DocumentSweepSummary = { requeued: number; removed: number; awaitingBudget: number };

export interface DocumentSweepSchedulerDeps {
  sweep?: () => Promise<DocumentSweepSummary>;
  log?: EventLogger;
  alert?: (payload: AlertPayload) => void;
}

export interface DocumentSweepSchedulerStartOptions {
  intervalMs?: number;
  initialDelayMs?: number;
  allowInTest?: boolean;
}

export class DocumentSweepScheduler {
  private running = false;
  private initialTimer: NodeJS.Timeout | null = null;
  private intervalTimer: NodeJS.Timeout | null = null;
  private readonly sweep: () => Promise<DocumentSweepSummary>;
  private readonly log: EventLogger;
  private readonly alert: (payload: AlertPayload) => void;

  constructor(deps: DocumentSweepSchedulerDeps = {}) {
    this.sweep = deps.sweep ?? (() => getFactory().getDocumentJobService().sweep());
    this.log = deps.log ?? logger;
    this.alert = deps.alert ?? sendAlertWebhook;
  }

  async runOnce(): Promise<DocumentSweepSummary | { skipped: 'lock' }> {
    if (this.running) {
      this.log.event('warn', 'job.skipped', JOB, { job: JOB, reason: 'skipped_due_to_lock' });
      return { skipped: 'lock' };
    }
    this.running = true;
    try {
      const summary = await this.sweep();
      this.log.event('info', 'job.completed', JOB, { job: JOB, ...summary });
      return summary;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.log.event('error', 'job.failed', JOB, { job: JOB, error: message });
      this.alert({ source: 'document_sweep', event: 'job_failed', timestamp: new Date().toISOString(), job: JOB, error: message });
      throw error;
    } finally {
      this.running = false;
    }
  }

  start(options: DocumentSweepSchedulerStartOptions = {}): void {
    if (process.env.NODE_ENV === 'test' && !options.allowInTest) {
      this.log.event('info', 'job.skipped', JOB, { job: JOB, reason: 'disabled_in_test' });
      return;
    }
    if (this.initialTimer || this.intervalTimer) {
      this.log.event('warn', 'job.skipped', JOB, { job: JOB, reason: 'already_started' });
      return;
    }
    const intervalMs = options.intervalMs ?? readMsEnv('DOCUMENT_SWEEP_INTERVAL_MS', DEFAULT_INTERVAL_MS, 1);
    const initialDelayMs = options.initialDelayMs ?? readMsEnv('DOCUMENT_SWEEP_INITIAL_DELAY_MS', DEFAULT_INITIAL_DELAY_MS, 0);

    const tick = (): void => {
      // eslint-disable-next-line no-restricted-syntax -- SANCTIONED: já registrado e alertado em runOnce (job.failed); o timer não pode morrer (OBS-R8)
      void this.runOnce().catch(() => {
        /* já logado em runOnce (job.failed) */
      });
    };
    this.initialTimer = setTimeout(() => {
      tick();
      this.intervalTimer = setInterval(tick, intervalMs);
      this.intervalTimer.unref?.();
    }, initialDelayMs);
    this.initialTimer.unref?.();
    this.log.event('info', 'job.scheduled', JOB, { job: JOB, intervalMs, initialDelayMs });
  }

  stop(): void {
    if (this.initialTimer) {
      clearTimeout(this.initialTimer);
      this.initialTimer = null;
    }
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
  }
}

export const documentSweepScheduler = new DocumentSweepScheduler();
