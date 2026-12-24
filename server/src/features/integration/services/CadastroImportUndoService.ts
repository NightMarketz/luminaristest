/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-17 — desfazer, sem prazo, em lotes de 500.
 *
 * atomicUntil: cada linha fecha sozinha (ver `rowUndo.ts`). Queda no meio deixa o job em `COMMITTING`; sem sinal de vida
 * há 5 minutos, o próximo `undo` retoma. Reconcile = chamar `undo` de novo até `remaining` zerar.
 */
import type { AccountingDataExchangeJob, Prisma } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import { CadastroImportError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import type { CadastroImportKind, CadastroJobStatus } from '../../accounting/public/dataExchange.types';
import type { OpeningStockLoads } from '../../accounting/public/openingStock';
import type { DynamicRowVersionReader } from '../../dynamicTables/public/DynamicRowVersionReader';
import type { DynamicTableReader } from '../../dynamicTables/public/DynamicTableReader';
import type { DynamicTableService } from '../../dynamicTables/public/dynamicTableService';
import { CADASTRO_IMPORT_COMMIT_BATCH, type CadastroImportJobResponse, type UndoCadastroImportDto } from '../dtos/CadastroImportDto';
import type { CadastroImportPolicy } from '../policies/CadastroImportPolicy';
import type { ICadastroUsage } from '../repositories/CadastroUsageRepository';
import { CADASTRO_COMMIT_STALE_MS } from './cadastroImport/contracts';
import type { ICadastroAudit, ICadastroImportStore } from './cadastroImport/ICadastroImportStore';
import { describeJob, KIND_TABLE } from './cadastroImport/jobResponse';
import { undoRow, type RowUndoDeps } from './cadastroImport/rowUndo';
import type { RowWriteTarget } from './cadastroImport/rowWriter';
import type { IDynamicTableWriteEffects } from './IDynamicTableWriteEffects';
import type { IStockImportService } from './StockImportService';

export class CadastroImportUndoService {
  constructor(
    private readonly store: ICadastroImportStore,
    private readonly reader: DynamicTableReader,
    private readonly records: Pick<DynamicTableService, 'updateTableData' | 'deleteTableData'>,
    private readonly versions: DynamicRowVersionReader,
    private readonly policy: CadastroImportPolicy,
    private readonly audit: ICadastroAudit,
    private readonly effects: Pick<IDynamicTableWriteEffects, 'afterDataWrite'>,
    private readonly usage: ICadastroUsage,
    private readonly loads: OpeningStockLoads,
    private readonly stock: Pick<IStockImportService, 'undo'>,
  ) {}

  async undo(user: UserContext, scope: AccountingScope, jobId: string, dto: UndoCadastroImportDto = {}): Promise<CadastroImportJobResponse> {
    const job = await this.store.findCadastroJob(scope, jobId);
    if (!job) throw new NotFoundError('Importação não encontrada.');
    const target = await this.writeTarget(user, scope, job.kind as CadastroImportKind);
    if (job.kind === 'IMPORT_STOCK') {
      await this.stock.undo(scope, job, dto.reversalDate); // um estorno só, não linha a linha
      return this.describe(scope, (await this.store.findCadastroJob(scope, jobId)) as AccountingDataExchangeJob);
    }
    if (dto.reversalDate) throw new ValidationError('A data do estorno só vale para a importação de estoque.');
    // Repetir depois do fim devolve o mesmo resultado.
    if (job.status === 'UNDONE') return this.describe(scope, job);
    if (job.status === 'FAILED') {
      throw new CadastroImportError({ code: 'INVALID_STATE', details: { status: 'FAILED' } });
    }

    let stamp = await this.claim(scope, jobId);
    // Se nada chegar a mudar, o job volta ao que era; depois, fica `PARTIAL` (nada mais a confirmar).
    let release: CadastroJobStatus = job.status === 'COMMITTING' ? 'PARTIAL' : (job.status as CadastroJobStatus);
    const turn = async <T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> => {
      let next: Date | null = null;
      const result = await this.store.runTransaction(async (tx) => {
        next = await this.store.touchCadastroCommit(scope, jobId, stamp, 0, tx);
        if (!next) throw this.busy(jobId);
        return work(tx);
      });
      // Só depois de a tx fechar: se ela voltar, o sinal de vida no banco continua o anterior.
      stamp = next as unknown as Date;
      return result;
    };
    const deps: RowUndoDeps = {
      records: this.records,
      reader: this.reader,
      versions: this.versions,
      usage: this.usage,
      inTurn: turn,
      mark: (row, data, tx) => this.store.updateRow(scope, row.id, data, tx),
    };
    let processed = 0;
    try {
      await turn((tx) => this.store.updateCadastroRows(scope, jobId, ['VALID'], { status: 'SKIPPED' }, tx));
      release = 'PARTIAL';
      const committed = await this.store.findRowsByJob(scope, jobId, { status: 'COMMITTED' });
      // Do fim para o começo, na ordem inversa da gravação.
      for (const row of committed.reverse().slice(0, CADASTRO_IMPORT_COMMIT_BATCH)) {
        await undoRow(deps, target, row);
        processed += 1;
      }
      await turn((tx) => this.finish(scope, job, tx));
    } catch (error) {
      await turn((tx) =>
        this.store.transitionCadastroJob(scope, jobId, { from: ['COMMITTING'], to: release }, tx),
      ).catch(() => undefined); // a vez é de outra chamada: ela cuida do estado
      throw error;
    } finally {
      if (processed > 0) this.effects.afterDataWrite(scope.ownerUserId);
    }
    const after = await this.store.findCadastroJob(scope, jobId);
    return this.describe(scope, after as AccountingDataExchangeJob);
  }

  /** Sobrou linha gravada, o job fica `PARTIAL` (a tela chama de novo); acabou, `UNDONE`. */
  private async finish(
    scope: AccountingScope,
    job: AccountingDataExchangeJob,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const counts = await this.store.countCadastroRows(scope, [job.id], tx);
    const of = (status: string) => counts.filter((c) => c.status === status).reduce((n, c) => n + c.count, 0);
    const remaining = of('COMMITTED');
    const to: CadastroJobStatus = remaining > 0 ? 'PARTIAL' : 'UNDONE';
    await this.store.transitionCadastroJob(scope, job.id, { from: ['COMMITTING'], to }, tx);
    await this.audit.append(tx, scope, {
      actorUserId: scope.actorUserId,
      eventType: 'cadastro_import.undone',
      targetType: 'data_exchange_job',
      targetId: job.id,
      payload: {
        jobId: job.id,
        kind: job.kind,
        sha256: job.sha256 ?? '',
        undoneRows: String(of('UNDONE')),
        keptRows: String(of('KEPT')),
        remaining: String(remaining),
      },
    });
  }

  private describe(scope: AccountingScope, job: AccountingDataExchangeJob): Promise<CadastroImportJobResponse> {
    return describeJob({ store: this.store, loads: this.loads }, scope, job);
  }

  private async writeTarget(user: UserContext, scope: AccountingScope, kind: CadastroImportKind): Promise<RowWriteTarget> {
    const table = await this.reader.tableOf(scope.ownerUserId, KIND_TABLE[kind]);
    if (!table || !this.policy.canImport(user, table)) {
      throw new ForbiddenError('Sem permissão para desfazer neste cadastro.');
    }
    const stockTable = kind === 'IMPORT_PRODUCTS' ? await this.reader.tableOf(scope.ownerUserId, 'productUnits') : null;
    return { user, scope, kind, table, stockTable };
  }

  private busy(jobId: string): CadastroImportError {
    return new CadastroImportError({ code: 'JOB_BUSY', details: { jobId } });
  }

  private async claim(scope: AccountingScope, jobId: string): Promise<Date> {
    const claimed = await this.store.transitionCadastroJob(scope, jobId, {
      from: ['VALIDATED', 'COMMITTED', 'PARTIAL'],
      to: 'COMMITTING',
      staleBefore: new Date(Date.now() - CADASTRO_COMMIT_STALE_MS),
    });
    if (!claimed) throw this.busy(jobId);
    return ((await this.store.findCadastroJob(scope, jobId)) as AccountingDataExchangeJob).updatedAt;
  }
}
