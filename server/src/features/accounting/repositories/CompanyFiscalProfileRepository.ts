import prisma from '../../../lib/prisma';
import type { CompanyFiscalProfile, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { CompanyFiscalProfileData, ICompanyFiscalProfileRepository } from './ICompanyFiscalProfileRepository';

/** Prisma-backed `company_fiscal_profiles` (X13). Soft-delete; o upsert REVIVE a linha apagada (mesma @@unique). */
export class CompanyFiscalProfileRepository implements ICompanyFiscalProfileRepository {
  private db(tx?: Prisma.TransactionClient) {
    return tx ?? prisma;
  }

  public async findByYear(scope: Pick<AccountingScope, 'ownerUserId'>, ano: number, tx?: Prisma.TransactionClient): Promise<CompanyFiscalProfile | null> {
    return this.db(tx).companyFiscalProfile.findFirst({ where: { userId: scope.ownerUserId, anoCalendario: ano, deletedAt: null } });
  }

  public async findOwnerIdsByYear(ano: number): Promise<string[]> {
    const rows = await prisma.companyFiscalProfile.findMany({ where: { anoCalendario: ano, deletedAt: null }, select: { userId: true }, orderBy: { userId: 'asc' } });
    return rows.map((r) => r.userId);
  }

  public async findLatestUpToYear(scope: AccountingScope, ano: number, tx?: Prisma.TransactionClient): Promise<CompanyFiscalProfile | null> {
    return this.db(tx).companyFiscalProfile.findFirst({
      where: { userId: scope.ownerUserId, anoCalendario: { lte: ano }, deletedAt: null },
      orderBy: { anoCalendario: 'desc' },
    });
  }

  public async upsert(scope: AccountingScope, ano: number, data: CompanyFiscalProfileData, tx?: Prisma.TransactionClient): Promise<CompanyFiscalProfile> {
    const userId = scope.ownerUserId;
    return this.db(tx).companyFiscalProfile.upsert({
      where: { userId_anoCalendario: { userId, anoCalendario: ano } },
      create: { userId, anoCalendario: ano, createdById: scope.actorUserId, updatedById: scope.actorUserId, ...data },
      update: { updatedById: scope.actorUserId, deletedAt: null, ...data },
    });
  }

  public async softDelete(scope: AccountingScope, ano: number, tx?: Prisma.TransactionClient): Promise<number> {
    const r = await this.db(tx).companyFiscalProfile.updateMany({
      where: { userId: scope.ownerUserId, anoCalendario: ano, deletedAt: null },
      data: { deletedAt: new Date(), updatedById: scope.actorUserId },
    });
    return r.count;
  }

  public async setEcfTransmitida(scope: AccountingScope, ano: number, recibo: string, travadoEm: Date, tx?: Prisma.TransactionClient): Promise<CompanyFiscalProfile> {
    return this.db(tx).companyFiscalProfile.update({
      where: { userId_anoCalendario: { userId: scope.ownerUserId, anoCalendario: ano } },
      data: { ecfRecibo: recibo, regimeTravadoEm: travadoEm, updatedById: scope.actorUserId },
    });
  }

  public async travarFormaApuracao(scope: AccountingScope, ano: number, em: Date, tx: Prisma.TransactionClient): Promise<number> {
    const r = await tx.companyFiscalProfile.updateMany({
      where: { userId: scope.ownerUserId, anoCalendario: ano, deletedAt: null, formaApuracaoTravadaEm: null },
      data: { formaApuracaoTravadaEm: em, updatedById: scope.actorUserId },
    });
    return r.count;
  }

  public async runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}
