import prisma from '../../../lib/prisma';
import type { IComplianceFactRepository } from './IComplianceFactRepository';

/** Uma consulta por origem, na ordem do mais comum; para na primeira que achar. */
export class ComplianceFactRepository implements IComplianceFactRepository {
  public async hasFactsSince(ownerUserId: string, year: number, since: Date, platformActorId: string): Promise<boolean> {
    const userId = ownerUserId;
    const changed = { userId, updatedAt: { gt: since } };
    const ofYear = { startsWith: `${year}-` };
    const select = { id: true };
    const sources = [
      // O estorno muda o original (`updatedAt`); o lançamento sem autor conta como de pessoa.
      () => prisma.journalEntry.findFirst({
        where: { ...changed, date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) }, OR: [{ createdById: null }, { createdById: { not: platformActorId } }] },
        select,
      }),
      () => prisma.taxWithholding.findFirst({ where: { ...changed, competencia: ofYear }, select }),
      () => prisma.profitDistributionEvent.findFirst({ where: { ...changed, competencia: ofYear }, select }),
      () => prisma.interestOnEquityCalculation.findFirst({ where: { ...changed, dataCredito: ofYear }, select }),
      () => prisma.fiscalDocument.findFirst({ where: { ...changed, dCompet: ofYear }, select }),
      () => prisma.taxAssessment.findFirst({ where: { userId, anoCalendario: year, createdAt: { gt: since }, confirmedById: { not: platformActorId } }, select }),
      () => prisma.simplesApuracao.findFirst({ where: { userId, competencia: ofYear, createdAt: { gt: since } }, select }),
      () => prisma.accountingPeriod.findFirst({ where: { ...changed, year }, select }),
      () => prisma.companyFiscalProfile.findFirst({ where: { ...changed, anoCalendario: year }, select }),
    ];
    for (const find of sources) if (await find()) return true;
    return false;
  }
}
