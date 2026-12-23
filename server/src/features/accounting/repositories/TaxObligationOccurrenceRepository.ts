import prisma from '../../../lib/prisma';
import type { Prisma, TaxObligationOccurrence } from 'generated/prisma';
import { ConflictError } from '../../../lib/errors';
import { assertTransition, type ExpectedOccurrence } from '../models/complianceCycle';
import type { ITaxObligationOccurrenceRepository, OccurrenceTransition, OccurrenceTransitionData } from './ITaxObligationOccurrenceRepository';

/** Repositório Prisma de `tax_obligation_occurrences` (ver o contrato). */
export class TaxObligationOccurrenceRepository implements ITaxObligationOccurrenceRepository {
  public async findById(ownerUserId: string, id: string, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence | null> {
    return (tx ?? prisma).taxObligationOccurrence.findFirst({ where: { id, userId: ownerUserId, deletedAt: null } });
  }

  public async findByYear(ownerUserId: string, fiscalYear: number, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence[]> {
    return (tx ?? prisma).taxObligationOccurrence.findMany({
      where: { userId: ownerUserId, fiscalYear, deletedAt: null },
      orderBy: [{ dueDate: 'asc' }, { obligation: 'asc' }, { period: 'asc' }],
    });
  }

  public async create(ownerUserId: string, fiscalYear: number, expected: ExpectedOccurrence, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence> {
    const { pendingQuestion, ...occurrence } = expected;
    return (tx ?? prisma).taxObligationOccurrence.create({
      data: { ...occurrence, userId: ownerUserId, fiscalYear, state: 'EXPECTED', notice: pendingQuestion ?? null },
    });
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
    const { count } = await client.taxObligationOccurrence.updateMany({
      where: { id, userId: ownerUserId, state: from, version, deletedAt: null },
      data: { ...data, ...(to === 'WAIVED' ? { notice: reason } : {}), state: to, version: { increment: 1 } },
    });
    if (count === 0) {
      throw new ConflictError('A obrigação mudou enquanto era processada. Atualize e tente de novo.', 'TAX_OBLIGATION_TRANSITION_CONFLICT');
    }
    return client.taxObligationOccurrence.findUniqueOrThrow({ where: { id } });
  }
}
