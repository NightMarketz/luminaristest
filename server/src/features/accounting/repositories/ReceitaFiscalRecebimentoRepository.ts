import prisma from '../../../lib/prisma';
import type { Prisma, ReceitaFiscalRecebimento } from 'generated/prisma';
import { accountingScopeWhere } from '../../platform/public/accountingScope';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IReceitaFiscalRecebimentoRepository, ReceitaFiscalRecebimentoData } from './IReceitaFiscalRecebimentoRepository';

/** Repositório Prisma dos recebimentos de venda do regime de caixa (X14-CAIXA PR-1). Zero regra de negócio. */
export class ReceitaFiscalRecebimentoRepository implements IReceitaFiscalRecebimentoRepository {
  public async createIfAbsent(scope: AccountingScope, data: ReceitaFiscalRecebimentoData): Promise<boolean> {
    const w = accountingScopeWhere(scope);
    const key = { userId_unitId_saleId_origem: { ...w, saleId: data.saleId, origem: data.origem } };
    const antes = await prisma.receitaFiscalRecebimento.findUnique({ where: key, select: { id: true } });
    if (antes) return false;
    // upsert com update vazio: duas gravações concorrentes caem na @@unique sem P2002 e sem mudar a 1ª linha.
    await prisma.receitaFiscalRecebimento.upsert({ where: key, create: { ...w, ...data }, update: {} });
    return true;
  }

  public async findBySale(scope: AccountingScope, saleId: string): Promise<ReceitaFiscalRecebimento[]> {
    return prisma.receitaFiscalRecebimento.findMany({ where: { ...accountingScopeWhere(scope), saleId }, orderBy: { origem: 'asc' } });
  }

  public async markReverted(scope: AccountingScope, saleId: string, diaEstorno: string): Promise<number> {
    const r = await prisma.receitaFiscalRecebimento.updateMany({
      where: { ...accountingScopeWhere(scope), saleId, status: 'ACTIVE' },
      data: { status: 'REVERTED', diaEstorno },
    });
    return r.count;
  }

  public async markAnnulled(scope: AccountingScope, saleId: string, diaDevolucao: string): Promise<number> {
    const r = await prisma.receitaFiscalRecebimento.updateMany({
      where: { ...accountingScopeWhere(scope), saleId, status: 'ACTIVE', origem: 'SALE_SETTLED', dia: { gt: diaDevolucao } },
      data: { status: 'ANNULLED', diaEstorno: diaDevolucao },
    });
    return r.count;
  }

  public async findByCompetenciaCaixa(scope: AccountingScope, competencia: string, tx?: Prisma.TransactionClient): Promise<ReceitaFiscalRecebimento[]> {
    return (tx ?? prisma).receitaFiscalRecebimento.findMany({
      where: { ...accountingScopeWhere(scope), competenciaCaixa: competencia, status: { in: ['ACTIVE', 'REVERTED'] } },
      orderBy: [{ dia: 'asc' }, { saleId: 'asc' }],
    });
  }

  public async findEstornadosNoMes(scope: AccountingScope, competencia: string, tx?: Prisma.TransactionClient): Promise<ReceitaFiscalRecebimento[]> {
    return (tx ?? prisma).receitaFiscalRecebimento.findMany({
      where: { ...accountingScopeWhere(scope), status: 'REVERTED', diaEstorno: { startsWith: `${competencia}-` } },
      orderBy: [{ diaEstorno: 'asc' }, { saleId: 'asc' }],
    });
  }

  public async findBySales(scope: AccountingScope, saleIds: readonly string[], tx?: Prisma.TransactionClient): Promise<ReceitaFiscalRecebimento[]> {
    if (saleIds.length === 0) return [];
    return (tx ?? prisma).receitaFiscalRecebimento.findMany({
      where: { ...accountingScopeWhere(scope), saleId: { in: [...saleIds] } },
      orderBy: [{ saleId: 'asc' }, { dia: 'asc' }],
    });
  }
}
