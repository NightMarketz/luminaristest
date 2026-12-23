import { AppError } from '../../../lib/errors';

/**
 * Porta da fila de turnos (BE-INCR-TEAMMATES PR-4, item 19). O registro do turno é o `AgentTurn`; a fila só diz
 * qual turno rodar. `jobId = turnId`: enfileirar o mesmo turno duas vezes gera um job só.
 */
export const TURN_QUEUE_NAME = 'teammate-turns';
/** Item 21: 3 tentativas no total. */
export const TURN_JOB_ATTEMPTS = 3;
/** Espera antes da 2ª tentativa; dobra a cada falha. O BRIEF pede backoff e não fixa o valor. */
export const TURN_JOB_BACKOFF_MS = 30_000;

export const TEAMMATES_FILA_INDISPONIVEL = 'TEAMMATES_FILA_INDISPONIVEL';

export const turnQueueUnavailable = (): AppError =>
  new AppError('A fila de turnos dos teammates está indisponível.', 503, TEAMMATES_FILA_INDISPONIVEL);

/** Falha que não adianta repetir: o job vai direto ao `failed` final. A mensagem não pode carregar valor de registro. */
export class UnrecoverableTurnError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnrecoverableTurnError';
  }
}

export type EnqueueOptions = { delayMs?: number };

export interface TurnJobHandler {
  /** Lançar = a tentativa falhou. `finalAttempt`: não haverá outra. */
  process(turnId: string, attempt: { finalAttempt: boolean }): Promise<void>;
  /** `failed` final do job (tentativas esgotadas ou falha sem repetição). Uma vez por job. */
  failed(turnId: string, error: Error): Promise<void>;
}

export interface TurnQueue {
  enqueue(turnId: string, opts?: EnqueueOptions): Promise<void>;
  /** Concorrência 1 (D-4): um turno por vez. */
  consume(handler: TurnJobHandler): void;
  isAvailable(): boolean;
  close(): Promise<void>;
}
