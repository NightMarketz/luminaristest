import prisma from '../../../lib/prisma';
import type { JournalEntry, Prisma } from 'generated/prisma';
import { ConflictError, NotFoundError } from '../../../lib/errors';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';
import { centsFromDb } from '../../platform/public/money';
import type {
  AccountEffectEntry,
  CreateJournalEntryInput,
  IJournalEntryRepository,
  JournalEntryCasData,
  JournalEntryWithFullPostings,
  JournalEntryWithPostings,
} from './IJournalEntryRepository';

/**
 * Prisma-backed repository for journal-entry headers (`journal_entries`). Tenancy is
 * two-level via AccountingScope. No soft-delete here — posted entries are immutable,
 * corrections happen via reversal. (ReconciliationRepository also touches
 * prisma.journalEntry for the single sanctioned status flip Posted<->Reconciled —
 * ADR-INCR7 D5; all other entry writes stay here.)
 */
export class JournalEntryRepository implements IJournalEntryRepository {
  public async create(
    data: CreateJournalEntryInput,
    tx?: Prisma.TransactionClient,
  ): Promise<JournalEntry> {
    return (tx ?? prisma).journalEntry.create({
      data: {
        userId: data.userId,
        unitId: data.unitId,
        date: data.date,
        description: data.description,
        status: data.status,
        sourceType: data.sourceType,
        sourceId: data.sourceId ?? null,
        bindingId: data.bindingId ?? null,
        bindingVersion: data.bindingVersion ?? null,
        createdById: data.createdById ?? null,
        postedById: data.postedById ?? null,
        fiscalYear: data.fiscalYear,
        entryNumber: data.entryNumber,
      },
    });
  }

  public async findById(
    scope: AccountingScope,
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<JournalEntryWithPostings | null> {
    return (tx ?? prisma).journalEntry.findFirst({
      where: { id, ...accountingScopeWhere(scope) },
      include: { postings: true },
    });
  }

  public async findBySource(
    scope: AccountingScope,
    sourceType: string,
    sourceId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<JournalEntryWithPostings | null> {
    return (tx ?? prisma).journalEntry.findFirst({
      where: { ...accountingScopeWhere(scope), sourceType, sourceId },
      include: { postings: true },
    });
  }

  public async findManyBySource(scope: AccountingScope, sourceType: string, filter: { date: Date } | { sourceIds: readonly string[] }): Promise<JournalEntryWithPostings[]> {
    return prisma.journalEntry.findMany({
      where: { ...accountingScopeWhere(scope), sourceType, ...('date' in filter ? { date: filter.date } : { sourceId: { in: [...filter.sourceIds] } }) },
      include: { postings: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  public async findLiveBySourceOfYear(ownerUserId: string, sourceType: string, year: number): Promise<Array<{ id: string; unitId: string; date: Date }>> {
    return prisma.journalEntry.findMany({
      where: { userId: ownerUserId, sourceType, reversedById: null, date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } },
      select: { id: true, unitId: true, date: true },
      orderBy: { date: 'asc' },
    });
  }

  public async findSourceIdsInWindow(
    scope: AccountingScope,
    sourceType: string,
    statuses: readonly string[],
    window: { from: Date; to: Date },
    tx?: Prisma.TransactionClient,
  ): Promise<string[]> {
    const rows = await (tx ?? prisma).journalEntry.findMany({
      where: { ...accountingScopeWhere(scope), sourceType, status: { in: [...statuses] }, reversedById: null, date: { gte: window.from, lte: window.to } },
      select: { sourceId: true },
      distinct: ['sourceId'],
      orderBy: { sourceId: 'asc' },
    });
    return rows.map((r) => r.sourceId).filter((s): s is string => s !== null);
  }

  public async findDebitsBySourcePrefix(
    scope: AccountingScope,
    sourceType: string,
    sourceIdPrefix: string,
    statuses: readonly string[],
    to: Date,
    tx?: Prisma.TransactionClient,
  ): Promise<Array<{ id: string; sourceId: string; date: Date; debitCents: bigint; debitAccountIds: string[] }>> {
    const rows = await (tx ?? prisma).journalEntry.findMany({
      where: { ...accountingScopeWhere(scope), sourceType, sourceId: { startsWith: sourceIdPrefix }, status: { in: [...statuses] }, reversedById: null, date: { lte: to } },
      select: { id: true, sourceId: true, date: true, postings: { select: { accountId: true, debitCents: true } } },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
    return rows.map((r) => {
      const debits = r.postings.filter((p) => p.debitCents > 0n);
      return {
        id: r.id,
        sourceId: r.sourceId ?? '',
        date: r.date,
        debitCents: debits.reduce((acc, p) => acc + p.debitCents, 0n),
        debitAccountIds: [...new Set(debits.map((p) => p.accountId))],
      };
    });
  }

  public async findAccountEffectBySource(
    scope: AccountingScope,
    sourceTypes: readonly string[],
    accountCode: string,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountEffectEntry[]> {
    const rows = await (tx ?? prisma).journalEntry.findMany({
      where: { ...accountingScopeWhere(scope), sourceType: { in: [...sourceTypes] } },
      select: {
        id: true,
        sourceType: true,
        sourceId: true,
        date: true,
        status: true,
        reversedBy: { select: { date: true } },
        postings: { where: { account: { code: accountCode } }, select: { debitCents: true, creditCents: true } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const day = (date: Date) => date.toISOString().slice(0, 10);
    return rows.map((r) => ({
      id: r.id,
      sourceType: r.sourceType ?? '',
      sourceId: r.sourceId ?? '',
      date: day(r.date),
      netCents: centsFromDb(r.postings.reduce((net, p) => net + p.debitCents - p.creditCents, 0n)),
      live: r.status === 'Posted' || r.status === 'Reconciled',
      reversedOn: r.reversedBy ? day(r.reversedBy.date) : null,
    }));
  }

  public async setStatus(
    scope: AccountingScope,
    id: string,
    status: string,
    tx?: Prisma.TransactionClient,
    expectedStatus?: string,
  ): Promise<void> {
    // updateMany so the WHERE can carry userId+unitId (update() rejects non-unique filters).
    // A 0-row result means the id is not this tenant's — fail loud instead of silently no-op.
    // SM F-16.1: with `expectedStatus` the write is a CAS — 0 rows ⇒ the status moved since the caller read it.
    const { count } = await (tx ?? prisma).journalEntry.updateMany({
      where: { id, ...accountingScopeWhere(scope), ...(expectedStatus ? { status: expectedStatus } : {}) },
      data: { status },
    });
    if (count === 0 && expectedStatus) {
      throw new ConflictError(
        `O lançamento '${id}' mudou de status durante a operação (esperado '${expectedStatus}') — recarregue e tente de novo.`,
      );
    }
    if (count === 0) {
      throw new NotFoundError(`Lançamento '${id}' não encontrado para atualizar status.`);
    }
  }

  public async casUpdate(
    scope: AccountingScope,
    id: string,
    expectedVersion: number,
    data: JournalEntryCasData,
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    // The optimistic lock lives in the WHERE: `version: expectedVersion` means a concurrent
    // transition that already bumped the version makes this update match 0 rows (ACC-023).
    const { count } = await (tx ?? prisma).journalEntry.updateMany({
      where: { id, ...accountingScopeWhere(scope), version: expectedVersion },
      data,
    });
    return count;
  }

  public async findManyByStatus(
    scope: AccountingScope,
    statuses: string[],
    skip: number,
    take: number,
  ): Promise<{ entries: JournalEntryWithFullPostings[]; total: number }> {
    const where = { ...accountingScopeWhere(scope), status: { in: statuses } };
    const [entries, total] = await prisma.$transaction([
      prisma.journalEntry.findMany({
        where,
        orderBy: { date: 'desc' },
        skip,
        take,
        include: {
          postings: {
            include: {
              account: { select: { code: true, name: true } },
              // INCR-DIM — the legs' tags travel with the read that feeds the editor.
              // Without this, `updateDraft` (delete+rewrite legs, cascade on
              // posting_dimensions) drops every tag the draft had.
              dimensions: { select: { definitionId: true, valueId: true } },
            },
          },
        },
      }),
      prisma.journalEntry.count({ where }),
    ]);
    return { entries: entries as JournalEntryWithFullPostings[], total };
  }

  public async setReversedBy(
    scope: AccountingScope,
    id: string,
    reversedById: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const { count } = await (tx ?? prisma).journalEntry.updateMany({
      where: { id, ...accountingScopeWhere(scope) },
      data: { reversedById },
    });
    if (count === 0) {
      throw new NotFoundError(`Lançamento '${id}' não encontrado para vincular estorno.`);
    }
  }

  public async setSourceId(
    scope: AccountingScope,
    id: string,
    sourceId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const { count } = await (tx ?? prisma).journalEntry.updateMany({
      where: { id, ...accountingScopeWhere(scope) },
      data: { sourceId },
    });
    if (count === 0) {
      throw new NotFoundError(`Lançamento '${id}' não encontrado para renomear sourceId.`);
    }
  }

  public async findManyByUnit(
    scope: AccountingScope,
    skip: number,
    take: number,
  ): Promise<{ entries: JournalEntryWithFullPostings[]; total: number }> {
    const where = accountingScopeWhere(scope);
    const [entries, total] = await prisma.$transaction([
      prisma.journalEntry.findMany({
        where,
        orderBy: { date: 'desc' },
        skip,
        take,
        include: {
          postings: {
            include: {
              account: { select: { code: true, name: true } },
              // INCR-DIM — see findManyByStatus. This is the read the Drafts list uses,
              // and the Drafts list is what the editor opens.
              dimensions: { select: { definitionId: true, valueId: true } },
            },
          },
        },
      }),
      prisma.journalEntry.count({ where }),
    ]);
    return { entries: entries as JournalEntryWithFullPostings[], total };
  }

  public async findManyForExport(
    scope: AccountingScope,
    statuses: string[],
    window: { from: Date; to: Date },
  ): Promise<JournalEntryWithFullPostings[]> {
    const entries = await prisma.journalEntry.findMany({
      where: {
        ...accountingScopeWhere(scope),
        status: { in: statuses },
        date: { gte: window.from, lte: window.to },
      },
      orderBy: [{ date: 'asc' }, { entryNumber: 'asc' }],
      include: {
        postings: {
          include: { account: { select: { code: true, name: true } } },
        },
      },
    });
    return entries as JournalEntryWithFullPostings[];
  }
}
