import type { BrProductFiscalProfile, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../../../platform/public/accountingScope.types';

export interface BrProductFiscalProfileData {
  cAtivSN: string | null;
}

/** O registro do centro (só o que a borda usa) com o satélite, quando existe. */
export interface ProductFiscalProfileComBr {
  id: string;
  productRef: string;
  br: BrProductFiscalProfile | null;
}

/**
 * Único lugar com `prisma.brProductFiscalProfile.*`. O satélite não repete dono nem exclusão: os dois vêm do
 * `ProductFiscalProfile` (dono = `scope.ownerUserId`, `deletedAt: null`), e a linha some com ele (FK Cascade).
 */
export interface IBrProductFiscalProfileRepository {
  findByProductRef(scope: AccountingScope, productRef: string, tx?: Prisma.TransactionClient): Promise<ProductFiscalProfileComBr | null>;
  /** `productFiscalProfileId` vem de `findByProductRef` na MESMA tx: é ele que prova o dono. */
  upsert(scope: AccountingScope, productFiscalProfileId: string, data: BrProductFiscalProfileData, tx: Prisma.TransactionClient): Promise<BrProductFiscalProfile>;
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
