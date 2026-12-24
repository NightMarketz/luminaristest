import type { AccountingDataExchangeJob, AccountingDataExchangeRow } from 'generated/prisma';
import type { AccountingScope } from '../../../accounting/public/accountingScope.types';
import type { CadastroImportKind, CadastroRowCount } from '../../../accounting/public/dataExchange.types';
import type { OpeningStockLoads } from '../../../accounting/public/openingStock';
import type { StockAdjustmentHeader } from '../../../accounting/public/stockAdjustment.types';
import {
  CADASTRO_IMPORT_PREVIEW_DAYS,
  decodeRowIssues,
  type CadastroImportJobResponse,
  type CadastroImportRowResponse,
} from '../../dtos/CadastroImportDto';
import type { ICadastroImportStore } from './ICadastroImportStore';
import { stockLineOf, totalCents } from './stockRows';

/** A tabela dinâmica de cada tipo: a que ele grava, ou os produtos que o estoque inicial aponta. */
export const KIND_TABLE: Record<CadastroImportKind, 'customers' | 'products' | 'services'> = {
  IMPORT_CUSTOMERS: 'customers',
  IMPORT_PRODUCTS: 'products',
  IMPORT_SERVICES: 'services',
  IMPORT_STOCK: 'products',
};

const DAY_MS = 24 * 60 * 60 * 1000;

export const previewExpiresAt = (createdAt: Date): Date =>
  new Date(createdAt.getTime() + CADASTRO_IMPORT_PREVIEW_DAYS * DAY_MS);

function toJobResponse(
  job: AccountingDataExchangeJob,
  counts: CadastroRowCount[],
  purged: boolean,
): Omit<CadastroImportJobResponse, 'stock'> {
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

/**
 * No estoque, quem diz se ele entrou é o ajuste, não o job: uma queda entre os dois, ou um estorno pela tela de estoque, deixa o
 * job para trás. Com ajuste, estado e contagens saem dele.
 */
function withStock(
  job: Omit<CadastroImportJobResponse, 'stock'>,
  uploadedDate: Date | null,
  load: StockAdjustmentHeader | undefined,
): CadastroImportJobResponse {
  if (job.kind !== 'IMPORT_STOCK') return { ...job, stock: null };
  if (!load) {
    const date = uploadedDate?.toISOString().slice(0, 10) ?? '';
    return { ...job, stock: { date, totalCents: null, adjustmentId: null, adjustmentStatus: null, blockedReason: null } };
  }
  const undone = load.status === 'REVERSED';
  return {
    ...job,
    status: undone ? 'UNDONE' : job.invalidRows > 0 ? 'PARTIAL' : 'COMMITTED',
    committedRows: job.validRows,
    failedRows: 0,
    remaining: 0,
    undoneRows: undone ? job.validRows : 0,
    stock: {
      date: load.occurredOn, totalCents: load.valueCents, adjustmentId: load.id, adjustmentStatus: load.status, blockedReason: load.blockedReason,
    },
  };
}

export interface DescribeDeps {
  store: Pick<ICadastroImportStore, 'countCadastroRows' | 'listCadastroJobIdsWithPersonalData' | 'findRowsByJob'>;
  loads: Pick<OpeningStockLoads, 'findByClientKeys'>;
}

/** Os jobs como a API os devolve, com até três consultas para a lista toda (nunca uma por job). */
export async function describeJobs(
  { store, loads }: DescribeDeps,
  scope: AccountingScope,
  jobs: AccountingDataExchangeJob[],
): Promise<CadastroImportJobResponse[]> {
  if (jobs.length === 0) return [];
  const ids = jobs.map((j) => j.id);
  const stockIds = jobs.filter((j) => j.kind === 'IMPORT_STOCK').map((j) => j.id);
  const [counts, withData, loaded] = await Promise.all([
    store.countCadastroRows(scope, ids),
    store.listCadastroJobIdsWithPersonalData(scope, ids),
    // A chave do ajuste é o id do job (`StockImportService`).
    stockIds.length > 0 ? loads.findByClientKeys(scope, stockIds) : new Map<string, StockAdjustmentHeader>(),
  ]);
  return jobs.map((job) =>
    withStock(toJobResponse(job, counts.filter((c) => c.jobId === job.id), !withData.has(job.id)), job.periodStart, loaded.get(job.id)));
}

/** Um job só. No estoque ainda não lançado, com o total das linhas válidas, que a lista não soma. */
export async function describeJob(deps: DescribeDeps, scope: AccountingScope, job: AccountingDataExchangeJob): Promise<CadastroImportJobResponse> {
  const [view] = await describeJobs(deps, scope, [job]);
  if (!view.stock || view.stock.adjustmentId) return view;
  const rows = await deps.store.findRowsByJob(scope, job.id, { status: 'VALID' });
  const known = rows.every((r) => r.normalizedJson !== null);
  return { ...view, stock: { ...view.stock, totalCents: known ? totalCents(rows.map(stockLineOf)) : null } };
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
