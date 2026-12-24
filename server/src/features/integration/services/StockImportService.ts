/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-25 — confirma e desfaz a planilha de estoque inicial. Ela não grava cadastro: vira UM ajuste
 * `OPENING`, criado e estornado pela porta do contábil.
 *
 * atomicUntil: o ajuste e o job fecham em transações separadas, nesta ordem, e o ajuste é a verdade.
 *   commit 1 — ajuste: `create` com `clientKey` = id do job (já é um UUID, um por envio): repetir acha o mesmo ajuste.
 *   commit 2 — job: linhas, estado e auditoria numa transação só, sempre depois de reler o ajuste pela chave.
 *   reconcile — chamar `commit` ou `undo` de novo: ajuste que existe fecha o job, sem prazo e sem esperar a vez. Enquanto isso, a
 *               leitura já responde pelo ajuste (`jobResponse.ts`). Ajuste parado no meio é da tela de estoque: retomar ou desistir.
 */
import type { AccountingDataExchangeJob, AccountingDataExchangeRow, Prisma } from 'generated/prisma';
import { AppError, CadastroImportError, ForbiddenError, ValidationError } from '../../../lib/errors';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import type { CadastroJobStatus } from '../../accounting/public/dataExchange.types';
import type { OpeningStockLoads } from '../../accounting/public/openingStock';
import { CreateStockAdjustmentSchema, type StockAdjustmentHeader } from '../../accounting/public/stockAdjustment.types';
import { encodeRowIssues, type CadastroImportRowError } from '../dtos/CadastroImportDto';
import { CADASTRO_COMMIT_STALE_MS } from './cadastroImport/contracts';
import type { ICadastroAudit, ICadastroImportStore } from './cadastroImport/ICadastroImportStore';
import { previewExpiresAt } from './cadastroImport/jobResponse';
import { refusalIssue, stockLineOf } from './cadastroImport/stockRows';

/** Até 500 linhas marcadas uma a uma, com a máquina cheia: folga sobre os 5 s padrão da transação. */
const MARK_TIMEOUT_MS = 30_000;

type Job = AccountingDataExchangeJob;
type Row = AccountingDataExchangeRow;

export interface IStockImportService {
  commit(scope: AccountingScope, job: Job): Promise<void>;
  undo(scope: AccountingScope, job: Job, reversalDate?: string): Promise<void>;
}

export class StockImportService implements IStockImportService {
  constructor(
    private readonly store: ICadastroImportStore,
    private readonly loads: OpeningStockLoads,
    private readonly audit: ICadastroAudit,
  ) {}

  async commit(scope: AccountingScope, job: Job): Promise<void> {
    // Antes de estado e prazo: se o ajuste existe, o estoque entrou, e só falta o job dizer isso.
    const known = await this.loadOf(scope, job);
    if (known) return this.markLoaded(scope, job, known);
    if (job.status !== 'VALIDATED' && job.status !== 'COMMITTING') throw this.invalidState(job);
    const expiresAt = previewExpiresAt(job.createdAt);
    const rows = await this.store.findRowsByJob(scope, job.id, { status: 'VALID' });
    if (expiresAt < new Date() || rows.some((r) => r.normalizedJson === null)) {
      throw new CadastroImportError({ code: 'PREVIEW_EXPIRED', details: { previewExpiresAt: expiresAt.toISOString() } });
    }
    if (rows.length === 0) throw new ValidationError('Nenhuma linha desta planilha pode entrar no estoque. Corrija o arquivo e envie de novo.');

    // O mesmo contrato da rota do ajuste: o `create` confia que o corpo já passou por ele.
    const body = CreateStockAdjustmentSchema.parse({
      unitId: scope.unitId,
      clientKey: job.id,
      kind: 'OPENING',
      occurredOn: (job.periodStart as Date).toISOString().slice(0, 10),
      lines: rows.map(stockLineOf),
    });

    const stamp = await this.claim(scope, job, { committedById: scope.actorUserId });
    const failure = await this.loads.create(scope, body).then(() => null, (error: unknown) => error);
    // Com erro ou sem ele, quem diz se o estoque entrou é o ajuste, não a resposta da chamada.
    const load = await this.loadOf(scope, job);
    if (load) return this.markLoaded(scope, job, load);
    // Sem ajuste, a regra recusou o documento inteiro; queda, banco ocupado ou falta de permissão não recusam a planilha.
    if (failure instanceof AppError && failure.statusCode < 500 && !(failure instanceof ForbiddenError)) {
      return this.markRefused(scope, job, rows, failure, stamp);
    }
    await this.store.runTransaction(async (tx) => {
      if (!(await this.store.touchCadastroCommit(scope, job.id, stamp, 0, tx))) return; // a vez é de outra chamada
      await this.store.transitionCadastroJob(scope, job.id, { from: ['COMMITTING'], to: 'VALIDATED' }, tx);
    });
    throw failure;
  }

  /** Estorna o ajuste. Recusado (unidade já vendida, mês fechado): o erro sobe com os produtos e nada muda. */
  async undo(scope: AccountingScope, job: Job, reversalDate?: string): Promise<void> {
    let load = await this.loadOf(scope, job);
    if (!load) {
      if (job.status === 'UNDONE') return;
      if (job.status !== 'VALIDATED' && job.status !== 'COMMITTING') throw this.invalidState(job);
      await this.claim(scope, job);
      // Quem tinha a vez pode ter criado o ajuste nesse meio-tempo.
      load = await this.loadOf(scope, job);
    }
    if (load && load.status !== 'REVERSED') {
      if (!reversalDate) throw new ValidationError('Informe a data do estorno.');
      const { status } = await this.loads.reverse(scope, load.id, { unitId: scope.unitId, reversalDate });
      if (status !== 'REVERSED') return; // parou no meio: a resposta mostra o motivo, e repetir com a mesma data retoma
    }
    await this.markUndone(scope, job, load !== undefined);
  }

  private async loadOf(scope: AccountingScope, job: Job): Promise<StockAdjustmentHeader | undefined> {
    return (await this.loads.findByClientKeys(scope, [job.id])).get(job.id);
  }

  private invalidState(job: Job): CadastroImportError {
    return new CadastroImportError({ code: 'INVALID_STATE', details: { status: job.status as CadastroJobStatus } });
  }

  /** Toma a vez na última hora, com tudo já lido: quem ficou parado e a perdeu não chega a lançar. */
  private async claim(scope: AccountingScope, job: Job, data?: { committedById: string }): Promise<Date> {
    const claimed = await this.store.transitionCadastroJob(scope, job.id, {
      from: ['VALIDATED'],
      to: 'COMMITTING',
      staleBefore: new Date(Date.now() - CADASTRO_COMMIT_STALE_MS),
      data,
    });
    if (!claimed) throw new CadastroImportError({ code: 'JOB_BUSY', details: { jobId: job.id } });
    return ((await this.store.findCadastroJob(scope, job.id)) as Job).updatedAt;
  }

  private async markLoaded(scope: AccountingScope, job: Job, load: StockAdjustmentHeader): Promise<void> {
    if (load.status === 'REVERSED') return this.markUndone(scope, job, true);
    await this.store.runTransaction(async (tx) => {
      const to = job.invalidRows > 0 ? 'PARTIAL' : 'COMMITTED';
      const data = { committedRows: job.validRows, committedAt: new Date() };
      // `false` = outra chamada já marcou.
      if (!(await this.store.transitionCadastroJob(scope, job.id, { from: ['VALIDATED', 'COMMITTING'], to, data }, tx))) return;
      const done = { status: 'COMMITTED', targetType: 'STOCK_ADJUSTMENT', targetId: load.id } as const;
      await this.store.updateCadastroRows(scope, job.id, ['VALID'], done, tx);
      await this.record(scope, tx, job, 'cadastro_import.committed', { committedRows: job.validRows, failedRows: 0 });
    });
  }

  private async markUndone(scope: AccountingScope, job: Job, wasLoaded: boolean): Promise<void> {
    await this.store.runTransaction(async (tx) => {
      const from = ['VALIDATED', 'COMMITTING', 'COMMITTED', 'PARTIAL', 'FAILED'] as const;
      if (!(await this.store.transitionCadastroJob(scope, job.id, { from, to: 'UNDONE' }, tx))) return;
      await this.store.updateCadastroRows(scope, job.id, ['VALID', 'COMMITTED'], { status: wasLoaded ? 'UNDONE' : 'SKIPPED' }, tx);
      await this.record(scope, tx, job, 'cadastro_import.undone', { undoneRows: wasLoaded ? job.validRows : 0, keptRows: 0 });
    });
  }

  /** Nada entrou: cada produto que barra leva o motivo dele, e as outras linhas dizem que esperaram por ele. */
  private async markRefused(scope: AccountingScope, job: Job, rows: Row[], failure: AppError, stamp: Date): Promise<void> {
    const productOf = new Map(rows.map((r) => [r.id, stockLineOf(r).productRef]));
    const refusals = new Map((await this.loads.findOpeningRefusals(scope, [...productOf.values()])).map((r) => [r.productRef, r]));
    const others: CadastroImportRowError =
      refusals.size > 0
        ? { field: '', code: 'OTHER_ROW_REFUSED', message: 'Nada entrou no estoque: outra linha desta planilha foi recusada.' }
        : { field: '', code: failure.errorCode ?? 'STOCK_REFUSED', message: failure.message };
    await this.store.runTransaction(async (tx) => {
      if (!(await this.store.touchCadastroCommit(scope, job.id, stamp, 0, tx))) return; // a vez é de outra chamada
      await this.store.transitionCadastroJob(scope, job.id, { from: ['COMMITTING'], to: 'FAILED' }, tx);
      for (const row of rows) {
        const refusal = refusals.get(productOf.get(row.id) as string);
        if (refusal) await this.store.updateRow(scope, row.id, { status: 'FAILED', ...encodeRowIssues([refusalIssue(refusal)]) }, tx);
      }
      await this.store.updateCadastroRows(scope, job.id, ['VALID'], { status: 'FAILED', ...encodeRowIssues([others]) }, tx);
      await this.record(scope, tx, job, 'cadastro_import.committed', { committedRows: 0, failedRows: rows.length });
    }, { timeout: MARK_TIMEOUT_MS });
  }

  private async record(
    scope: AccountingScope,
    tx: Prisma.TransactionClient,
    job: Job,
    eventType: 'cadastro_import.committed' | 'cadastro_import.undone',
    counts: Record<string, number>,
  ): Promise<void> {
    const numbers = Object.fromEntries(Object.entries({ ...counts, remaining: 0 }).map(([k, v]) => [k, String(v)]));
    await this.audit.append(tx, scope, {
      actorUserId: scope.actorUserId,
      eventType,
      targetType: 'data_exchange_job',
      targetId: job.id,
      payload: { jobId: job.id, kind: job.kind, sha256: job.sha256 ?? '', ...numbers },
    });
  }
}
