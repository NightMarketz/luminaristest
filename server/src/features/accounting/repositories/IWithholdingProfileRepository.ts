import type { Prisma, WithholdingProfile } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

/**
 * O que se grava num perfil: a linha sem chave, escopo e metadados. O tipo é do contrato (BE-INCR-PAIS-NA-BORDA-F6-W3, item 2):
 * as regras do perfil moram em `paises/br`, e o repositório do centro não importa a borda.
 */
export type WithholdingProfileData = Omit<
  WithholdingProfile,
  'id' | 'userId' | 'unitId' | 'counterpartyId' | 'createdById' | 'updatedById' | 'createdAt' | 'updatedAt' | 'deletedAt'
>;

/**
 * BE-INCR-RETENCOES-FONTE PR-1 (item 6) — único lugar com `prisma.withholdingProfile.*`. Tenancy em dois níveis
 * (`ownerUserId` + `unitId`): id de outro escopo devolve `null` (→ 404). Soft-delete; linha viva = `deletedAt: null`. O seam de
 * tx é do repositório (`runInTransaction`), com o `tx` propagado a cada leitura do gate (memória authoritative-gate-inside-tx).
 */
export interface IWithholdingProfileRepository {
  list(scope: AccountingScope, counterpartyId?: string, tx?: Prisma.TransactionClient): Promise<WithholdingProfile[]>;
  findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<WithholdingProfile | null>;
  /** Vigências vivas do mesmo par (contraparte, natureza) — o gate de sobreposição roda sobre elas, dentro da tx. */
  listByCounterpartyAndNatureza(scope: AccountingScope, counterpartyId: string, naturezaServico: string, tx?: Prisma.TransactionClient): Promise<WithholdingProfile[]>;
  create(scope: AccountingScope, counterpartyId: string, data: WithholdingProfileData, tx?: Prisma.TransactionClient): Promise<WithholdingProfile>;
  update(scope: AccountingScope, id: string, data: WithholdingProfileData, tx?: Prisma.TransactionClient): Promise<WithholdingProfile>;
  softDelete(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<WithholdingProfile>;
  runInTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
