/**
 * TeammateTurnWorker — BE-INCR-TEAMMATES PR-4, item 21. Consome a fila `teammate-turns`, um turno por vez, até 3
 * tentativas com backoff; `stalled` é da BullMQ. No `failed` final o turno ainda aberto vira `FAILED` e o alerta remoto
 * sai (`job_failed`, OBS-R11).
 */
import logger, { type EventLogger } from '../lib/logger';
import { sendAlertWebhook, type AlertPayload } from '../lib/alertWebhook';
import { getFactory } from '../lib/factory';
import type { TurnQueue } from '../features/teammates/ports/TurnQueue';
import { getTurnQueue } from '../features/teammates/adapters/turnQueueRegistry';
import type { TeammateTurnExecutor } from '../features/teammates/services/TeammateTurnExecutor';

const JOB = 'teammate_turns';

export interface TeammateTurnWorkerDeps {
  queue?: TurnQueue;
  executor?: Pick<TeammateTurnExecutor, 'execute' | 'fail'>;
  log?: EventLogger;
  alert?: (payload: AlertPayload) => void;
}

export class TeammateTurnWorker {
  private queue: TurnQueue | null = null;
  private readonly log: EventLogger;
  private readonly alert: (payload: AlertPayload) => void;

  constructor(private readonly deps: TeammateTurnWorkerDeps = {}) {
    this.log = deps.log ?? logger;
    this.alert = deps.alert ?? sendAlertWebhook;
  }

  /** Pedido à factory só quando há turno: o import deste arquivo não monta a aplicação. */
  private executor(): Pick<TeammateTurnExecutor, 'execute' | 'fail'> {
    return this.deps.executor ?? getFactory().getTeammateTurnExecutor();
  }

  async process(turnId: string, attempt: { finalAttempt: boolean }): Promise<void> {
    const status = await this.executor().execute(turnId, attempt);
    this.log.event('info', 'job.completed', JOB, { job: JOB, turnId, status });
  }

  async failed(turnId: string, error: Error): Promise<void> {
    const message = error.message;
    this.log.event('error', 'job.failed', JOB, { job: JOB, turnId, error: message });
    this.alert({ source: 'teammate_turns', event: 'job_failed', timestamp: new Date().toISOString(), job: JOB, error: message });
    await this.executor().fail(turnId, message);
  }

  start(): void {
    this.queue = this.deps.queue ?? getTurnQueue();
    this.queue.consume({
      process: (turnId, attempt) => this.process(turnId, attempt),
      failed: (turnId, error) => this.failed(turnId, error),
    });
    this.log.event('info', 'job.scheduled', JOB, { job: JOB, available: this.queue.isAvailable() });
  }

  async stop(): Promise<void> {
    await this.queue?.close();
    this.queue = null;
  }
}

export const teammateTurnWorker = new TeammateTurnWorker();
