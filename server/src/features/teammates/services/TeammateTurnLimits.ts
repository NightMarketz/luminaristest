import type { Prisma } from 'generated/prisma';
import type { LlmProviderId } from '../../../lib/llm/LlmProvider';
import { ProposalPayloadSchema } from '../dtos/TeammatesDto';
import type { LimitProposalStore } from '../ports/LimitProposalStore';
import type { IAgentTurn } from '../models/AgentTurn.model';
import type { IAgentTurnRepository, ITurnContextRepository } from '../repositories/IAgentTurnRepository';
import type { ILlmCredentialRepository } from '../repositories/ILlmCredentialRepository';
import type { ITeammateRepository } from '../repositories/ITeammateRepository';
import type { ITeammateUsageRepository } from '../repositories/TeammateUsageRepository';
import { startOfDay, type LlmBudgetService } from './LlmBudgetService';

export type TurnLimit = 'DAILY_TURNS' | 'MONTHLY_TOKENS' | 'HOPS';

/** Teto de saltos por thread. O BRIEF deixa o valor para quem implementa a feature; 4 não foi medido. */
export const DEFAULT_MAX_HOPS = 4;
export const resolveMaxHops = (env: NodeJS.ProcessEnv = process.env): number => {
  const value = Number(env.TEAMMATE_MAX_HOPS);
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_MAX_HOPS;
};

const LABEL: Record<TurnLimit, string> = {
  DAILY_TURNS: 'Limite de turnos do dia atingido',
  MONTHLY_TOKENS: 'Orçamento mensal de tokens atingido',
  HOPS: 'Limite de saltos da conversa atingido',
};

type Target = { teammateId: string } | { threadId: string };
type LimitPayload = { kind: 'LIMITE_ATINGIDO'; limit: TurnLimit; teammateId?: string; threadId?: string };

/**
 * Limites do turno (BE-INCR-TEAMMATES PR-4, item 23; F-TM-10 a), conferidos antes de rodar. Estourou: o turno vai a
 * `PAUSED`, o teammate (ou a thread) fica parado e uma proposta `LIMITE_ATINGIDO` vai à caixa do dono. Só a
 * confirmação dela retoma (L-PR7-2). Teammate parado é `status = PAUSED`; thread parada é a proposta de saltos mais
 * recente dela ainda não executada (a thread não tem coluna de estado).
 */
export class TeammateTurnLimits {
  constructor(
    private readonly turns: Pick<IAgentTurnRepository, 'pause' | 'runTransaction'>,
    private readonly teammates: Pick<ITeammateRepository, 'findLiveById' | 'setStatus'>,
    private readonly context: Pick<ITurnContextRepository, 'findChannelMessage'>,
    private readonly credentials: Pick<ILlmCredentialRepository, 'listLive'>,
    private readonly usage: Pick<ITeammateUsageRepository, 'countTurnsRun'>,
    private readonly budget: Pick<LlmBudgetService, 'usedThisMonth'>,
    private readonly proposals: LimitProposalStore,
    private readonly options: { maxHops: number; proposalTtlMs: number },
    private readonly clock: () => Date = () => new Date(),
  ) {}

  /** `true`: pode rodar. `false`: o turno já saiu como `PAUSED`. */
  async admit(turn: IAgentTurn): Promise<boolean> {
    const teammate = await this.teammates.findLiveById(turn.userId, turn.teammateId);
    if (!teammate) return true; // o runner fecha o turno com o erro próprio

    if (teammate.status === 'PAUSED') {
      const last = (await this.history(turn.userId)).find((p) => p.teammateId === teammate.id);
      return this.stop(turn, last?.limit ?? 'DAILY_TURNS', { teammateId: teammate.id }, teammate.name);
    }

    const threadId = await this.threadOf(turn);
    if (threadId) {
      const last = (await this.history(turn.userId)).find((p) => p.limit === 'HOPS' && p.threadId === threadId);
      if ((last && last.status !== 'EXECUTED') || turn.hop > this.options.maxHops) {
        return this.stop(turn, 'HOPS', { threadId }, teammate.name);
      }
    }

    const ran = await this.usage.countTurnsRun(turn.userId, teammate.id, startOfDay(this.clock()));
    if (ran >= teammate.dailyTurnLimit) return this.stop(turn, 'DAILY_TURNS', { teammateId: teammate.id }, teammate.name);
    if (!(await this.withinBudget(turn.userId, teammate.provider))) {
      return this.stop(turn, 'MONTHLY_TOKENS', { teammateId: teammate.id }, teammate.name);
    }
    return true;
  }

  /** Sem credencial ou sem teto definido não há o que estourar. Usado também antes de chamar o provedor de reserva. */
  async withinBudget(userId: string, provider: LlmProviderId): Promise<boolean> {
    const credential = (await this.credentials.listLive(userId)).find((c) => c.provider === provider);
    if (!credential || credential.monthlyTokenBudget === null) return true;
    return (await this.budget.usedThisMonth(credential.id)) < credential.monthlyTokenBudget;
  }

  private async threadOf(turn: IAgentTurn): Promise<string | null> {
    if (!turn.channelMessageId) return null;
    const message = await this.context.findChannelMessage(turn.userId, turn.channelMessageId);
    return message ? (message.threadId ?? message.id) : null;
  }

  /** Propostas de limite do dono, da mais nova para a mais antiga. */
  private async history(userId: string) {
    const rows = await this.proposals.listByKind(userId, 'LIMITE_ATINGIDO');
    return rows.map((row) => ({ ...(row.payload as LimitPayload), status: row.status, expiresAt: row.expiresAt }));
  }

  private async stop(turn: IAgentTurn, limit: TurnLimit, target: Target, teammateName: string): Promise<false> {
    await this.ensureProposal(turn, limit, target, teammateName);
    await this.turns.runTransaction(async (tx: Prisma.TransactionClient) => {
      if ('teammateId' in target) await this.teammates.setStatus(turn.userId, target.teammateId, 'PAUSED', tx);
      await this.turns.pause(turn.id, { error: `LIMITE_ATINGIDO: ${limit}`, finishedAt: this.clock() }, tx);
    });
    return false;
  }

  /** Uma pendente por teammate ou thread; recusada ou vencida, a próxima tentativa de turno recria. */
  private async ensureProposal(turn: IAgentTurn, limit: TurnLimit, target: Target, teammateName: string): Promise<void> {
    const now = this.clock();
    const open = (await this.history(turn.userId)).some(
      (p) =>
        p.status === 'PENDING' &&
        (p.expiresAt === null || p.expiresAt > now) &&
        ('teammateId' in target ? p.teammateId === target.teammateId : p.threadId === target.threadId),
    );
    if (open) return;
    const payload = ProposalPayloadSchema.parse({ kind: 'LIMITE_ATINGIDO', limit, ...target });
    await this.proposals.create({
      userId: turn.userId,
      // Colunas da proposta de linha de tabela, obrigatórias no modelo; aqui só rotulam.
      action: 'LIMITE_ATINGIDO',
      tableId: '',
      tableName: teammateName,
      tableLabel: LABEL[limit],
      status: 'PENDING',
      data: payload as Prisma.JsonValue,
      kind: 'LIMITE_ATINGIDO',
      payload: payload as Prisma.JsonValue,
      teammateId: turn.teammateId,
      channelMessageId: turn.channelMessageId,
      expiresAt: new Date(now.getTime() + this.options.proposalTtlMs),
    });
  }
}

