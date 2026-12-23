import prisma from '../../../lib/prisma';
import type { AccountingDataExchangeJob, AccountingDataExchangeRow, Prisma } from 'generated/prisma';
import { NotFoundError } from '../../../lib/errors';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';
import { LEDGER_STATUSES } from '../models/ledgerStatus';
import type { IDataExchangeRepository } from './IDataExchangeRepository';
import type {
  CreateJobInput,
  UpdateJobInput,
  CreateRowInput,
  UpdateRowInput,
  StaleFailedJob,
  LedgerMarkFilter,
} from '../models/DataExchange.model';

/**
 * Prisma-backed repository for the Data Exchange staging tables. The only place touching
 * prisma.accountingDataExchangeJob.*. All reads/updates are tenant-scoped; updateJob uses
 * updateMany so the WHERE can carry userId+unitId (a 0-row result fails loud, never no-op).
 */
export class DataExchangeRepository implements IDataExchangeRepository {
  public async failStaleProcessing(olderThan: Date): Promise<StaleFailedJob[]> {
    const candidatos = await prisma.accountingDataExchangeJob.findMany({
      where: { status: 'PROCESSING', updatedAt: { lt: olderThan } },
      select: { id: true, userId: true, unitId: true, kind: true },
    });
    const vencidos: StaleFailedJob[] = [];
    try {
      for (const job of candidatos) {
        // CAS: a requisição que ainda termina (EXPORTED) ou outra varredura não é atropelada.
        const { count } = await prisma.accountingDataExchangeJob.updateMany({
          where: { id: job.id, status: 'PROCESSING', updatedAt: { lt: olderThan } },
          // Como nos outros FAILED dos SPED (SpedGenerationService.ts:259-266): FAILED com `supersedesJobId` preenchido
          // trava o original para sempre no @unique.
          data: { status: 'FAILED', supersedesJobId: null },
        });
        if (count === 1) vencidos.push(job);
      }
    } catch (error) {
      // Os já levados a FAILED não voltam a PROCESSING (o próximo ciclo não os vê) e o job não guarda o motivo:
      // o chamador precisa deles para alertar. O erro segue propagado.
      if (error instanceof Error) Object.assign(error, { staleFailedJobs: vencidos });
      throw error;
    }
    return vencidos;
  }

  public async createJob(
    data: CreateJobInput,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingDataExchangeJob> {
    return (tx ?? prisma).accountingDataExchangeJob.create({
      data: {
        userId: data.userId,
        unitId: data.unitId,
        direction: data.direction,
        kind: data.kind,
        status: data.status,
        requestedById: data.requestedById,
        originalName: data.originalName ?? null,
        mimeType: data.mimeType ?? null,
        sizeBytes: data.sizeBytes ?? null,
        sha256: data.sha256 ?? null,
        storageKey: data.storageKey ?? null,
        // Período coberto pelo artefato SPED (Fork Novo A → b); os demais jobs seguem null.
        periodStart: data.periodStart ?? null,
        periodEnd: data.periodEnd ?? null,
        totalRows: data.totalRows ?? 0,
        validRows: data.validRows ?? 0,
        invalidRows: data.invalidRows ?? 0,
        // BE-INCR-FIXED-ASSETS PR-4 (C8, Bloco G): retificação versionada ECD/ECF.
        supersedesJobId: data.supersedesJobId ?? null,
        ecfRectificationRequired: data.ecfRectificationRequired ?? false,
        verificationTermStorageKey: data.verificationTermStorageKey ?? null,
        requestJson: data.requestJson ?? null,
      },
    });
  }

  public async findJobBySupersedesJobId(
    scope: AccountingScope,
    supersedesJobId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingDataExchangeJob | null> {
    return (tx ?? prisma).accountingDataExchangeJob.findFirst({
      where: { supersedesJobId, ...accountingScopeWhere(scope) },
    });
  }

  public async listJobs(
    scope: AccountingScope,
    filter: {
      direction?: string;
      kind?: string;
      status?: string;
      year?: number;
      page: number;
      limit: number;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<{ items: AccountingDataExchangeJob[]; total: number }> {
    const where: Prisma.AccountingDataExchangeJobWhereInput = {
      ...accountingScopeWhere(scope),
      ...(filter.direction ? { direction: filter.direction } : {}),
      ...(filter.kind ? { kind: filter.kind } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.year
        ? {
            periodStart: { gte: new Date(Date.UTC(filter.year, 0, 1)) },
            periodEnd: { lte: new Date(Date.UTC(filter.year, 11, 31, 23, 59, 59, 999)) },
          }
        : {}),
    };
    const client = tx ?? prisma;
    const [items, total] = await Promise.all([
      client.accountingDataExchangeJob.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      client.accountingDataExchangeJob.count({ where }),
    ]);
    return { items, total };
  }

  public async findJobById(
    scope: AccountingScope,
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingDataExchangeJob | null> {
    return (tx ?? prisma).accountingDataExchangeJob.findFirst({
      where: { id, ...accountingScopeWhere(scope) },
    });
  }

  public async updateJob(
    scope: AccountingScope,
    id: string,
    data: UpdateJobInput,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingDataExchangeJob> {
    const { count } = await (tx ?? prisma).accountingDataExchangeJob.updateMany({
      where: { id, ...accountingScopeWhere(scope) },
      data,
    });
    if (count === 0) {
      throw new NotFoundError(`Job de importação/exportação '${id}' não encontrado.`);
    }
    // Re-read within the same tx for a consistent view.
    const job = await (tx ?? prisma).accountingDataExchangeJob.findFirst({
      where: { id, ...accountingScopeWhere(scope) },
    });
    if (!job) throw new NotFoundError(`Job '${id}' não encontrado após atualização.`);
    return job;
  }

  public async createRows(rows: CreateRowInput[], tx?: Prisma.TransactionClient): Promise<number> {
    if (rows.length === 0) return 0;
    const { count } = await (tx ?? prisma).accountingDataExchangeRow.createMany({
      data: rows.map((r) => ({
        userId: r.userId,
        unitId: r.unitId,
        jobId: r.jobId,
        rowNumber: r.rowNumber,
        groupKey: r.groupKey ?? null,
        rawJson: r.rawJson,
        normalizedJson: r.normalizedJson ?? null,
        status: r.status,
        errorCode: r.errorCode ?? null,
        errorMessage: r.errorMessage ?? null,
        field: r.field ?? null,
      })),
    });
    return count;
  }

  public async findRowsByJob(
    scope: AccountingScope,
    jobId: string,
    opts?: { status?: string },
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingDataExchangeRow[]> {
    return (tx ?? prisma).accountingDataExchangeRow.findMany({
      where: { ...accountingScopeWhere(scope), jobId, ...(opts?.status ? { status: opts.status } : {}) },
      orderBy: { rowNumber: 'asc' },
    });
  }

  public async updateRow(
    scope: AccountingScope,
    id: string,
    data: UpdateRowInput,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const { count } = await (tx ?? prisma).accountingDataExchangeRow.updateMany({
      where: { id, ...accountingScopeWhere(scope) },
      data,
    });
    if (count === 0) {
      throw new NotFoundError(`Linha de importação '${id}' não encontrada.`);
    }
  }

  public async findEcdJobsPendingRectificationForYear(
    scope: AccountingScope,
    year: number,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingDataExchangeJob[]> {
    return (tx ?? prisma).accountingDataExchangeJob.findMany({
      where: {
        ...accountingScopeWhere(scope),
        kind: 'EXPORT_SPED_ECD',
        status: 'EXPORTED',
        ecfRectificationRequired: true,
        ecfRectificationWaivedAt: null,
        periodStart: { gte: new Date(Date.UTC(year, 0, 1)) },
        periodEnd: { lte: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)) },
      },
      // Sem `take` — item 21/review PR #368: TODAS as pendentes do ano, nunca só as 100 primeiras.
    });
  }

  public async findSuccessorsByJobIds(
    scope: AccountingScope,
    jobIds: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<Map<string, string>> {
    if (jobIds.length === 0) return new Map();
    const successors = await (tx ?? prisma).accountingDataExchangeJob.findMany({
      where: { ...accountingScopeWhere(scope), supersedesJobId: { in: jobIds } },
      select: { id: true, supersedesJobId: true },
    });
    const map = new Map<string, string>();
    for (const s of successors) {
      if (s.supersedesJobId) map.set(s.supersedesJobId, s.id);
    }
    return map;
  }

  public async countLedgerEntries(scope: AccountingScope, filter: LedgerMarkFilter): Promise<number> {
    return prisma.journalEntry.count({ where: { ...accountingScopeWhere(scope), ...this.razaoDoArquivo(filter) } });
  }

  public async countUnitsWithLedger(ownerUserId: string, filter: LedgerMarkFilter): Promise<number> {
    const unidades = await prisma.journalEntry.groupBy({ by: ['unitId'], where: { userId: ownerUserId, ...this.razaoDoArquivo(filter) } });
    return unidades.length;
  }

  /** Os lançamentos que entram no arquivo SPED de um exercício. */
  private razaoDoArquivo({ year, priorYears, createdAfter }: LedgerMarkFilter): Prisma.JournalEntryWhereInput {
    const inicio = new Date(Date.UTC(year, 0, 1));
    const fim = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
    return {
      status: { in: LEDGER_STATUSES },
      date: { lte: fim, ...(priorYears ? {} : { gte: inicio }) },
      ...(createdAfter ? { createdAt: { gt: createdAfter } } : {}),
    };
  }

  public async findLastGenerationWithRequest(
    scope: AccountingScope,
    kind: string,
    maxYear: number,
  ): Promise<AccountingDataExchangeJob | null> {
    return prisma.accountingDataExchangeJob.findFirst({
      where: {
        ...accountingScopeWhere(scope),
        kind,
        status: 'EXPORTED',
        requestJson: { not: null },
        periodStart: { lte: new Date(Date.UTC(maxYear, 0, 1)) },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  public async hasSignedOrDeliveredFile(scope: AccountingScope, kind: string, year: number): Promise<boolean> {
    const job = await prisma.accountingDataExchangeJob.findFirst({
      where: {
        ...accountingScopeWhere(scope),
        kind,
        periodStart: { gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31)) },
        OR: [
          { reviewsAsEcd: { some: { status: 'SIGNED_OFF' } } },
          { reviewsAsEcf: { some: { status: 'SIGNED_OFF' } } },
          { deliveriesAsEcd: { some: { status: { not: 'FAILED' } } } },
          { deliveriesAsEcf: { some: { status: { not: 'FAILED' } } } },
        ],
      },
      select: { id: true },
    });
    return job !== null;
  }

  public async runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}
