/**
 * ComplianceCycleScheduler — BE-INCR-CICLO-FISCAL PR-1 (nó CICLO-FISCAL, BRIEF item 10). Mesmo desenho do
 * `LegalParamsRecalcScheduler`: lock process-local, eventos `job.*`, alerta na falha, sem timer sob NODE_ENV=test a menos que
 * `allowInTest`. Só roda com `COMPLIANCE_CYCLE_ENABLED=true`.
 *
 * ⚠️ Lock PROCESS-LOCAL — não protege multi-réplica; o controle de versão da ocorrência impede escrita dupla.
 */
import logger, { type EventLogger } from '../lib/logger';
import { sendAlertWebhook, type AlertPayload } from '../lib/alertWebhook';
import { getFactory } from '../lib/factory';
import { readMsEnv } from './readMsEnv';

const JOB = 'compliance_cycle';
const DEFAULT_INTERVAL_MS = 6 * 60 * 60 * 1000;
const DEFAULT_INITIAL_DELAY_MS = 120_000;

type Summary = Awaited<ReturnType<ReturnType<ReturnType<typeof getFactory>['getComplianceCycleService']>['process']>>;

export interface ComplianceCycleSchedulerDeps {
  run?: () => Promise<Summary>;
  log?: EventLogger;
  alert?: (payload: AlertPayload) => void;
}

export class ComplianceCycleScheduler {
  private running = false;
  private initialTimer: NodeJS.Timeout | null = null;
  private intervalTimer: NodeJS.Timeout | null = null;
  private readonly run: () => Promise<Summary>;
  private readonly log: EventLogger;
  private readonly alert: (payload: AlertPayload) => void;

  constructor(deps: ComplianceCycleSchedulerDeps = {}) {
    this.run = deps.run ?? (() => getFactory().getComplianceCycleService().process());
    this.log = deps.log ?? logger;
    this.alert = deps.alert ?? sendAlertWebhook;
  }

  async runOnce(): Promise<Summary | { skipped: 'lock' }> {
    if (this.running) {
      this.log.event('warn', 'job.skipped', JOB, { job: JOB, reason: 'skipped_due_to_lock' });
      return { skipped: 'lock' };
    }
    this.running = true;
    try {
      const summary = await this.run();
      this.log.event(summary.failures > 0 ? 'warn' : 'info', 'job.completed', JOB, { job: JOB, ...summary });
      return summary;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.log.event('error', 'job.failed', JOB, { job: JOB, error: message });
      this.alert({ source: 'compliance_cycle', event: 'job_failed', timestamp: new Date().toISOString(), job: JOB, error: message });
      throw error;
    } finally {
      this.running = false;
    }
  }

  start(options: { intervalMs?: number; initialDelayMs?: number; allowInTest?: boolean } = {}): void {
    const skipped =
      process.env.NODE_ENV === 'test' && !options.allowInTest
        ? 'disabled_in_test'
        : process.env.COMPLIANCE_CYCLE_ENABLED !== 'true'
          ? 'not_enabled'
          : this.initialTimer || this.intervalTimer
            ? 'already_started'
            : null;
    if (skipped) {
      this.log.event(skipped === 'already_started' ? 'warn' : 'info', 'job.skipped', JOB, { job: JOB, reason: skipped });
      return;
    }
    const intervalMs = options.intervalMs ?? readMsEnv('COMPLIANCE_CYCLE_INTERVAL_MS', DEFAULT_INTERVAL_MS, 1);
    const initialDelayMs = options.initialDelayMs ?? readMsEnv('COMPLIANCE_CYCLE_INITIAL_DELAY_MS', DEFAULT_INITIAL_DELAY_MS, 0);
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
    if (this.initialTimer) clearTimeout(this.initialTimer);
    if (this.intervalTimer) clearInterval(this.intervalTimer);
    this.initialTimer = null;
    this.intervalTimer = null;
  }
}

export const complianceCycleScheduler = new ComplianceCycleScheduler();
