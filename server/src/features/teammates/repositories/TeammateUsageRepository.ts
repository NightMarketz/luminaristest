import prisma from '../../../lib/prisma';

/**
 * A janela do limite é a data em que o turno RODOU (`startedAt`, gravado no `claim`; no turno retomado vale a última
 * execução), não a de criação: turno que espera na fila e roda depois da virada conta no dia e no mês em que rodou. Linha
 * sem `startedAt` (anterior à coluna) continua valendo pela criação, para não sair da conta.
 */
const ranSince = (since: Date) => ({ OR: [{ startedAt: { gte: since } }, { startedAt: null, createdAt: { gte: since } }] });

export interface ITeammateUsageRepository {
  /** Turnos do teammate que chegaram a rodar desde `since`. */
  countTurnsRun(userId: string, teammateId: string, since: Date): Promise<number>;
  findCredential(credentialId: string): Promise<{ userId: string; provider: string } | null>;
  sumTurnTokens(userId: string, provider: string, since: Date): Promise<number>;
  /** Parcela `DocumentAiUsage` (RAG-DOCUMENTOS): zero enquanto a tabela não existir. */
  sumDocumentTokens(userId: string, credentialId: string, since: Date): Promise<number>;
}

/** Leituras de consumo dos limites (BE-INCR-TEAMMATES PR-4, item 23). Zero regra de negócio. */
export class TeammateUsageRepository implements ITeammateUsageRepository {
  public async countTurnsRun(userId: string, teammateId: string, since: Date): Promise<number> {
    return prisma.agentTurn.count({
      where: { userId, teammateId, ...ranSince(since), attempts: { gt: 0 }, status: { in: ['RUNNING', 'DONE', 'FAILED'] } },
    });
  }

  public async findCredential(credentialId: string): Promise<{ userId: string; provider: string } | null> {
    return prisma.llmCredential.findUnique({ where: { id: credentialId }, select: { userId: true, provider: true } });
  }

  public async sumTurnTokens(userId: string, provider: string, since: Date): Promise<number> {
    const { _sum } = await prisma.agentTurn.aggregate({
      where: { userId, provider, ...ranSince(since) },
      _sum: { promptTokens: true, completionTokens: true },
    });
    return (_sum.promptTokens ?? 0) + (_sum.completionTokens ?? 0);
  }

  public async sumDocumentTokens(userId: string, credentialId: string, since: Date): Promise<number> {
    const table = await prisma.$queryRaw<unknown[]>`SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = 'DocumentAiUsage'`;
    if (table.length === 0) return 0;
    // `createdAt` vem como inteiro (ms) quando o Prisma grava e como texto quando é o default do SQLite.
    const [row] = await prisma.$queryRaw<{ total: bigint | number | null }[]>`
      SELECT SUM("promptTokens" + "completionTokens") AS total FROM "DocumentAiUsage"
      WHERE "userId" = ${userId} AND "credentialId" = ${credentialId}
        AND CASE typeof("createdAt") WHEN 'integer' THEN "createdAt" >= ${since.getTime()}
            ELSE datetime("createdAt") >= datetime(${since.toISOString()}) END`;
    return Number(row?.total ?? 0);
  }
}
