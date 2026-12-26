import prisma from '../../../lib/prisma';
import type { Posting, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';
import type {
  AccountDimensionTotals,
  AccountPostingTotals,
  CreatePostingInput,
  EntryLeg,
  IPostingRepository,
} from './IPostingRepository';
import { centsFromDb } from '../../platform/public/money';
import { CLOSING_SOURCE_TYPE } from '../models/closing';

/**
 * Prisma-backed repository for ledger lines (`postings`). Money is INTEGER CENTS
 * (BigInt columns, BE-INCR-MONEY-BIGINT/F-W2B-1) — groupByAccount sums those columns exactly,
 * never floats. Every aggregate/read here converts back to `number` at this boundary
 * (`centsFromDb`, F-W2B-3) so nothing above the repository ever touches a raw `bigint`.
 * (ReconciliationRepository also READS prisma.posting for its domain queries —
 * BE-INCR-7; this repo remains the only WRITE surface for postings.)
 */
export class PostingRepository implements IPostingRepository {
  public async create(data: CreatePostingInput, tx?: Prisma.TransactionClient): Promise<Posting> {
    return (tx ?? prisma).posting.create({ data });
  }

  public async findByEntryId(
    scope: AccountingScope,
    entryId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Posting[]> {
    return (tx ?? prisma).posting.findMany({
      where: { entryId, ...accountingScopeWhere(scope) },
      orderBy: { createdAt: 'asc' },
    });
  }

  public async deleteByEntryId(
    scope: AccountingScope,
    entryId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    await (tx ?? prisma).posting.deleteMany({
      where: { entryId, ...accountingScopeWhere(scope) },
    });
  }

  public async existsForAccount(scope: AccountingScope, accountId: string, tx?: Prisma.TransactionClient): Promise<boolean> {
    return (await (tx ?? prisma).posting.findFirst({ where: { ...accountingScopeWhere(scope), accountId }, select: { id: true } })) !== null;
  }

  public async findByAccount(scope: AccountingScope, accountId: string): Promise<Posting[]> {
    return prisma.posting.findMany({
      where: { ...accountingScopeWhere(scope), accountId },
      orderBy: { createdAt: 'asc' },
    });
  }

  private entryWindow(statuses: string[], options?: { from?: Date; to?: Date; excludeSourceTypes?: string[] }) {
    const dateFilter =
      options?.from || options?.to
        ? {
            date: {
              ...(options.from ? { gte: options.from } : {}),
              ...(options.to ? { lte: options.to } : {}),
            },
          }
        : {};
    const sourceTypeFilter =
      options?.excludeSourceTypes && options.excludeSourceTypes.length > 0
        ? { sourceType: { notIn: options.excludeSourceTypes } }
        : {};
    return { status: { in: statuses }, ...dateFilter, ...sourceTypeFilter };
  }

  public async findLegsOfEntriesWithNature(
    scope: AccountingScope,
    statuses: string[],
    nature: string,
    options: { from?: Date; to?: Date; excludeSourceTypes?: string[] },
  ): Promise<EntryLeg[]> {
    const rows = await prisma.posting.findMany({
      where: {
        ...accountingScopeWhere(scope),
        entry: { ...this.entryWindow(statuses, options), postings: { some: { account: { nature } } } },
      },
      select: { entryId: true, accountId: true, debitCents: true, creditCents: true, entry: { select: { date: true, description: true } } },
      orderBy: [{ entry: { date: 'asc' } }, { entryId: 'asc' }, { id: 'asc' }],
    });
    return rows.map(({ entry, debitCents, creditCents, ...leg }) => ({
      ...leg,
      debitCents: centsFromDb(debitCents),
      creditCents: centsFromDb(creditCents),
      date: entry.date,
      description: entry.description,
    }));
  }

  public async groupByAccount(
    scope: AccountingScope,
    statuses: string[],
    options?: { from?: Date; to?: Date; excludeSourceTypes?: string[] },
  ): Promise<AccountPostingTotals[]> {
    const grouped = await prisma.posting.groupBy({
      by: ['accountId'],
      where: {
        ...accountingScopeWhere(scope),
        entry: this.entryWindow(statuses, options),
      },
      _sum: { debitCents: true, creditCents: true },
    });

    return grouped.map((row) => ({
      accountId: row.accountId,
      debitCents: centsFromDb(row._sum.debitCents ?? 0n),
      creditCents: centsFromDb(row._sum.creditCents ?? 0n),
    }));
  }

  public async unitIdsWithMovement(ownerUserId: string, statuses: string[], from: Date, to: Date): Promise<string[]> {
    const rows = await prisma.posting.groupBy({
      by: ['unitId'],
      where: { userId: ownerUserId, entry: { status: { in: statuses }, date: { gte: from, lte: to } } },
    });
    return rows.map((r) => r.unitId).sort();
  }

  public async sumRevenueNetByOwner(ownerUserId: string, statuses: string[], from: Date, to: Date, excludeAccountIds: string[]): Promise<bigint | null> {
    const r = await prisma.posting.aggregate({
      where: {
        userId: ownerUserId,
        account: { nature: 'Revenue', acceptsEntries: true },
        ...(excludeAccountIds.length > 0 ? { accountId: { notIn: excludeAccountIds } } : {}),
        entry: { status: { in: statuses }, date: { gte: from, lte: to }, sourceType: { not: CLOSING_SOURCE_TYPE } },
      },
      _sum: { debitCents: true, creditCents: true },
      _count: { _all: true },
    });
    if (r._count._all === 0) return null;
    return (r._sum.creditCents ?? 0n) - (r._sum.debitCents ?? 0n);
  }

  public async sumCreditsBySourcePrefix(
    scope: AccountingScope,
    sourceType: string,
    sourceIdPrefix: string,
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const result = await (tx ?? prisma).posting.aggregate({
      where: {
        ...accountingScopeWhere(scope),
        entry: { sourceType, sourceId: { startsWith: sourceIdPrefix } },
      },
      _sum: { creditCents: true },
    });
    return centsFromDb(result._sum.creditCents ?? 0n);
  }

  public async sumLiveBalanceBySource(
    scope: AccountingScope,
    accountCode: string,
    sourceType: string,
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const { _sum } = await (tx ?? prisma).posting.aggregate({
      where: {
        ...accountingScopeWhere(scope),
        account: { code: accountCode },
        entry: { sourceType, status: { in: ['Posted', 'Reconciled'] } },
      },
      _sum: { debitCents: true, creditCents: true },
    });
    return centsFromDb((_sum.debitCents ?? 0n) - (_sum.creditCents ?? 0n));
  }

  public async groupByAccountAndDimension(
    scope: AccountingScope,
    statuses: string[],
    options: { definitionId: string; from?: Date; to?: Date; excludeSourceTypes?: string[] },
  ): Promise<AccountDimensionTotals[]> {
    const dateFilter =
      options.from || options.to
        ? { date: { ...(options.from ? { gte: options.from } : {}), ...(options.to ? { lte: options.to } : {}) } }
        : {};
    const sourceTypeFilter =
      options.excludeSourceTypes && options.excludeSourceTypes.length > 0
        ? { sourceType: { notIn: options.excludeSourceTypes } }
        : {};
    // Prisma groupBy can't cross the posting_dimensions bridge, so fetch legs + their tag for THIS
    // axis and reduce in-memory (D5). @@unique([postingId,definitionId]) guarantees ≤1 tag per leg
    // per axis, so `dimensions[0]` is unambiguous; an untagged leg falls into valueId=null.
    const postings = await prisma.posting.findMany({
      where: {
        ...accountingScopeWhere(scope),
        entry: { status: { in: statuses }, ...dateFilter, ...sourceTypeFilter },
      },
      select: {
        accountId: true,
        debitCents: true,
        creditCents: true,
        dimensions: { where: { definitionId: options.definitionId }, select: { valueId: true } },
      },
    });
    const map = new Map<string, AccountDimensionTotals>();
    for (const p of postings) {
      const valueId = p.dimensions[0]?.valueId ?? null;
      const key = `${p.accountId}::${valueId ?? '__NONE__'}`;
      const cur = map.get(key) ?? { accountId: p.accountId, valueId, debitCents: 0, creditCents: 0 };
      cur.debitCents += centsFromDb(p.debitCents);
      cur.creditCents += centsFromDb(p.creditCents);
      map.set(key, cur);
    }
    return [...map.values()];
  }

  public async nextEntryNumber(
    scope: AccountingScope,
    fiscalYear: number,
    tx: Prisma.TransactionClient,
  ): Promise<number> {
    const { userId, unitId } = accountingScopeWhere(scope);
    const seq = await tx.journalEntrySequence.upsert({
      where: { userId_unitId_fiscalYear: { userId, unitId, fiscalYear } },
      create: { userId, unitId, fiscalYear, last: 1 },
      update: { last: { increment: 1 } },
      select: { last: true },
    });
    return seq.last;
  }

  public async runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}
