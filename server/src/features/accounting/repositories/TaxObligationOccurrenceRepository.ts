import prisma from '../../../lib/prisma';
import { Prisma, type TaxObligationOccurrence } from 'generated/prisma';
import { ConflictError } from '../../../lib/errors';
import { assertTransition, isFinal, OCCURRENCE_STATES, type ExpectedOccurrence, type OccurrenceState } from '../models/complianceCycle';
import type { ITaxObligationOccurrenceRepository, NewOccurrence, OccurrenceRead, OccurrenceTransition, OccurrenceTransitionData } from './ITaxObligationOccurrenceRepository';

const OPEN_STATES = OCCURRENCE_STATES.filter((state) => !isFinal(state));
const dueColumns = ({ dueDate, dueRule, dueSource, dueRuleParameterId }: ExpectedOccurrence) => ({ dueDate, dueRule, dueSource, dueRuleParameterId });

/** Repositório Prisma de `tax_obligation_occurrences` (ver o contrato). */
export class TaxObligationOccurrenceRepository implements ITaxObligationOccurrenceRepository {
  public async runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }

  public async findById(ownerUserId: string, id: string, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence | null> {
    return (tx ?? prisma).taxObligationOccurrence.findFirst({ where: { id, userId: ownerUserId, deletedAt: null } });
  }

  public async findOwnerIdsWithOpen(fiscalYear: number): Promise<string[]> {
    const rows = await prisma.taxObligationOccurrence.findMany({
      where: { fiscalYear, deletedAt: null, state: { in: OPEN_STATES } },
      select: { userId: true },
      distinct: ['userId'],
    });
    return rows.map((r) => r.userId);
  }

  public async findTrackedYears(from: number, to: number, ownerUserId?: string): Promise<Map<string, number[]>> {
    const rows = await prisma.taxObligationOccurrence.groupBy({
      by: ['userId', 'fiscalYear'],
      where: { fiscalYear: { gte: from, lte: to }, deletedAt: null, ...(ownerUserId ? { userId: ownerUserId } : {}) },
      orderBy: { fiscalYear: 'asc' },
    });
    const years = new Map<string, number[]>();
    for (const { userId, fiscalYear } of rows) years.set(userId, [...(years.get(userId) ?? []), fiscalYear]);
    return years;
  }

  public async findByYear(ownerUserId: string, fiscalYear: number, { state, until }: { state?: OccurrenceState; until?: string } = {}): Promise<TaxObligationOccurrence[]> {
    return prisma.taxObligationOccurrence.findMany({
      where: { userId: ownerUserId, fiscalYear, deletedAt: null, ...(state ? { state } : {}), ...(until ? { dueDate: { lte: until } } : {}) },
      orderBy: [{ dueDate: 'asc' }, { obligation: 'asc' }, { period: 'asc' }],
    });
  }

  public async findDeletedByYear(ownerUserId: string, fiscalYear: number): Promise<TaxObligationOccurrence[]> {
    return prisma.taxObligationOccurrence.findMany({ where: { userId: ownerUserId, fiscalYear, deletedAt: { not: null } } });
  }

  public async create(ownerUserId: string, fiscalYear: number, expected: NewOccurrence, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence> {
    const { pendingQuestion, ...occurrence } = expected;
    return (tx ?? prisma).taxObligationOccurrence.create({
      data: { ...occurrence, userId: ownerUserId, fiscalYear, state: 'EXPECTED', notice: pendingQuestion ?? null },
    });
  }

  public async revive(ownerUserId: string, { id, state, version }: OccurrenceRead, expected: NewOccurrence): Promise<void> {
    await this.compareAndSet(
      { id, userId: ownerUserId, state, version, deletedAt: { not: null } },
      {
        ...dueColumns(expected),
        state: 'EXPECTED',
        notice: expected.pendingQuestion ?? null,
        deletedAt: null,
        unitId: null,
        prerequisites: Prisma.DbNull,
        preview: Prisma.DbNull,
        previewSha256: null,
        informedInput: expected.informedInput ?? Prisma.DbNull,
      },
    );
  }

  public async reschedule(ownerUserId: string, row: OccurrenceRead, expected: ExpectedOccurrence, notice: string | null): Promise<void> {
    await this.compareAndSet(asRead(ownerUserId, row), { ...dueColumns(expected), notice });
  }

  public async retire(ownerUserId: string, row: OccurrenceRead): Promise<void> {
    await this.compareAndSet(asRead(ownerUserId, row), { deletedAt: new Date() });
  }

  public async stampLooked(ownerUserId: string, fiscalYear: number, at: Date): Promise<void> {
    await prisma.taxObligationOccurrence.updateMany({ where: { userId: ownerUserId, fiscalYear, deletedAt: null }, data: { lastRunAt: at } });
  }

  public async refresh(ownerUserId: string, row: OccurrenceRead, data: OccurrenceTransitionData, tx?: Prisma.TransactionClient): Promise<void> {
    await this.compareAndSet(asRead(ownerUserId, row), toColumns(data), tx);
  }

  public async transition(
    ownerUserId: string,
    id: string,
    { from, to, version, reason }: OccurrenceTransition,
    data: OccurrenceTransitionData = {},
    tx?: Prisma.TransactionClient,
  ): Promise<TaxObligationOccurrence> {
    assertTransition(from, to, reason);
    const client = tx ?? prisma;
    await this.compareAndSet(asRead(ownerUserId, { id, state: from, version }), { ...toColumns(data), ...(to === 'WAIVED' ? { notice: reason } : {}), state: to }, client);
    return client.taxObligationOccurrence.findUniqueOrThrow({ where: { id } });
  }

  /** Toda escrita confere o que foi lido e avança a versão; 0 linhas = alguém chegou antes. */
  private async compareAndSet(
    where: Prisma.TaxObligationOccurrenceWhereInput,
    data: Prisma.TaxObligationOccurrenceUncheckedUpdateManyInput,
    client: Prisma.TransactionClient = prisma,
  ): Promise<void> {
    const { count } = await client.taxObligationOccurrence.updateMany({ where, data: { ...data, version: { increment: 1 } } });
    if (count === 0) {
      throw new ConflictError('A obrigação mudou enquanto era processada. Atualize e tente de novo.', 'TAX_OBLIGATION_TRANSITION_CONFLICT');
    }
  }
}

const asRead = (userId: string, { id, state, version }: OccurrenceRead): Prisma.TaxObligationOccurrenceWhereInput => ({ id, userId, state, version, deletedAt: null });

/** Prévia ausente é coluna nula, não o JSON `null`. */
function toColumns({ preview, prerequisites, informedInput, ...rest }: OccurrenceTransitionData): Prisma.TaxObligationOccurrenceUncheckedUpdateManyInput {
  return {
    ...rest,
    ...(informedInput ? { informedInput: informedInput as Prisma.InputJsonValue } : {}),
    ...(prerequisites ? { prerequisites: prerequisites as unknown as Prisma.InputJsonValue } : {}),
    ...(preview !== undefined ? { preview: preview === null ? Prisma.DbNull : (preview as unknown as Prisma.InputJsonValue) } : {}),
  };
}
