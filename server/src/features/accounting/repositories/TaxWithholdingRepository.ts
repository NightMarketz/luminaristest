import prisma from '../../../lib/prisma';
import type { Prisma, TaxWithholding } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';
import { AR_RECEIPT_SOURCE_TYPE } from '../models/Receivable.model';
import type { WithholdingLineForReinf } from '../dtos/WithholdingDto';
import { toWithholdingLineForReinf, type TaxWithholdingComOrigem } from '../models/withholdingView';
import type { CreateTaxWithholdingData, ITaxWithholdingRepository, TaxWithholdingSofrida } from './ITaxWithholdingRepository';

/** Prisma-backed `tax_withholdings` (RETENCOES-FONTE PR-2, item 13) + a porta de leitura da Reinf (§5.4). */
export class TaxWithholdingRepository implements ITaxWithholdingRepository {
  private db(tx?: Prisma.TransactionClient) {
    return tx ?? prisma;
  }

  public async create(scope: AccountingScope, data: CreateTaxWithholdingData, tx: Prisma.TransactionClient): Promise<TaxWithholding> {
    return tx.taxWithholding.create({ data: { ...accountingScopeWhere(scope), ...data, status: 'ACTIVE' } });
  }

  public async findActiveByTitle(scope: AccountingScope, titleType: 'PAYABLE' | 'RECEIVABLE', titleId: string, tx?: Prisma.TransactionClient): Promise<TaxWithholding[]> {
    return this.db(tx).taxWithholding.findMany({ where: { ...accountingScopeWhere(scope), titleType, titleId, status: 'ACTIVE' }, orderBy: { createdAt: 'asc' } });
  }

  public async findBySettlement(scope: AccountingScope, settlementId: string, tx?: Prisma.TransactionClient): Promise<TaxWithholding | null> {
    return this.db(tx).taxWithholding.findFirst({ where: { ...accountingScopeWhere(scope), settlementId } });
  }

  public async findActiveByOriginSettlement(scope: AccountingScope, originSettlementId: string, tx?: Prisma.TransactionClient): Promise<TaxWithholding[]> {
    return this.db(tx).taxWithholding.findMany({ where: { ...accountingScopeWhere(scope), originSettlementId, status: 'ACTIVE' } });
  }

  public async somaIrrfDoMes(scope: AccountingScope, counterpartyId: string, competencia: string, tx?: Prisma.TransactionClient): Promise<{ rendimentoCents: bigint; retidoCents: bigint }> {
    const r = await this.db(tx).taxWithholding.aggregate({
      where: { ...accountingScopeWhere(scope), counterpartyId, competencia, tributo: 'IRRF', direction: 'MADE', status: 'ACTIVE' },
      _sum: { brutoCents: true, amountCents: true },
    });
    return { rendimentoCents: r._sum.brutoCents ?? 0n, retidoCents: r._sum.amountCents ?? 0n };
  }

  public async markReversed(scope: AccountingScope, ids: readonly string[], tx: Prisma.TransactionClient): Promise<number> {
    if (ids.length === 0) return 0;
    const r = await tx.taxWithholding.updateMany({ where: { ...accountingScopeWhere(scope), id: { in: [...ids] }, status: 'ACTIVE' }, data: { status: 'REVERSED' } });
    return r.count;
  }

  public async setEntryId(scope: AccountingScope, id: string, entryId: string, tx?: Prisma.TransactionClient): Promise<void> {
    await this.db(tx).taxWithholding.updateMany({ where: { ...accountingScopeWhere(scope), id }, data: { entryId } });
  }

  public async repointTaxPayable(scope: AccountingScope, fromPayableId: string, toPayableId: string, tx: Prisma.TransactionClient, competencia?: string): Promise<number> {
    const r = await tx.taxWithholding.updateMany({ where: { ...accountingScopeWhere(scope), taxPayableId: fromPayableId, status: 'ACTIVE', ...(competencia ? { competencia } : {}) }, data: { taxPayableId: toPayableId } });
    return r.count;
  }

  public async somaDaCompetencia(scope: AccountingScope, codigoReceita: string, competencia: string, tx: Prisma.TransactionClient, taxPayableId?: string): Promise<bigint> {
    const r = await tx.taxWithholding.aggregate({
      where: { ...accountingScopeWhere(scope), codigoReceita, competencia, direction: 'MADE', status: 'ACTIVE', ...(taxPayableId ? { taxPayableId } : {}) },
      _sum: { amountCents: true },
    });
    return r._sum.amountCents ?? 0n;
  }

  public async findMadeWithOrigin(scope: AccountingScope, competencia: string): Promise<TaxWithholdingComOrigem[]> {
    return this.madeWithOrigin(accountingScopeWhere(scope), competencia);
  }

  public async findSufferedByCompetencia(scope: AccountingScope, competencia: string): Promise<TaxWithholdingSofrida[]> {
    const tenancy = accountingScopeWhere(scope);
    const [ano, mes] = competencia.split('-').map(Number);
    const orderBy = [{ dataFatoGerador: 'asc' as const }, { createdAt: 'asc' as const }];
    const [doMes, estornosDoMes] = await Promise.all([
      prisma.taxWithholding.findMany({ where: { ...tenancy, competencia, direction: 'SUFFERED' }, orderBy }),
      // A data do estorno só existe no razão: o lançamento da baixa aponta para o lançamento que o estornou.
      prisma.journalEntry.findMany({
        where: { ...tenancy, sourceType: AR_RECEIPT_SOURCE_TYPE, reversedBy: { is: { date: { gte: new Date(Date.UTC(ano, mes - 1, 1)), lt: new Date(Date.UTC(ano, mes, 1)) } } } },
        select: { sourceId: true, reversedBy: { select: { date: true } } },
      }),
    ]);
    const estornoEm = new Map(estornosDoMes.map((e) => [e.sourceId, e.reversedBy!.date.toISOString().slice(0, 10)]));
    const [estornadas, lancadas] = await Promise.all([
      prisma.taxWithholding.findMany({ where: { ...tenancy, direction: 'SUFFERED', settlementId: { in: estornosDoMes.map((e) => e.sourceId!) } }, orderBy }),
      prisma.journalEntry.findMany({
        where: { ...tenancy, sourceType: AR_RECEIPT_SOURCE_TYPE, sourceId: { in: doMes.filter((r) => r.status !== 'ACTIVE').map((r) => r.settlementId!) } },
        select: { sourceId: true },
      }),
    ]);
    // REVERSED sem lançamento = o recebimento falhou antes do razão: nunca valeu, fica fora.
    const noRazao = new Set(lancadas.map((e) => e.sourceId));
    const rows = [
      ...doMes.filter((r) => r.status === 'ACTIVE' || noRazao.has(r.settlementId)).map((r) => ({ ...r, estorno: null })),
      ...estornadas.map((r) => ({ ...r, estorno: estornoEm.get(r.settlementId) ?? null })),
    ];
    if (rows.length === 0) return [];
    const [clientes, titulos] = await Promise.all([
      prisma.counterparty.findMany({ where: { ...tenancy, id: { in: [...new Set(rows.map((r) => r.counterpartyId))] } }, select: { id: true, name: true } }),
      prisma.receivable.findMany({ where: { ...tenancy, id: { in: [...new Set(rows.map((r) => r.titleId))] } }, select: { id: true, documentNumber: true } }),
    ]);
    const nome = new Map(clientes.map((c) => [c.id, c.name]));
    const numero = new Map(titulos.map((t) => [t.id, t.documentNumber]));
    return rows.map((r) => ({ ...r, cliente: nome.get(r.counterpartyId) ?? '', titulo: numero.get(r.titleId) ?? null }));
  }

  /** `tenancy` = `{ userId, unitId }` (a unidade) ou `{ userId }` (a PJ inteira, porta da Reinf). */
  private async madeWithOrigin(tenancy: { userId: string; unitId?: string }, competencia: string): Promise<TaxWithholdingComOrigem[]> {
    const rows = await prisma.taxWithholding.findMany({
      where: { ...tenancy, competencia, direction: 'MADE', status: 'ACTIVE' },
      orderBy: [{ dataFatoGerador: 'asc' }, { createdAt: 'asc' }],
    });
    if (rows.length === 0) return [];
    const cps = await prisma.counterparty.findMany({
      where: { ...tenancy, id: { in: [...new Set(rows.map((r) => r.counterpartyId))] } },
      select: { id: true, name: true, taxId: true, regimeTributario: true },
    });
    const titulos = await prisma.payable.findMany({
      where: { ...tenancy, id: { in: [...new Set(rows.map((r) => r.titleId))] } },
      select: { id: true, documentNumber: true, issueDate: true },
    });
    const perfis = await prisma.withholdingProfile.findMany({
      where: { ...tenancy, counterpartyId: { in: cps.map((c) => c.id) }, deletedAt: null },
      select: { counterpartyId: true, naturezaServico: true, vigenteDesde: true, vigenteAte: true, inssTpServico: true, inssCprb: true },
    });
    const cp = new Map(cps.map((c) => [c.id, c]));
    const tit = new Map(titulos.map((t) => [t.id, t]));
    return rows.map((r) => ({
      ...r,
      counterparty: cp.get(r.counterpartyId)!,
      titulo: tit.get(r.titleId)!,
      perfil:
        perfis.find(
          (p) => p.counterpartyId === r.counterpartyId && p.naturezaServico === r.naturezaServico && p.vigenteDesde <= r.dataFatoGerador && (p.vigenteAte === null || r.dataFatoGerador <= p.vigenteAte),
        ) ?? null,
    }));
  }

  public async findMadeForReinf(scope: AccountingScope, competencia: string): Promise<WithholdingLineForReinf[]> {
    return (await this.findMadeWithOrigin(scope, competencia)).map(toWithholdingLineForReinf);
  }

  public async findMadeForReinfDaPj(ownerUserId: string, competencia: string): Promise<WithholdingLineForReinf[]> {
    return (await this.madeWithOrigin({ userId: ownerUserId }, competencia)).map(toWithholdingLineForReinf);
  }

  public async findMadeByTaxPayables(scope: AccountingScope, taxPayableIds: readonly string[]): Promise<TaxWithholding[]> {
    if (taxPayableIds.length === 0) return [];
    return prisma.taxWithholding.findMany({ where: { ...accountingScopeWhere(scope), taxPayableId: { in: [...taxPayableIds] }, direction: 'MADE', status: 'ACTIVE' } });
  }

  public async runInTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}
