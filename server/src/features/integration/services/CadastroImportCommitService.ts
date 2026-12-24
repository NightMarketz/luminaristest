/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-12 — confirma a prévia em lotes de 500.
 *
 * atomicUntil: cada linha é UMA transação (registro, preço, marca da linha e contador do job). O lote não é atômico:
 * queda no meio deixa o job em `COMMITTING`, e o próximo `commit` retoma da primeira linha ainda `VALID` (sem sinal de
 * vida há 5 minutos, outra chamada toma a vez). Reconcile = chamar `commit` de novo.
 */
import type { AccountingDataExchangeJob, AccountingDataExchangeRow } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import { CadastroImportError, ForbiddenError, NotFoundError } from '../../../lib/errors';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import type { CadastroImportKind, CadastroJobStatus } from '../../accounting/public/dataExchange.types';
import type { OpeningStockLoads } from '../../accounting/public/openingStock';
import type { DynamicRowVersionReader } from '../../dynamicTables/public/DynamicRowVersionReader';
import type { DynamicTableReader } from '../../dynamicTables/public/DynamicTableReader';
import type { DynamicTableService } from '../../dynamicTables/public/dynamicTableService';
import { CADASTRO_IMPORT_COMMIT_BATCH, encodeRowIssues, decodeRowIssues, type CadastroImportJobResponse } from '../dtos/CadastroImportDto';
import type { CadastroImportPolicy } from '../policies/CadastroImportPolicy';
import { CADASTRO_COLUMNS } from './cadastroImport/columns';
import type { ICadastroAudit, ICadastroImportStore } from './cadastroImport/ICadastroImportStore';
import { describeJob, KIND_TABLE, previewExpiresAt } from './cadastroImport/jobResponse';
import { CADASTRO_COMMIT_STALE_MS } from './cadastroImport/contracts';
import { refusalOf } from './cadastroImport/rowRefusal';
import { writeRow, type RowWriteTarget } from './cadastroImport/rowWriter';
import type { ICadastroImportRetentionService } from './CadastroImportRetentionService';
import type { IDynamicTableWriteEffects } from './IDynamicTableWriteEffects';
import type { IStockImportService } from './StockImportService';

export class CadastroImportCommitService {
  constructor(
    private readonly store: ICadastroImportStore,
    private readonly reader: DynamicTableReader,
    private readonly records: Pick<DynamicTableService, 'createTableData' | 'updateTableData'>,
    private readonly versions: DynamicRowVersionReader,
    private readonly policy: CadastroImportPolicy,
    private readonly audit: ICadastroAudit,
    private readonly effects: Pick<IDynamicTableWriteEffects, 'afterDataWrite'>,
    private readonly retention: Pick<ICadastroImportRetentionService, 'releaseFile'>,
    private readonly loads: OpeningStockLoads,
    private readonly stock: Pick<IStockImportService, 'commit'>,
  ) {}

  async commit(user: UserContext, scope: AccountingScope, jobId: string): Promise<CadastroImportJobResponse> {
    const job = await this.store.findCadastroJob(scope, jobId);
    if (!job) throw new NotFoundError('Importação não encontrada.');
    const target = await this.writeTarget(user, scope, job.kind as CadastroImportKind);
    if (job.kind === 'IMPORT_STOCK') {
      await this.stock.commit(scope, job); // um ajuste só, não linha a linha
      return this.close(scope, jobId);
    }
    // Depois do fim, nada é gravado.
    if (job.status === 'COMMITTED' || job.status === 'PARTIAL') return this.describe(scope, job);
    if (job.status === 'FAILED' || job.status === 'UNDONE') {
      const details = { status: job.status as CadastroJobStatus };
      throw new CadastroImportError({ code: 'INVALID_STATE', details });
    }
    const expiresAt = previewExpiresAt(job.createdAt);
    if (expiresAt < new Date()) throw this.expired(expiresAt);

    let stamp = await this.claim(scope, jobId);
    let written = 0;
    try {
      const rows = await this.store.findNextValidRows(scope, jobId, CADASTRO_IMPORT_COMMIT_BATCH);
      // A limpeza pode ter passado entre a checagem do prazo e aqui: linha sem os dados não se grava.
      if (rows.some((r) => r.normalizedJson === null)) throw this.expired(expiresAt);
      for (const row of rows) {
        stamp = await this.commitRow(scope, target, job, row, stamp);
        written += 1;
      }
      await this.finish(scope, job, stamp, written);
    } catch (error) {
      await this.release(scope, jobId, stamp);
      throw error;
    } finally {
      if (written > 0) this.effects.afterDataWrite(scope.ownerUserId);
    }
    return this.close(scope, jobId);
  }

  private async close(scope: AccountingScope, jobId: string): Promise<CadastroImportJobResponse> {
    const after = (await this.store.findCadastroJob(scope, jobId)) as AccountingDataExchangeJob;
    await this.retention.releaseFile(after);
    return this.describe(scope, after);
  }

  private describe(scope: AccountingScope, job: AccountingDataExchangeJob): Promise<CadastroImportJobResponse> {
    return describeJob({ store: this.store, loads: this.loads }, scope, job);
  }

  private expired(expiresAt: Date): CadastroImportError {
    const details = { previewExpiresAt: expiresAt.toISOString() };
    return new CadastroImportError({ code: 'PREVIEW_EXPIRED', details });
  }

  private async writeTarget(user: UserContext, scope: AccountingScope, kind: CadastroImportKind): Promise<RowWriteTarget> {
    const table = await this.reader.tableOf(scope.ownerUserId, KIND_TABLE[kind]);
    if (!table || !this.policy.canImport(user, table)) {
      throw new ForbiddenError('Sem permissão para importar neste cadastro.');
    }
    const stockTable = kind === 'IMPORT_PRODUCTS' ? await this.reader.tableOf(scope.ownerUserId, 'productUnits') : null;
    return { user, scope, kind, table, stockTable };
  }

  /** Toma a vez e devolve o sinal de vida (`updatedAt`) que só esta chamada conhece. */
  private async claim(scope: AccountingScope, jobId: string): Promise<Date> {
    const claimed = await this.store.transitionCadastroJob(scope, jobId, {
      from: ['VALIDATED'],
      to: 'COMMITTING',
      staleBefore: new Date(Date.now() - CADASTRO_COMMIT_STALE_MS),
      data: { committedById: scope.actorUserId },
    });
    if (!claimed) throw this.busy(jobId);
    const job = await this.store.findCadastroJob(scope, jobId);
    return (job as AccountingDataExchangeJob).updatedAt;
  }

  private busy(jobId: string): CadastroImportError {
    return new CadastroImportError({ code: 'JOB_BUSY', details: { jobId } });
  }

  private async commitRow(
    scope: AccountingScope,
    target: RowWriteTarget,
    job: AccountingDataExchangeJob,
    row: AccountingDataExchangeRow,
    stamp: Date,
  ): Promise<Date> {
    const deps = { store: this.store, records: this.records, reader: this.reader, versions: this.versions };
    try {
      return await this.store.runTransaction(async (tx) => {
        // Primeira escrita da tx: confere que a vez ainda é desta chamada e trava as concorrentes.
        const writes = row.action === 'SKIP' ? 0 : 1;
        const next = await this.store.touchCadastroCommit(scope, job.id, stamp, writes, tx);
        if (!next) throw this.busy(job.id);
        const outcome = await writeRow(deps, target, row, tx);
        await this.store.updateRow(scope, row.id, outcome, tx);
        return next;
      });
    } catch (error) {
      const labels = target.table.schema.fields;
      const refusal = refusalOf(error, CADASTRO_COLUMNS[target.kind], (label) => labels.find((f) => f.label === label)?.name);
      if (!refusal) throw error;
      // A transação da linha voltou inteira: a marca `FAILED` é outra, curta.
      return this.store.runTransaction(async (tx) => {
        const next = await this.store.touchCadastroCommit(scope, job.id, stamp, 0, tx);
        if (!next) throw this.busy(job.id);
        const { warnings } = decodeRowIssues(row.errorMessage);
        await this.store.updateRow(scope, row.id, { status: 'FAILED', ...encodeRowIssues([refusal], warnings) }, tx);
        return next;
      });
    }
  }

  /** Fim do lote: sobrou linha, volta a `VALIDATED`; acabou, `COMMITTED` ou `PARTIAL` (decisão comum 3). */
  private async finish(scope: AccountingScope, job: AccountingDataExchangeJob, stamp: Date, processed: number): Promise<void> {
    const counts = await this.store.countCadastroRows(scope, [job.id]);
    const of = (status: string) => counts.filter((c) => c.status === status).reduce((n, c) => n + c.count, 0);
    const remaining = of('VALID');
    const status: CadastroJobStatus =
      remaining > 0 ? 'VALIDATED' : of('INVALID') + of('FAILED') > 0 ? 'PARTIAL' : 'COMMITTED';
    await this.store.runTransaction(async (tx) => {
      if (!(await this.store.touchCadastroCommit(scope, job.id, stamp, 0, tx))) throw this.busy(job.id);
      const data = remaining > 0 ? {} : { committedAt: new Date() };
      await this.store.transitionCadastroJob(scope, job.id, { from: ['COMMITTING'], to: status, data }, tx);
      if (processed === 0) return;
      await this.audit.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: 'cadastro_import.committed',
        targetType: 'data_exchange_job',
        targetId: job.id,
        payload: {
          jobId: job.id,
          kind: job.kind,
          sha256: job.sha256 ?? '',
          committedRows: String(of('COMMITTED')),
          failedRows: String(of('FAILED')),
          remaining: String(remaining),
        },
      });
    });
  }

  /** Erro no meio do lote: devolve a vez já, se ainda for desta chamada (senão a outra continua). */
  private async release(scope: AccountingScope, jobId: string, stamp: Date): Promise<void> {
    await this.store.runTransaction(async (tx) => {
      if (!(await this.store.touchCadastroCommit(scope, jobId, stamp, 0, tx))) return;
      await this.store.transitionCadastroJob(scope, jobId, { from: ['COMMITTING'], to: 'VALIDATED' }, tx);
    });
  }
}
