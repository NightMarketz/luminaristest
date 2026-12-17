/**
 * ProposalExpiryScheduler — BE-INCR-TEAMMATES PR-7 item 33 (OBS-R11). A cada ciclo, a proposta `PENDING` com `expiresAt`
 * passado vira `EXPIRED`, de todos os donos (`ProposalInboxService.expireDue`). Só arruma a caixa: confirmar vencida já
 * responde 409 sem esperar o ciclo (L-PR7-4). Molde de `VecOrphanSweepScheduler`: lock process-local, sem timer sob
 * NODE_ENV=test a menos que `allowInTest`, falha → `job.failed` + alerta remoto (F-OBS-7 a) e o tick seguinte tenta de novo.
 */
import logger, { type EventLogger } from '../lib/logger';
import { sendAlertWebhook, type AlertPayload } from '../lib/alertWebhook';
import { getFactory } from '../lib/factory';
import { readMsEnv } from './readMsEnv';

const JOB = 'proposal_expiry';
const DEFAULT_INTERVAL_MS = 5 * 60 * 1000;
const DEFAULT_INITIAL_DELAY_MS = 60_000;

export interface ProposalExpirySummary {
  expired: number;
}

export interface ProposalExpirySchedulerDeps {
  expire?: () => Promise<ProposalExpirySummary>;
  log?: EventLogger;
  alert?: (payload: AlertPayload) => void;
}

export interface ProposalExpirySchedulerStartOptions {
  intervalMs?: number;
  initialDelayMs?: number;
  allowInTest?: boolean;
}

async function defaultExpire(): Promise<ProposalExpirySummary> {
  return { expired: await getFactory().getProposalInboxService().expireDue() };
}

export class ProposalExpiryScheduler {
  private running = false;
  private initialTimer: NodeJS.Timeout | null = null;
  private intervalTimer: NodeJS.Timeout | null = null;
  private readonly expire: () => Promise<ProposalExpirySummary>;
  private readonly log: EventLogger;
  private readonly alert: (payload: AlertPayload) => void;

  constructor(deps: ProposalExpirySchedulerDeps = {}) {
    this.expire = deps.expire ?? defaultExpire;
    this.log = deps.log ?? logger;
    this.alert = deps.alert ?? sendAlertWebhook;
  }

  async runOnce(): Promise<ProposalExpirySummary | { skipped: 'lock' }> {
    if (this.running) {
      this.log.event('warn', 'job.skipped', JOB, { job: JOB, reason: 'skipped_due_to_lock' });
      return { skipped: 'lock' };
    }
    this.running = true;
    try {
      const summary = await this.expire();
      this.log.event('info', 'job.completed', JOB, { job: JOB, ...summary });
      return summary;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.log.event('error', 'job.failed', JOB, { job: JOB, error: message });
      this.alert({ source: 'proposal_expiry', event: 'job_failed', timestamp: new Date().toISOString(), job: JOB, error: message });
      throw error;
    } finally {
      this.running = false;
    }
  }

  start(options: ProposalExpirySchedulerStartOptions = {}): void {
    if (process.env.NODE_ENV === 'test' && !options.allowInTest) {
      this.log.event('info', 'job.skipped', JOB, { job: JOB, reason: 'disabled_in_test' });
      return;
    }
    if (this.initialTimer || this.intervalTimer) {
      this.log.event('warn', 'job.skipped', JOB, { job: JOB, reason: 'already_started' });
      return;
    }
    const intervalMs = options.intervalMs ?? readMsEnv('PROPOSAL_EXPIRY_INTERVAL_MS', DEFAULT_INTERVAL_MS, 1);
    const initialDelayMs = options.initialDelayMs ?? readMsEnv('PROPOSAL_EXPIRY_INITIAL_DELAY_MS', DEFAULT_INITIAL_DELAY_MS, 0);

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

export const proposalExpiryScheduler = new ProposalExpiryScheduler();
