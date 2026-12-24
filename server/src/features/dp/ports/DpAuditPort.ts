import type { Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';

/** O que o DP usa da trilha; quem atende é o `AuditService` (composição na factory). */
export interface DpAuditPort {
  append(
    tx: Prisma.TransactionClient,
    scope: AccountingScope,
    input: {
      actorUserId: string;
      eventType: string;
      targetType: string;
      targetId: string;
      payload: Record<string, string | null>;
    },
  ): Promise<void>;
}
