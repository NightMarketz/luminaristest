import type { AccountingDataExchangeJob, AccountingDataExchangeRow } from 'generated/prisma';
import type { AccountingScope } from '../../../accounting/public/accountingScope.types';
import type { CadastroImportKind, CadastroRowCount } from '../../../accounting/public/dataExchange.types';
import {
  CADASTRO_IMPORT_PREVIEW_DAYS,
  decodeRowIssues,
  type CadastroImportJobResponse,
  type CadastroImportRowResponse,
} from '../../dtos/CadastroImportDto';
import type { ICadastroJobCounters } from './ICadastroImportStore';

/** A tabela dinâmica que cada tipo grava. */
export const KIND_TABLE: Record<CadastroImportKind, 'customers' | 'products' | 'services'> = {
  IMPORT_CUSTOMERS: 'customers',
  IMPORT_PRODUCTS: 'products',
  IMPORT_SERVICES: 'services',
};

const DAY_MS = 24 * 60 * 60 * 1000;

export const previewExpiresAt = (createdAt: Date): Date =>
  new Date(createdAt.getTime() + CADASTRO_IMPORT_PREVIEW_DAYS * DAY_MS);

function toJobResponse(
  job: AccountingDataExchangeJob,
  counts: CadastroRowCount[],
  purged: boolean,
): CadastroImportJobResponse {
  const sum = (match: (c: CadastroRowCount) => boolean) => counts.filter(match).reduce((total, c) => total + c.count, 0);
  const byAction = (action: string) => sum((c) => c.action === action);
  const byStatus = (status: string) => sum((c) => c.status === status);
  return {
    id: job.id,
    kind: job.kind as CadastroImportJobResponse['kind'],
    status: job.status as CadastroImportJobResponse['status'],
    totalRows: job.totalRows,
    validRows: job.validRows,
    invalidRows: job.invalidRows,
    toCreate: byAction('CREATE'),
    toUpdate: byAction('UPDATE'),
    toSkip: byAction('SKIP'),
    committedRows: job.committedRows,
    failedRows: byStatus('FAILED'),
    // Desfazendo (já há linha voltada ou mantida), o que falta são as ainda gravadas.
    remaining:
      byStatus('UNDONE') + byStatus('KEPT') === 0 ? byStatus('VALID') : job.status === 'UNDONE' ? 0 : byStatus('COMMITTED'),
    originalName: job.originalName,
    createdAt: job.createdAt.toISOString(),
    committedAt: job.committedAt?.toISOString() ?? null,
    undoneRows: byStatus('UNDONE'),
    keptRows: byStatus('KEPT'),
    previewExpiresAt: previewExpiresAt(job.createdAt).toISOString(),
    personalDataPurged: purged,
  };
}

/** Os jobs como a API os devolve, com duas consultas para a lista toda (nunca uma por job). */
export async function describeJobs(
  store: ICadastroJobCounters,
  scope: AccountingScope,
  jobs: AccountingDataExchangeJob[],
): Promise<CadastroImportJobResponse[]> {
  if (jobs.length === 0) return [];
  const ids = jobs.map((j) => j.id);
  const [counts, withData] = await Promise.all([
    store.countCadastroRows(scope, ids),
    store.listCadastroJobIdsWithPersonalData(scope, ids),
  ]);
  return jobs.map((job) => toJobResponse(job, counts.filter((c) => c.jobId === job.id), !withData.has(job.id)));
}

export function toRowResponse(row: AccountingDataExchangeRow): CadastroImportRowResponse {
  const { errors, warnings } = decodeRowIssues(row.errorMessage);
  return {
    rowNumber: row.rowNumber,
    status: row.status as CadastroImportRowResponse['status'],
    action: row.action as CadastroImportRowResponse['action'],
    externalCode: row.externalCode,
    warnings,
    errors,
  };
}
