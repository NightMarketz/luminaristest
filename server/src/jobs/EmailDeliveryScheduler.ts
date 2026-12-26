/**
 * EmailDeliveryScheduler — BE-INCR-RECUPERAR-SENHA, item 14. A cada 60 s roda o `dispatchDue` da porta de e-mail:
 * envia a fila vencida e fecha o que se perdeu. Molde de `ProposalExpiryScheduler`: uma passada por vez no processo,
 * sem timer sob NODE_ENV=test a menos que `allowInTest`. Dois processos ao mesmo tempo não enviam a mesma mensagem:
 * quem garante é o `UPDATE` que assume o envio (`EmailMessageRepository.claim`).
 */
import logger, { type EventLogger } from '../lib/logger';
import { sendAlertWebhook, type AlertPayload } from '../lib/alertWebhook';
import { getFactory } from '../lib/factory';
import { readMsEnv } from './readMsEnv';

const JOB = 'email_delivery';
const DEFAULT_INTERVAL_MS = 60_000;

export interface EmailDeliverySchedulerDeps {
  dispatch?: () => Promise<void>;
  log?: EventLogger;
  alert?: (payload: AlertPayload) => void;
}

export interface EmailDeliverySchedulerStartOptions {
  intervalMs?: number;
  initialDelayMs?: number;
  allowInTest?: boolean;
}

/** Erro do banco cita os argumentos (destinatário, corpo): dele só o nome sai daqui. */
function safeError(error: unknown): string {
  if (!(error instanceof Error)) return 'UnknownError';
  return error.name === 'Error' ? error.message : error.name;
}

export class EmailDeliveryScheduler {
  private running = false;
  private initialTimer: NodeJS.Timeout | null = null;
  private intervalTimer: NodeJS.Timeout | null = null;
  private readonly dispatch: () => Promise<void>;
  private readonly log: EventLogger;
  private readonly alert: (payload: AlertPayload) => void;

  constructor(deps: EmailDeliverySchedulerDeps = {}) {
    this.dispatch = deps.dispatch ?? (() => getFactory().getEmailDeliveryService().dispatchDue(new Date()));
    this.log = deps.log ?? logger;
    this.alert = deps.alert ?? sendAlertWebhook;
  }

  async runOnce(): Promise<{ ran: true } | { skipped: 'lock' }> {
    if (this.running) {
      this.log.event('warn', 'job.skipped', JOB, { job: JOB, reason: 'locked' });
      return { skipped: 'lock' };
    }
    this.running = true;
    try {
      await this.dispatch();
      this.log.event('info', 'job.completed', JOB, { job: JOB });
      return { ran: true };
    } catch (error) {
      const message = safeError(error);
      this.log.event('error', 'job.failed', JOB, { job: JOB, error: message });
      this.alert({ source: 'platform_mail', event: 'job_failed', timestamp: new Date().toISOString(), job: JOB, error: message });
      throw error;
    } finally {
      this.running = false;
    }
  }

  start(options: EmailDeliverySchedulerStartOptions = {}): void {
    if (process.env.NODE_ENV === 'test' && !options.allowInTest) {
      this.log.event('info', 'job.skipped', JOB, { job: JOB, reason: 'disabled_in_test' });
      return;
    }
    if (this.initialTimer || this.intervalTimer) {
      this.log.event('warn', 'job.skipped', JOB, { job: JOB, reason: 'already_started' });
      return;
    }
    const intervalMs = options.intervalMs ?? readMsEnv('EMAIL_DELIVERY_INTERVAL_MS', DEFAULT_INTERVAL_MS, 1);
    const initialDelayMs = options.initialDelayMs ?? readMsEnv('EMAIL_DELIVERY_INITIAL_DELAY_MS', DEFAULT_INTERVAL_MS, 0);

    const tick = (): void => {
      // eslint-disable-next-line no-restricted-syntax -- SANCTIONED: já registrado e alertado em runOnce (job.failed); o timer não pode morrer (OBS-R8)
      void this.runOnce().catch(() => {
        /* já logado em runOnce (job.failed) */
      });
    };
    this.initialTimer = setTimeout(() => {
      this.initialTimer = null;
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

export const emailDeliveryScheduler = new EmailDeliveryScheduler();
