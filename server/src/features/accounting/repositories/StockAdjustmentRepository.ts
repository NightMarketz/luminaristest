import prisma from '../../../lib/prisma';
import type { Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';
import { centsFromDb } from '../../platform/public/money';
import { COVERING_ADJUSTMENT_STATUSES } from '../models/StockAdjustment.model';
import type { CreateStockAdjustmentData, IStockAdjustmentRepository, StockAdjustmentWithLines } from './IStockAdjustmentRepository';

const withLines = { lines: { orderBy: { productRef: 'asc' } } } as const;

/** Prisma-backed stock adjustment document (see the contract). No business rule here. */
export class StockAdjustmentRepository implements IStockAdjustmentRepository {
  public async create(scope: AccountingScope, data: CreateStockAdjustmentData, tx: Prisma.TransactionClient): Promise<StockAdjustmentWithLines> {
    const { lines, ...header } = data;
    return tx.stockAdjustment.create({
      data: { ...accountingScopeWhere(scope), createdById: scope.actorUserId, ...header, lines: { create: lines } },
      include: withLines,
    });
  }

  public async findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<StockAdjustmentWithLines | null> {
    return (tx ?? prisma).stockAdjustment.findFirst({ where: { ...accountingScopeWhere(scope), id, deletedAt: null }, include: withLines });
  }

  /** Without the `deletedAt` filter on purpose: the unique index covers soft-deleted rows, so the key stays taken. */
  public async findByClientKey(scope: AccountingScope, clientKey: string, tx?: Prisma.TransactionClient): Promise<StockAdjustmentWithLines | null> {
    return (tx ?? prisma).stockAdjustment.findFirst({ where: { ...accountingScopeWhere(scope), clientKey }, include: withLines });
  }

  public async sumCoveredCents(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<number> {
    const { _sum } = await (tx ?? prisma).stockAdjustment.aggregate({
      where: { ...accountingScopeWhere(scope), status: { in: [...COVERING_ADJUSTMENT_STATUSES] }, deletedAt: null },
      _sum: { coveredCents: true },
    });
    return centsFromDb(_sum.coveredCents ?? 0n);
  }

  public async setCoverage(
    scope: AccountingScope,
    id: string,
    coverage: { coveredCents: number; postCents: number },
    tx: Prisma.TransactionClient,
  ): Promise<StockAdjustmentWithLines> {
    return tx.stockAdjustment.update({ where: { id, ...accountingScopeWhere(scope) }, data: coverage, include: withLines });
  }

  public async runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn, { maxWait: 10_000, timeout: 30_000 });
  }
}
