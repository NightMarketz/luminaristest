import type { Prisma } from 'generated/prisma';

/**
 * O que os limites precisam da caixa de propostas (BE-INCR-TEAMMATES PR-4, item 23). O repositório de propostas é da
 * feature `chat`; a composição (`lib/factory.ts`) entrega o dele, que satisfaz esta porta.
 */
export interface LimitProposalStore {
  /** Propostas do dono de um `kind`, em qualquer status, da mais nova para a mais antiga. */
  listByKind(userId: string, kind: string): Promise<{ status: string; payload: unknown; expiresAt: Date | null }[]>;
  create(data: {
    userId: string;
    action: string;
    tableId: string;
    tableName: string;
    tableLabel: string;
    status: string;
    data: Prisma.JsonValue;
    kind: string;
    payload: Prisma.JsonValue;
    teammateId: string;
    channelMessageId: string | null;
    expiresAt: Date;
  }): Promise<unknown>;
}
