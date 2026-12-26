/**
 * SubledgerRedriveScheduler — BE-INCR-CANCELAMENTO-CANCELLING PR-2 (2.6). Agenda `runSubledgerRedrive`: 1ª passada 90 s depois de subir, depois a
 * cada 5 min (`SUBLEDGER_REDRIVE_*`). Molde do `AccountingSyncScheduler`: trava LOCAL AO PROCESSO (uma passada não começa com outra em andamento;
 * NÃO protege entre réplicas, ver docs/runbooks/accounting-sync-reconciliation.md), sem timer sob NODE_ENV=test a menos que `allowInTest`,
 * falha → `job.failed` + alerta remoto (F-OBS-7 a) e o ciclo seguinte tenta de novo.
 *
 * `stop()` espera: a passada em andamento termina o item em que está e para. Quem encerra o processo aguarda a promessa antes de fechar o banco.
 */
import { randomUUID } from 'crypto';
import logger, { type EventLogger } from '../lib/logger';
import { sendAlertWebhook, type AlertPayload } from '../lib/alertWebhook';
import { readSubledgerRedriveConfig, runSubledgerRedrive, type SubledgerRedriveSummary } from './subledgerRedrive.job';
import { readMsEnv } from './readMsEnv';

const JOB = 'subledger_redrive';

export interface SubledgerRedriveSchedulerDeps {
  run?: (deps: { shouldStop: () => boolean }) => Promise<SubledgerRedriveSummary>;
  log?: EventLogger;
  genRunId?: () => string;
  now?: () => number;
  alert?: (payload: AlertPayload) => void;
}

export interface SubledgerRedriveSchedulerStartOptions {
  intervalMs?: number;
  initialDelayMs?: number;
  allowInTest?: boolean;
}

export class SubledgerRedriveScheduler {
  private stopping = false;
  /** A passada em andamento; `null` = parado. É também a trava. */
  private current: Promise<void> | null = null;
  private initialTimer: NodeJS.Timeout | null = null;
  private intervalTimer: NodeJS.Timeout | null = null;
  private readonly run: (deps: { shouldStop: () => boolean }) => Promise<SubledgerRedriveSummary>;
  private readonly log: EventLogger;
  private readonly genRunId: () => string;
  private readonly now: () => number;
  private readonly alert: (payload: AlertPayload) => void;

  constructor(deps: SubledgerRedriveSchedulerDeps = {}) {
    this.run = deps.run ?? runSubledgerRedrive;
    this.log = deps.log ?? logger;
    this.genRunId = deps.genRunId ?? (() => randomUUID());
    this.now = deps.now ?? (() => Date.now());
    this.alert = deps.alert ?? sendAlertWebhook;
  }

  async runOnce(): Promise<SubledgerRedriveSummary | { skipped: 'lock' }> {
    if (this.current) {
      this.log.event('warn', 'job.skipped', JOB, { job: JOB, reason: 'skipped_due_to_lock' });
      return { skipped: 'lock' };
    }
    let release: () => void = () => undefined;
    this.current = new Promise((resolve) => (release = resolve));
    const runId = this.genRunId();
    const startedAtMs = this.now();
    this.log.event('info', 'job.started', JOB, { job: JOB, runId });
    try {
      const summary = await this.run({ shouldStop: () => this.stopping });
      this.log.event(summary.failed > 0 ? 'warn' : 'info', 'job.completed', JOB, { job: JOB, runId, durationMs: this.now() - startedAtMs, ...summary });
      return summary;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.log.event('error', 'job.failed', JOB, { job: JOB, runId, durationMs: this.now() - startedAtMs, error: message });
      this.alert({ source: 'subledger_redrive', event: 'job_failed', timestamp: new Date(this.now()).toISOString(), job: JOB, runId, error: message });
      throw error;
    } finally {
      this.current = null;
      release();
    }
  }

  start(options: SubledgerRedriveSchedulerStartOptions = {}): void {
    if (process.env.NODE_ENV === 'test' && !options.allowInTest) {
      this.log.event('info', 'job.skipped', JOB, { job: JOB, reason: 'disabled_in_test' });
      return;
    }
    if (this.initialTimer || this.intervalTimer) {
      this.log.event('warn', 'job.skipped', JOB, { job: JOB, reason: 'already_started' });
      return;
    }
    const intervalMs = options.intervalMs ?? readSubledgerRedriveConfig().intervalMs;
    const initialDelayMs = options.initialDelayMs ?? readMsEnv('SUBLEDGER_REDRIVE_INITIAL_DELAY_MS', 90_000, 0);
    this.stopping = false;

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

  /** Cancela os próximos ciclos e resolve quando a passada em andamento (se houver) tiver parado. */
  async stop(): Promise<void> {
    this.stopping = true;
    if (this.initialTimer) clearTimeout(this.initialTimer);
    if (this.intervalTimer) clearInterval(this.intervalTimer);
    this.initialTimer = null;
    this.intervalTimer = null;
    await this.current;
  }
}

export const subledgerRedriveScheduler = new SubledgerRedriveScheduler();
