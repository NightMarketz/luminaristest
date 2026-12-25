import prisma from '../../../../../lib/prisma';
import type { BrProductFiscalProfile, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import type { BrProductFiscalProfileData, IBrProductFiscalProfileRepository, ProductFiscalProfileComBr } from './IBrProductFiscalProfileRepository';

/** Prisma-backed `br_product_fiscal_profiles` (EN-21) — escopo sempre pelo registro do centro. */
export class BrProductFiscalProfileRepository implements IBrProductFiscalProfileRepository {
  public async findByProductRef(scope: AccountingScope, productRef: string, tx?: Prisma.TransactionClient): Promise<ProductFiscalProfileComBr | null> {
    return (tx ?? prisma).productFiscalProfile.findFirst({
      where: { userId: scope.ownerUserId, productRef, deletedAt: null },
      select: { id: true, productRef: true, br: true },
    });
  }

  public async upsert(scope: AccountingScope, productFiscalProfileId: string, data: BrProductFiscalProfileData, tx: Prisma.TransactionClient): Promise<BrProductFiscalProfile> {
    return tx.brProductFiscalProfile.upsert({
      where: { productFiscalProfileId },
      create: { productFiscalProfileId, createdById: scope.actorUserId, updatedById: scope.actorUserId, ...data },
      update: { updatedById: scope.actorUserId, ...data },
    });
  }

  public async runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}
