/**
 * O que a trilha de auditoria precisa de quem a usa (ADR-PAIS-NA-BORDA §5, fatia F2, itens 10 e 11). A `platform` não importa
 * domínio (`PL1`): os adaptadores moram na contabilidade (`accounting/adapters/AuditAdapters`) e só o `lib/factory.ts` os liga.
 */
import type { AuditEvent, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../models/AccountingScope';
import type { MaskableCounterparty } from '../domain/audit/auditFreeTextMask';

/** Os eventos que a trilha aceita, já somados: cada domínio declara os seus e o `lib/factory.ts` os junta (itens 13 e 14). */
export type { AuditEventCatalog } from '../models/AuditEventCatalog';

/** Abre a transação própria em que o `verifyAuditChain` confere o head. */
export interface AuditUnitOfWork {
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}

/**
 * Nomes de terceiro que a máscara de texto livre troca pelo id. A leitura é na `tx` recebida, a mesma do append (Fork D da
 * BE-INCR-AUDIT-FREETEXT-MASK): o adaptador não abre outra. O id vem junto porque é ele que fica gravado na trilha.
 */
export interface PersonNamesReader {
  listNames(tx: Prisma.TransactionClient, scope: AccountingScope): Promise<ReadonlyArray<MaskableCounterparty>>;
}

/** Quem pode ler e verificar a trilha. */
export interface AuditReadGuard {
  canRead(scope: AccountingScope): boolean;
}

/** Leitura dos eventos de um alvo, para quem mostra a história dele (revisão contábil). Quem chama confere a permissão. */
export interface AuditTrailReader {
  listByTarget(scope: AccountingScope, targetType: string, targetId: string): Promise<AuditEvent[]>;
}
