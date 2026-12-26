/**
 * CadastroImportRetentionScheduler — BE-INCR-IMPORTACAO-PLANILHA IP-18. De hora em hora apaga o arquivo vencido e os
 * dados pessoais da prévia (`CadastroImportRetentionService.run`). Molde de `DataExchangeStaleSweepScheduler`: lock
 * process-local, sem timer sob NODE_ENV=test a menos que `allowInTest`; alerta só quando a passada ou algum job falha,
 * e o tick seguinte tenta de novo.
 */
import logger, { type EventLogger } from '../lib/logger';
import { sendAlertWebhook, type AlertPayload } from '../lib/alertWebhook';
import { getFactory } from '../lib/factory';
import type { CadastroRetentionSummary } from '../features/integration/services/CadastroImportRetentionService';

const JOB = 'cadastro_import_retention';
const DEFAULT_INTERVAL_MS = 60 * 60 * 1000;
const DEFAULT_INITIAL_DELAY_MS = 120_000;

export interface CadastroImportRetentionSchedulerDeps {
  run?: () => Promise<CadastroRetentionSummary>;
  log?: EventLogger;
  alert?: (payload: AlertPayload) => void;
}

export interface CadastroImportRetentionSchedulerStartOptions {
  intervalMs?: number;
  initialDelayMs?: number;
  allowInTest?: boolean;
}

export class CadastroImportRetentionScheduler {
  private running = false;
  private initialTimer: NodeJS.Timeout | null = null;
  private intervalTimer: NodeJS.Timeout | null = null;
  private readonly run: () => Promise<CadastroRetentionSummary>;
  private readonly log: EventLogger;
  private readonly alert: (payload: AlertPayload) => void;

  constructor(deps: CadastroImportRetentionSchedulerDeps = {}) {
    this.run = deps.run ?? (() => getFactory().getCadastroImportRetentionService().run());
    this.log = deps.log ?? logger;
    this.alert = deps.alert ?? sendAlertWebhook;
  }

  async runOnce(): Promise<CadastroRetentionSummary | { skipped: 'lock' }> {
    if (this.running) {
      this.log.event('warn', 'job.skipped', JOB, { job: JOB, reason: 'skipped_due_to_lock' });
      return { skipped: 'lock' };
    }
    this.running = true;
    try {
      const summary = await this.run();
      const { files, rows, failedJobIds } = summary;
      this.log.event('info', 'job.completed', JOB, { job: JOB, files, rows, failed: failedJobIds.length });
      if (failedJobIds.length > 0) this.fail(`${failedJobIds.length} job(s) sem limpeza completa`, failedJobIds);
      return summary;
    } catch (error) {
      this.fail(error instanceof Error ? error.message : String(error));
      throw error;
    } finally {
      this.running = false;
    }
  }

  private fail(error: string, jobIds?: string[]): void {
    this.log.event('error', 'job.failed', JOB, { job: JOB, error, ...(jobIds ? { jobIds } : {}) });
    this.alert({ source: 'cadastro_import_retention', event: 'job_failed', timestamp: new Date().toISOString(), job: JOB, error });
  }

  start(options: CadastroImportRetentionSchedulerStartOptions = {}): void {
    if (process.env.NODE_ENV === 'test' && !options.allowInTest) {
      this.log.event('info', 'job.skipped', JOB, { job: JOB, reason: 'disabled_in_test' });
      return;
    }
    if (this.initialTimer || this.intervalTimer) {
      this.log.event('warn', 'job.skipped', JOB, { job: JOB, reason: 'already_started' });
      return;
    }
    const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
    const initialDelayMs = options.initialDelayMs ?? DEFAULT_INITIAL_DELAY_MS;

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

export const cadastroImportRetentionScheduler = new CadastroImportRetentionScheduler();
