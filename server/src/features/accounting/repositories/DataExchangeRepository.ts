import prisma from '../../../lib/prisma';
import type { AccountingDataExchangeJob, AccountingDataExchangeRow, Prisma } from 'generated/prisma';
import { NotFoundError } from '../../../lib/errors';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';
import type { IDataExchangeRepository } from './IDataExchangeRepository';
import type {
  CreateJobInput,
  UpdateJobInput,
  CreateRowInput,
  UpdateRowInput,
  StaleFailedJob,
  CadastroImportKind,
  CadastroJobTransition,
  CadastroRowCount,
  CadastroRowStatus,
} from '../models/DataExchange.model';
import { CADASTRO_IMPORT_KINDS } from '../models/DataExchange.model';

const CODES_PER_QUERY = 500;
const COM_DADO_PESSOAL = { OR: [{ rawJson: { not: '' } }, { normalizedJson: { not: null } }] };
const RETENCAO = { id: true, status: true, storageKey: true, createdAt: true, updatedAt: true } as const;
/** `aliveSince` ausente não poupa nada ("Resetar sistema"). */
const semConfirmacaoViva = (aliveSince?: Date) =>
  aliveSince ? { NOT: { status: 'COMMITTING', updatedAt: { gte: aliveSince } } } : {};

const SO_CADASTRO = { kind: { in: [...CADASTRO_IMPORT_KINDS] } };

/** IP-5: todo método contábil que lê ou escreve job passa por aqui; job de cadastro fica fora (404 / não entra). */
const SEM_CADASTRO = { kind: { notIn: [...CADASTRO_IMPORT_KINDS] } };

/**
 * Prisma-backed repository for the Data Exchange staging tables. The only place touching
 * prisma.accountingDataExchangeJob.*. All reads/updates are tenant-scoped; updateJob uses
 * updateMany so the WHERE can carry userId+unitId (a 0-row result fails loud, never no-op).
 */
export class DataExchangeRepository implements IDataExchangeRepository {
  public async failStaleProcessing(olderThan: Date): Promise<StaleFailedJob[]> {
    const candidatos = await prisma.accountingDataExchangeJob.findMany({
      where: { status: 'PROCESSING', updatedAt: { lt: olderThan }, ...SEM_CADASTRO },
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
        ...(data.id ? { id: data.id } : {}),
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
      AND: [SEM_CADASTRO], // `AND`: o filtro `kind` do chamador não pode sobrescrever a exclusão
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
      where: { id, ...accountingScopeWhere(scope), ...SEM_CADASTRO },
    });
  }

  public async updateJob(
    scope: AccountingScope,
    id: string,
    data: UpdateJobInput,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingDataExchangeJob> {
    const { count } = await (tx ?? prisma).accountingDataExchangeJob.updateMany({
      where: { id, ...accountingScopeWhere(scope), ...SEM_CADASTRO },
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
        action: r.action ?? null,
        externalCode: r.externalCode ?? null,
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

  // ── Importação de cadastro (BE-INCR-IMPORTACAO-PLANILHA). Só enxergam kind de cadastro, por dono e unidade. ──

  public async findCadastroJob(
    scope: AccountingScope,
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingDataExchangeJob | null> {
    return (tx ?? prisma).accountingDataExchangeJob.findFirst({
      where: { id, ...accountingScopeWhere(scope), ...SO_CADASTRO },
    });
  }

  public async listCadastroJobs(
    scope: AccountingScope,
    filter: { kind?: CadastroImportKind; page: number; limit: number },
  ): Promise<{ items: AccountingDataExchangeJob[]; total: number }> {
    const where = { ...accountingScopeWhere(scope), ...(filter.kind ? { kind: filter.kind } : SO_CADASTRO) };
    const [items, total] = await Promise.all([
      prisma.accountingDataExchangeJob.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      prisma.accountingDataExchangeJob.count({ where }),
    ]);
    return { items, total };
  }

  public async listCadastroRows(
    scope: AccountingScope,
    jobId: string,
    filter: { status?: string; page: number; limit: number },
  ): Promise<{ items: AccountingDataExchangeRow[]; total: number }> {
    const where = {
      ...accountingScopeWhere(scope),
      jobId,
      job: SO_CADASTRO,
      ...(filter.status ? { status: filter.status } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.accountingDataExchangeRow.findMany({
        where,
        orderBy: { rowNumber: 'asc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      prisma.accountingDataExchangeRow.count({ where }),
    ]);
    return { items, total };
  }

  /** Vários jobs numa consulta só (a lista de importações não faz uma por item). */
  public async countCadastroRows(
    scope: AccountingScope,
    jobIds: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<CadastroRowCount[]> {
    const groups = await (tx ?? prisma).accountingDataExchangeRow.groupBy({
      by: ['jobId', 'status', 'action'],
      where: { ...accountingScopeWhere(scope), jobId: { in: jobIds }, job: SO_CADASTRO },
      _count: { _all: true },
    });
    return groups.map((g) => ({ jobId: g.jobId, status: g.status, action: g.action, count: g._count._all }));
  }

  /** As próximas `limit` linhas ainda não gravadas, na ordem do arquivo. */
  public async findNextValidRows(
    scope: AccountingScope,
    jobId: string,
    limit: number,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingDataExchangeRow[]> {
    return (tx ?? prisma).accountingDataExchangeRow.findMany({
      where: { ...accountingScopeWhere(scope), jobId, job: SO_CADASTRO, status: 'VALID' },
      orderBy: { rowNumber: 'asc' },
      take: limit,
    });
  }

  /** `false` = outra chamada venceu (ou o job não está num estado que permite). O `updateMany` renova `updatedAt`. */
  public async transitionCadastroJob(
    scope: AccountingScope,
    id: string,
    transition: CadastroJobTransition,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const { from, to, staleBefore, data } = transition;
    const { count } = await (tx ?? prisma).accountingDataExchangeJob.updateMany({
      where: {
        id,
        ...accountingScopeWhere(scope),
        ...SO_CADASTRO,
        OR: [{ status: { in: [...from] } }, ...(staleBefore ? [{ status: to, updatedAt: { lt: staleBefore } }] : [])],
      },
      data: { ...data, status: to },
    });
    return count === 1;
  }

  /**
   * A vez da confirmação é o `updatedAt`: só renova quem leu o valor atual, e `committedRows` sobe junto, na tx da linha
   * (uma queda no meio não deixa linha gravada fora da conta). `null` = outra chamada tomou a vez.
   */
  public async touchCadastroCommit(
    scope: AccountingScope,
    id: string,
    expected: Date,
    committed: number,
    tx: Prisma.TransactionClient,
  ): Promise<Date | null> {
    // Sempre depois do anterior: dois sinais iguais no mesmo milissegundo deixariam as duas chamadas "donas".
    const next = new Date(Math.max(Date.now(), expected.getTime() + 1));
    const { count } = await tx.accountingDataExchangeJob.updateMany({
      where: { id, ...accountingScopeWhere(scope), ...SO_CADASTRO, status: 'COMMITTING', updatedAt: expected },
      data: { updatedAt: next, committedRows: { increment: committed } },
    });
    return count === 1 ? next : null;
  }

  public async updateCadastroRows(
    scope: AccountingScope,
    jobId: string,
    from: readonly CadastroRowStatus[],
    data: UpdateRowInput,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    await tx.accountingDataExchangeRow.updateMany({
      where: { ...accountingScopeWhere(scope), jobId, job: SO_CADASTRO, status: { in: [...from] } },
      data,
    });
  }

  /**
   * O job anterior do mesmo arquivo que impede o reenvio sem `force`: concluído, ou parado no meio com linha gravada, e não
   * desfeito. O mais novo primeiro.
   */
  public async findPriorCadastroJob(
    scope: AccountingScope,
    kind: CadastroImportKind,
    sha256: string,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingDataExchangeJob | null> {
    return (tx ?? prisma).accountingDataExchangeJob.findFirst({
      where: {
        ...accountingScopeWhere(scope),
        kind,
        sha256,
        status: { not: 'UNDONE' },
        OR: [{ status: { in: ['COMMITTED', 'PARTIAL'] } }, { committedRows: { gt: 0 } }],
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * `externalCode → targetId` de várias chaves de uma vez, do mesmo dono e tipo (todas as unidades). Vale a linha `COMMITTED` e a
   * `KEPT`: o desfazer manteve o registro, então o código ainda é dele.
   * Os ids de cada código vêm do mais novo para o mais velho: quem chama usa o primeiro que ainda existe.
   */
  public async findExternalCodeTargets(
    ownerUserId: string,
    kind: CadastroImportKind,
    codes: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<Map<string, string[]>> {
    // Fatiado aqui: deixar o Prisma fatiar um `in` de milhares de códigos com `orderBy` derruba o motor no SQLite
    // (limite de parâmetros). Cada código cai numa fatia só, então a ordem por código se mantém.
    const unicos = [...new Set(codes)];
    const rows: Array<{ externalCode: string | null; targetId: string | null }> = [];
    for (let i = 0; i < unicos.length; i += CODES_PER_QUERY) {
      rows.push(
        ...(await (tx ?? prisma).accountingDataExchangeRow.findMany({
          where: {
            userId: ownerUserId,
            externalCode: { in: unicos.slice(i, i + CODES_PER_QUERY) },
            status: { in: ['COMMITTED', 'KEPT'] },
            job: { kind },
          },
          select: { externalCode: true, targetId: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        })),
      );
    }
    const targets = new Map<string, string[]>();
    for (const { externalCode, targetId } of rows) {
      if (!externalCode || !targetId) continue;
      const ids = targets.get(externalCode) ?? [];
      if (!ids.includes(targetId)) targets.set(externalCode, [...ids, targetId]);
    }
    return targets;
  }

  // ── IP-18: guarda e limpeza. A rotina varre todos os donos; só enxerga kind de cadastro. ──

  /** Jobs com arquivo a apagar (vencido ou confirmado) ou com linha a limpar; confirmação viva fica de fora. */
  public async listCadastroRetentionJobs(cut: { fileBefore: Date; rowsBefore: Date; aliveSince: Date }) {
    return prisma.accountingDataExchangeJob.findMany({
      where: {
        ...SO_CADASTRO,
        ...semConfirmacaoViva(cut.aliveSince),
        OR: [
          {
            storageKey: { not: null },
            OR: [{ createdAt: { lt: cut.fileBefore } }, { status: { in: ['COMMITTED', 'PARTIAL', 'FAILED', 'UNDONE'] } }],
          },
          { createdAt: { lt: cut.rowsBefore }, rows: { some: COM_DADO_PESSOAL } },
        ],
      },
      select: RETENCAO,
      orderBy: { createdAt: 'asc' },
    });
  }

  public async listCadastroJobsOfOwner(ownerUserId: string) {
    return prisma.accountingDataExchangeJob.findMany({ where: { userId: ownerUserId, ...SO_CADASTRO }, select: RETENCAO });
  }

  public async listCadastroRowsWithPersonalData(jobId: string, take: number, aliveSince?: Date) {
    return prisma.accountingDataExchangeRow.findMany({
      where: { jobId, job: { ...SO_CADASTRO, ...semConfirmacaoViva(aliveSince) }, ...COM_DADO_PESSOAL },
      select: { id: true, errorCode: true, field: true, errorMessage: true },
      orderBy: { rowNumber: 'asc' },
      take,
    });
  }

  /** A condição da confirmação viva é relida no próprio `UPDATE`: quem confirmar no meio não perde as linhas. */
  public async purgeCadastroRows(ids: string[], errorMessage: string | null, aliveSince?: Date): Promise<number> {
    const { count } = await prisma.accountingDataExchangeRow.updateMany({
      where: { id: { in: ids }, job: { ...SO_CADASTRO, ...semConfirmacaoViva(aliveSince) } },
      data: { rawJson: '', normalizedJson: null, errorMessage },
    });
    return count;
  }

  /** `updatedAt` é o sinal de vida da confirmação: não muda, e se já mudou a chave fica para o próximo ciclo. */
  public async clearCadastroStorageKey(job: { id: string; updatedAt: Date }): Promise<void> {
    await prisma.accountingDataExchangeJob.updateMany({
      where: { id: job.id, updatedAt: job.updatedAt, ...SO_CADASTRO },
      data: { storageKey: null, updatedAt: job.updatedAt },
    });
  }

  /** As linhas saem em cascata. */
  public async deleteCadastroJob(ownerUserId: string, jobId: string): Promise<void> {
    await prisma.accountingDataExchangeJob.deleteMany({ where: { id: jobId, userId: ownerUserId, ...SO_CADASTRO } });
  }

  /** De quais destes jobs ainda há dado pessoal guardado (o contrário é o `personalDataPurged` do contrato). */
  public async listCadastroJobIdsWithPersonalData(scope: AccountingScope, jobIds: string[]): Promise<Set<string>> {
    const rows = await prisma.accountingDataExchangeRow.findMany({
      where: { ...accountingScopeWhere(scope), jobId: { in: jobIds }, job: SO_CADASTRO, ...COM_DADO_PESSOAL },
      select: { jobId: true },
      distinct: ['jobId'],
    });
    return new Set(rows.map((r) => r.jobId));
  }

  public async runTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
    options?: { timeout: number },
  ): Promise<T> {
    return prisma.$transaction(fn, options);
  }
}
