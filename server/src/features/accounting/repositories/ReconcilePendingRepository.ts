import prisma from '../../../lib/prisma';
import type { Prisma, ReconcilePendingItem } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';
import type {
  IReconcilePendingRepository,
  ReconcilePendingCapture,
} from './IReconcilePendingRepository';

/**
 * Prisma-backed repository for `reconcile_pending_items`. Only place with
 * `prisma.reconcilePendingItem.*` access. No soft-delete column — `resolvedAt` plays that role
 * (`null` = pending), so every read that means "still pending" filters `resolvedAt: null`
 * explicitly rather than the universal `deletedAt: null` convention.
 */
export class ReconcilePendingRepository implements IReconcilePendingRepository {
  public async upsertPending(
    scope: AccountingScope,
    item: ReconcilePendingCapture,
    tx?: Prisma.TransactionClient,
  ): Promise<ReconcilePendingItem> {
    const { userId, unitId } = accountingScopeWhere(scope);
    return (tx ?? prisma).reconcilePendingItem.upsert({
      where: {
        userId_unitId_sourceType_sourceId: {
          userId,
          unitId,
          sourceType: item.sourceType,
          sourceId: item.sourceId,
        },
      },
      create: {
        userId,
        unitId,
        sourceType: item.sourceType,
        sourceId: item.sourceId,
        reasonCode: item.reasonCode,
        reasonDetail: item.reasonDetail,
        attempts: 1,
        resolvedAt: null,
      },
      // Reopens unconditionally (resolvedAt: null even when already null — a no-op in that case,
      // a REOPEN when the row had been resolved): the same identity failing/blocking again always
      // means "still pending", regardless of what happened in between.
      update: {
        reasonCode: item.reasonCode,
        reasonDetail: item.reasonDetail,
        resolvedAt: null,
        attempts: { increment: 1 },
      },
    });
  }

  public async resolvePending(
    scope: AccountingScope,
    sourceType: string,
    sourceId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const result = await (tx ?? prisma).reconcilePendingItem.updateMany({
      where: { ...accountingScopeWhere(scope), sourceType, sourceId, resolvedAt: null },
      // alertedAt volta a null: um reaparecimento depois de resolvido é um BLOCKED novo e alerta de novo (CANCELLING PR-0, 0.9).
      data: { resolvedAt: new Date(), alertedAt: null },
    });
    return result.count;
  }

  public async markAlerted(
    scope: AccountingScope,
    sourceType: string,
    sourceId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const result = await (tx ?? prisma).reconcilePendingItem.updateMany({
      where: { ...accountingScopeWhere(scope), sourceType, sourceId, resolvedAt: null, alertedAt: null },
      data: { alertedAt: new Date() },
    });
    return result.count;
  }

  public async bumpAttempts(
    scope: AccountingScope,
    sourceType: string,
    sourceId: string,
    reason?: Pick<ReconcilePendingCapture, 'reasonCode' | 'reasonDetail'>,
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const result = await (tx ?? prisma).reconcilePendingItem.updateMany({
      where: { ...accountingScopeWhere(scope), sourceType, sourceId, resolvedAt: null },
      data: { attempts: { increment: 1 }, reasonCode: reason?.reasonCode, reasonDetail: reason?.reasonDetail },
    });
    return result.count;
  }

  public async registerStuck(scope: AccountingScope, item: ReconcilePendingCapture, now: Date): Promise<ReconcilePendingItem> {
    const key = { ...accountingScopeWhere(scope), sourceType: item.sourceType, sourceId: item.sourceId };
    const { reasonCode, reasonDetail } = item;
    await prisma.reconcilePendingItem.updateMany({
      where: { ...key, resolvedAt: { not: null } },
      data: { reasonCode, reasonDetail, attempts: 1, firstSeenAt: now, alertedAt: null, resolvedAt: null },
    });
    return prisma.reconcilePendingItem.upsert({
      where: { userId_unitId_sourceType_sourceId: key },
      create: { ...key, reasonCode, reasonDetail, firstSeenAt: now },
      update: {},
    });
  }

  public async markAgedAlerted(
    scope: AccountingScope,
    item: Pick<ReconcilePendingItem, 'id' | 'lastSeenAt'>,
    marks: { now: Date; alertedBefore: Date },
  ): Promise<number> {
    const result = await prisma.reconcilePendingItem.updateMany({
      where: {
        ...accountingScopeWhere(scope),
        id: item.id,
        lastSeenAt: item.lastSeenAt,
        resolvedAt: null,
        OR: [{ alertedAt: null }, { alertedAt: { lt: marks.alertedBefore } }],
      },
      data: { alertedAt: marks.now, lastSeenAt: item.lastSeenAt },
    });
    return result.count;
  }

  public async findById(
    scope: AccountingScope,
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<ReconcilePendingItem | null> {
    return (tx ?? prisma).reconcilePendingItem.findFirst({
      where: { id, ...accountingScopeWhere(scope) },
    });
  }

  public async findManyByUnit(
    scope: AccountingScope,
    params: { reasonCode?: string; includeResolved: boolean; cursor?: string; limit: number },
  ): Promise<{ items: ReconcilePendingItem[]; hasMore: boolean }> {
    const where: Prisma.ReconcilePendingItemWhereInput = {
      ...accountingScopeWhere(scope),
      ...(params.reasonCode ? { reasonCode: params.reasonCode } : {}),
      ...(params.includeResolved ? {} : { resolvedAt: null }),
      ...(params.cursor ? { id: { gt: params.cursor } } : {}),
    };
    // Fetch one extra row to detect "more pages" without a second COUNT query.
    const rows = await prisma.reconcilePendingItem.findMany({
      where,
      orderBy: { id: 'asc' },
      take: params.limit + 1,
    });
    const hasMore = rows.length > params.limit;
    return { items: hasMore ? rows.slice(0, params.limit) : rows, hasMore };
  }

  public async countOpenSince(ownerUserId: string, since: Date): Promise<number> {
    return prisma.reconcilePendingItem.count({ where: { userId: ownerUserId, resolvedAt: null, firstSeenAt: { gte: since } } });
  }

  public async findUnresolved(
    scope: AccountingScope,
    ids?: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<ReconcilePendingItem[]> {
    return (tx ?? prisma).reconcilePendingItem.findMany({
      where: {
        ...accountingScopeWhere(scope),
        resolvedAt: null,
        ...(ids && ids.length > 0 ? { id: { in: ids } } : {}),
      },
      orderBy: { id: 'asc' },
    });
  }

  public async runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}
