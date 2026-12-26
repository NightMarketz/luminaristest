import prisma from '../../../lib/prisma';
import type { Prisma, StockAdjustment } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';
import { centsFromDb } from '../../platform/public/money';
import type { CoveringAdjustment } from '../domain/openingOverlapPlan';
import {
  ADJUSTMENT_INTENT_STATUSES,
  COVERING_ADJUSTMENT_STATUSES,
  type AdjustmentBlockedReason,
  type StockAdjustmentStatus,
} from '../models/StockAdjustment.model';
import type { AdjustmentLease, CreateStockAdjustmentData, IStockAdjustmentRepository, StockAdjustmentWithLineCount, StockAdjustmentWithLines } from './IStockAdjustmentRepository';

const withLines = { lines: { orderBy: { productRef: 'asc' } } } as const;
/** Nobody holds the possession at `now`: never taken, given back, or past its time. */
const leaseFree = (now: Date): Prisma.StockAdjustmentWhereInput => ({ OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] });
const LEASE_CLEARED = { blockedReason: null, leaseOwner: null, leaseUntil: null } as const;

/**
 * Prisma-backed stock adjustment document (see the contract). No business rule here. The possession and the final status move
 * by conditional `updateMany` (SQLite serializes writers): `count === 1` is the only proof of having won.
 */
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

  public async findManyByClientKeys(scope: AccountingScope, clientKeys: string[]): Promise<StockAdjustment[]> {
    return prisma.stockAdjustment.findMany({ where: { ...accountingScopeWhere(scope), clientKey: { in: clientKeys } } });
  }

  public async findManyByUnit(scope: AccountingScope, { skip, limit }: { skip: number; limit: number }): Promise<{ items: StockAdjustmentWithLineCount[]; total: number }> {
    const where = { ...accountingScopeWhere(scope), deletedAt: null };
    const [items, total] = await Promise.all([
      prisma.stockAdjustment.findMany({ where, include: { _count: { select: { lines: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take: limit }),
      prisma.stockAdjustment.count({ where }),
    ]);
    return { items, total };
  }

  public async sumCoveredCents(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<number> {
    const { _sum } = await (tx ?? prisma).stockAdjustment.aggregate({
      where: { ...accountingScopeWhere(scope), status: { in: [...COVERING_ADJUSTMENT_STATUSES] }, deletedAt: null },
      _sum: { coveredCents: true },
    });
    return centsFromDb(_sum.coveredCents ?? 0n);
  }

  public async findCovering(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<Array<CoveringAdjustment & { blockedReason: string | null }>> {
    const rows = await (tx ?? prisma).stockAdjustment.findMany({
      where: { ...accountingScopeWhere(scope), status: { in: [...COVERING_ADJUSTMENT_STATUSES] }, deletedAt: null },
      select: { id: true, status: true, occurredOn: true, valueCents: true, coveredCents: true, blockedReason: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(({ status, valueCents, coveredCents, ...a }) => ({ ...a, applied: status === 'APPLIED', valueCents: centsFromDb(valueCents), coveredCents: centsFromDb(coveredCents) }));
  }

  public async findUnitsWithApplied(): Promise<Array<{ userId: string; unitId: string }>> {
    const units = await prisma.stockAdjustment.groupBy({ by: ['userId', 'unitId'], where: { status: 'APPLIED', deletedAt: null }, orderBy: [{ userId: 'asc' }, { unitId: 'asc' }] });
    return units.map(({ userId, unitId }) => ({ userId, unitId }));
  }

  public async setBlockedReason(scope: AccountingScope, id: string, blockedReason: AdjustmentBlockedReason | null, tx?: Prisma.TransactionClient): Promise<boolean> {
    return this.updateIn(['APPLIED'], scope, { id }, { blockedReason }, tx);
  }

  public async setCoverage(
    scope: AccountingScope,
    id: string,
    coverage: { coveredCents: number; postCents: number },
    tx: Prisma.TransactionClient,
  ): Promise<StockAdjustmentWithLines> {
    return tx.stockAdjustment.update({ where: { id, ...accountingScopeWhere(scope) }, data: coverage, include: withLines });
  }

  public async claimLease(scope: AccountingScope, id: string, lease: AdjustmentLease, tx?: Prisma.TransactionClient): Promise<boolean> {
    return this.updateIn(ADJUSTMENT_INTENT_STATUSES, scope, { id, ...leaseFree(lease.now) }, { leaseOwner: lease.owner, leaseUntil: lease.until, blockedReason: null }, tx);
  }

  public async changeDate(scope: AccountingScope, id: string, date: { occurredOn: string } | { reversalDate: string }, tx: Prisma.TransactionClient): Promise<boolean> {
    return this.updateIn(ADJUSTMENT_INTENT_STATUSES, scope, { id }, date, tx);
  }

  public async findStalled(now: Date, untouchedSince: Date): Promise<Array<{ id: string; userId: string; unitId: string }>> {
    return prisma.stockAdjustment.findMany({
      where: { status: { in: [...ADJUSTMENT_INTENT_STATUSES] }, deletedAt: null, updatedAt: { lt: untouchedSince }, ...leaseFree(now) },
      select: { id: true, userId: true, unitId: true },
      orderBy: { updatedAt: 'asc' },
    });
  }

  public async startReversal(
    scope: AccountingScope,
    id: string,
    from: Extract<StockAdjustmentStatus, 'APPLIED' | 'APPLYING'>,
    { reversalDate, reversalReason, lease }: { reversalDate: string; reversalReason: string | null; lease: AdjustmentLease },
    tx: Prisma.TransactionClient,
  ): Promise<boolean> {
    const possession = { leaseOwner: lease.owner, leaseUntil: lease.until, blockedReason: null };
    const data = { status: 'REVERSING', reversalDate, reversalReason, reversedById: scope.actorUserId, ...possession };
    return this.updateIn([from], scope, { id, ...leaseFree(lease.now) }, data, tx);
  }

  public async renewLease(scope: AccountingScope, id: string, lease: { owner: string; validPast: Date; until: Date }, tx?: Prisma.TransactionClient): Promise<boolean> {
    return this.updateIn(ADJUSTMENT_INTENT_STATUSES, scope, { id, leaseOwner: lease.owner, leaseUntil: { gt: lease.validPast } }, { leaseUntil: lease.until }, tx);
  }

  public async releaseLease(scope: AccountingScope, id: string, owner: string, blockedReason?: AdjustmentBlockedReason): Promise<boolean> {
    return this.updateIn(ADJUSTMENT_INTENT_STATUSES, scope, { id, leaseOwner: owner }, { leaseOwner: null, leaseUntil: null, blockedReason });
  }

  public async markApplied(scope: AccountingScope, id: string, owner: string, entryId: string | null, tx: Prisma.TransactionClient): Promise<boolean> {
    return this.updateIn(['APPLYING'], scope, { id, leaseOwner: owner }, { status: 'APPLIED', entryId, ...LEASE_CLEARED }, tx);
  }

  public async markReversed(scope: AccountingScope, id: string, owner: string, reversalEntryId: string | null, tx: Prisma.TransactionClient): Promise<boolean> {
    return this.updateIn(['REVERSING'], scope, { id, leaseOwner: owner }, { status: 'REVERSED', reversalEntryId, ...LEASE_CLEARED }, tx);
  }

  private async updateIn(
    statuses: readonly StockAdjustmentStatus[],
    scope: AccountingScope,
    where: Prisma.StockAdjustmentWhereInput,
    data: Prisma.StockAdjustmentUpdateManyMutationInput,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const { count } = await (tx ?? prisma).stockAdjustment.updateMany({ where: { ...where, ...accountingScopeWhere(scope), status: { in: [...statuses] }, deletedAt: null }, data });
    return count === 1;
  }

  public async runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn, { maxWait: 10_000, timeout: 30_000 });
  }
}
