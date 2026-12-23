import { NotFoundError } from '../../../lib/errors';
import { UnrecoverableTurnError } from '../ports/TurnQueue';
import type { IAgentTurnRepository } from '../repositories/IAgentTurnRepository';
import { describeFailure, type TeammateRunner } from './TeammateRunner';
import type { TeammateTurnLimits } from './TeammateTurnLimits';

/**
 * O que a fila faz com um turno (BE-INCR-TEAMMATES PR-4, item 21): decidir se ainda roda, rodar pelo `TeammateRunner` e
 * fechar o que o `failed` final deixou aberto. Nada que sai daqui carrega mensagem de dependência: só código, classe e
 * etapa, porque a fila grava o texto do erro.
 */
export class TeammateTurnExecutor {
  constructor(
    private readonly turns: Pick<IAgentTurnRepository, 'findById' | 'failOpen' | 'runTransaction'>,
    private readonly runner: Pick<TeammateRunner, 'runTurn'>,
    private readonly limits: Pick<TeammateTurnLimits, 'admit'>,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(turnId: string, attempt: { finalAttempt: boolean }): Promise<string> {
    const turn = await this.turns.findById(turnId);
    if (!turn) throw new UnrecoverableTurnError('TURNO_INEXISTENTE');
    // Entrega de um turno já em curso (processo caiu no meio): não roda de novo, para não repetir proposta.
    if (turn.status === 'RUNNING') throw new UnrecoverableTurnError('TURNO_INTERROMPIDO');
    if (turn.status !== 'PENDING') return 'SKIPPED';

    let outcome;
    try {
      // Item 23: estourou o limite, nada roda.
      if (!(await this.limits.admit(turn))) return 'PAUSED';
      outcome = await this.runner.runTurn(turnId, attempt);
    } catch (error) {
      if (error instanceof NotFoundError) throw new UnrecoverableTurnError('TURNO_INEXISTENTE');
      throw new Error(describeFailure(error, 'worker'));
    }
    if (outcome.status === 'FAILED') throw new UnrecoverableTurnError(outcome.error);
    return outcome.status;
  }

  async fail(turnId: string, error: string): Promise<void> {
    await this.turns.runTransaction((tx) => this.turns.failOpen(turnId, { error, finishedAt: this.clock() }, tx));
  }
}
