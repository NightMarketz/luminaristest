/**
 * OpeningOverlapService — double-counting guard, direction 2 (BE-INCR-ESTOQUE-COM-VALOR EV-16; ADR-INCR-INVENTORY-AJUSTE D4): an opening
 * balance imported, reversed or redone AFTER a stock adjustment neither counts that stock twice nor leaves it uncounted. PRISMA FIRST-CLASS.
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: one transaction per step of the plan (`domain/openingOverlapPlan`): postEntry(sourceType='inventory.opening_overlap' |
 *              'inventory.opening_uncovered', sourceId=<adjustment>:<n>) or the reversal of a live overlap. Its first statement writes the
 *              adjustment, only while `APPLIED`, and so takes the write lock; the plan made again under it must still ask for that same step
 *              teste: OpeningOverlapService.integration.test.ts › "outra passada, o estorno da carga ou o do balanço entre a conta e o lançamento: a guarda relê sob a trava e não lança a mais"
 *   commit 2 — bandeja: `blockedReason` and the `inventory.opening_overlap` pending item, written when a step stopped and cleared when none
 *              is left. The coverage has no copy to fall behind: it is always read off the ledger
 *              teste: OpeningOverlapService.integration.test.ts › "critério 27: importa, nada é lançado e fica a pendência com o motivo; com data em mês aberto lança uma vez e a pendência fecha"
 *   reconcile — settleUnit(): by state, on every pass, over the units with an applied adjustment (`reconcileOpeningOverlaps`), and right after
 *              an import. An entry already made is in the plan, so nothing is repeated
 *              teste: OpeningOverlapService.integration.test.ts › "queda depois do lançamento: a passada seguinte acha o que existe, não repete e fecha a pendência"
 *   fora da tx — the on-demand accounts are ensured before `postEntry`, create-if-missing, and only once the month is known to be open
 *              teste: OpeningOverlapService.integration.test.ts › "quem nunca usou o ajuste importa como antes: a única consulta a mais é a que diz que não há ajuste"
 */
import { isDeepStrictEqual } from 'node:util';
import type { Prisma } from 'generated/prisma';
import { AppError, ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import { ESTOQUES_CODE } from '../fixtures/ChartOfAccountsFixture';
import { StockAdjustmentMapper } from '../domain/mappers/StockAdjustmentMapper';
import { later, OPENING_GUARD_SOURCE_TYPES, planOpeningCoverage, type CoverageStep } from '../domain/openingOverlapPlan';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { OPENING_BALANCE_IMPORT_SOURCE_TYPE } from '../models/DataExchange.model';
import { INVENTORY_OPENING_OVERLAP_SOURCE_TYPE } from '../models/Inventory.model';
import type { OpeningGuardSummary } from '../dtos/InventoryDto';
import { ADJUSTMENT_BLOCKED_DETAILS, type AdjustmentBlockedReason } from '../models/StockAdjustment.model';
import type { IJournalEntryRepository } from '../repositories/IJournalEntryRepository';
import type { IReconcilePendingRepository } from '../repositories/IReconcilePendingRepository';
import type { IStockAdjustmentRepository } from '../repositories/IStockAdjustmentRepository';
import type { PostingService } from './PostingService';
import type { ReconcilePendingRecorder } from './reconcilePendingRecorder';

/**
 * Steps and re-readings of one run. A load carries up to 500 products, so a real unit has a handful. The import runs this inside the
 * request (about 0.12 s a step): the ceiling keeps the worst case near 12 s, and what is left goes on in the next pass.
 */
const MAX_TURNS = 100;

/** Somebody else moved the ledger or the adjustment after the plan was made: read again. */
class StaleStepError extends Error {}

/** Adjustments touched: guard entries written, stopped by a rule, stopped by a failure. */
export interface OpeningOverlapOutcome {
  settled: number;
  blocked: number;
  failed: number;
  /** What is standing after the pass; absent when nothing is, or the unit has no adjustment. */
  guard?: OpeningGuardSummary;
}

/** A rule of the ledger (not a crash) that stopped a step. */
function blockedReasonOf(error: unknown): AdjustmentBlockedReason | null {
  if (!(error instanceof AppError) || error.statusCode >= 500) return null;
  return error.errorCode === 'ACCOUNTING_PERIOD_NOT_OPEN' ? 'ACCOUNTING_PERIOD_NOT_OPEN' : 'LEDGER_BLOCKED';
}

/** No Policy of its own: called by the import and by the adjustment, after theirs, and by the reconcile, where no person asks. */
export class OpeningOverlapService {
  private readonly mapper = new StockAdjustmentMapper();

  constructor(
    private readonly adjustmentRepo: Pick<IStockAdjustmentRepository, 'findCovering' | 'findUnitsWithApplied' | 'setBlockedReason'>,
    private readonly journalEntryRepo: Pick<IJournalEntryRepository, 'findAccountEffectBySource'>,
    private readonly pendingRepo: Pick<IReconcilePendingRepository, 'findUnresolved' | 'resolvePending'>,
    private readonly pendingRecorder: Pick<ReconcilePendingRecorder, 'record'>,
    private readonly postingService: Pick<PostingService, 'assertPeriodOpenFor' | 'ensureOnDemandAccounts' | 'postEntry' | 'reverseEntry'>,
  ) {}

  /** Every tenant's units with something to guard. Only the reconcile calls it. */
  async listUnits(): Promise<Array<{ ownerUserId: string; unitId: string }>> {
    return (await this.adjustmentRepo.findUnitsWithApplied()).map(({ userId, unitId }) => ({ ownerUserId: userId, unitId }));
  }

  /** Brings the unit's coverage to its opening balance. Never throws: whatever stops an adjustment becomes its pending item. */
  async settleUnit(scope: AccountingScope): Promise<OpeningOverlapOutcome> {
    const outcome: OpeningOverlapOutcome = { settled: 0, blocked: 0, failed: 0 };
    try {
      if ((await this.adjustmentRepo.findCovering(scope)).length === 0) return outcome;
      const { settled, stopped } = await this.run(scope);
      outcome.settled = settled.size;
      for (const [id, error] of stopped) {
        const reason = blockedReasonOf(error);
        outcome[reason ? 'blocked' : 'failed'] += 1;
        await this.park(scope, id, reason, error);
      }
      await this.clear(scope, (id) => !stopped.has(id));
      outcome.guard = await this.summary(scope);
    } catch (error) {
      outcome.failed += 1;
      logger.error('Opening overlap: the unit was not settled, the next pass tries again', { unitId: scope.unitId, error: String(error) });
    }
    return outcome;
  }

  /**
   * The guard entries alive in the unit and what is stopped, for the screens that show them. Never throws: the import it describes is
   * already committed, and a read that fails leaves the field out.
   */
  async summary(scope: AccountingScope): Promise<OpeningGuardSummary | undefined> {
    try {
      const covering = await this.adjustmentRepo.findCovering(scope);
      if (covering.length === 0) return undefined;
      const guards = await this.journalEntryRepo.findAccountEffectBySource(scope, OPENING_GUARD_SOURCE_TYPES, ESTOQUES_CODE);
      const entries = guards
        .filter((e) => e.live)
        .map((e) => ({
          entryId: e.id,
          kind: e.sourceType === INVENTORY_OPENING_OVERLAP_SOURCE_TYPE ? ('compensation' as const) : ('uncovered' as const),
          date: e.date,
          cents: Math.abs(e.netCents),
        }));
      const stopped = new Map(covering.flatMap((a) => (a.applied && a.blockedReason ? [[a.id, a.blockedReason] as const] : [])));
      // A crash leaves no reason on the adjustment, only its pending item.
      for (const item of await this.pendingRepo.findUnresolved(scope)) {
        if (item.sourceType === INVENTORY_OPENING_OVERLAP_SOURCE_TYPE && !stopped.has(item.sourceId)) stopped.set(item.sourceId, item.reasonCode);
      }
      if (entries.length === 0 && stopped.size === 0) return undefined;
      const total = (kind: 'compensation' | 'uncovered') => entries.filter((e) => e.kind === kind).reduce((acc, e) => acc + e.cents, 0);
      return {
        compensatedCents: total('compensation'),
        uncoveredCents: total('uncovered'),
        entries,
        stopped: [...stopped].map(([adjustmentId, reason]) => ({ adjustmentId, reason })),
      };
    } catch (error) {
      logger.error('Opening overlap: could not read what the guard has standing', { unitId: scope.unitId, error: String(error) });
      return undefined;
    }
  }

  /**
   * The same for one adjustment, asked for by a person. `date` moves the entry that stopped to an open month: a closed one, or a day before
   * the stock and the balance existed, is refused and nothing changes. The rule that still stops it stays in `blockedReason`.
   */
  async settleOne(scope: AccountingScope, adjustmentId: string, date?: string): Promise<AdjustmentBlockedReason | null> {
    const step = date && (await this.plan(scope)).find((s) => s.adjustmentId === adjustmentId);
    if (step) {
      if (date < step.date) throw new ValidationError(`A data não pode ser anterior a ${step.date}, o dia mais novo entre o do estoque e o do balanço de abertura.`);
      await this.postingService.assertPeriodOpenFor(scope, date);
    }
    const error = (await this.run(scope, { adjustmentId, date })).stopped.get(adjustmentId);
    const reason = blockedReasonOf(error);
    if (error && !reason) throw error;
    if (reason) await this.adjustmentRepo.setBlockedReason(scope, adjustmentId, reason);
    else await this.clear(scope, (id) => id === adjustmentId);
    return reason;
  }

  /**
   * One step at a time, planning again after each. A stopped adjustment keeps its share reserved and does not hold the others. A step
   * that was executed and is still asked for changed nothing: it stops there instead of being repeated.
   */
  private async run(scope: AccountingScope, only?: { adjustmentId: string; date?: string }): Promise<{ settled: Set<string>; stopped: Map<string, unknown> }> {
    const settled = new Set<string>();
    const stopped = new Map<string, unknown>();
    let done: CoverageStep | undefined;
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      const step = (await this.plan(scope)).find((s) => !stopped.has(s.adjustmentId) && (!only || s.adjustmentId === only.adjustmentId));
      if (!step) return { settled, stopped };
      try {
        if (isDeepStrictEqual(step, done)) throw new Error('O lançamento da guarda já existia e não mudou a cobertura do ajuste.');
        await this.execute(scope, step, later(step.date, only?.date));
        done = step;
        settled.add(step.adjustmentId);
      } catch (error) {
        if (!(error instanceof StaleStepError)) stopped.set(step.adjustmentId, error);
      }
    }
    logger.warn('Opening overlap: too many steps in one run, the next pass goes on', { unitId: scope.unitId });
    return { settled, stopped };
  }

  private async plan(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<CoverageStep[]> {
    const adjustments = await this.adjustmentRepo.findCovering(scope, tx);
    return planOpeningCoverage(adjustments, await this.journalEntryRepo.findAccountEffectBySource(scope, [OPENING_BALANCE_IMPORT_SOURCE_TYPE, ...OPENING_GUARD_SOURCE_TYPES], ESTOQUES_CODE, tx));
  }

  private async execute(scope: AccountingScope, step: CoverageStep, date: string): Promise<void> {
    const guardInTx = async (tx: Prisma.TransactionClient) => {
      const applied = await this.adjustmentRepo.setBlockedReason(scope, step.adjustmentId, null, tx);
      if (!applied || !(await this.plan(scope, tx)).some((s) => isDeepStrictEqual(s, step))) throw new StaleStepError();
    };
    if (step.action === 'reverse') {
      const reason = 'Ajuste do sistema: o balanço que contava este estoque foi estornado';
      await this.postingService.reverseEntry(scope, { automaticWriter: true, unitId: scope.unitId, lancamentoId: step.entryId, reversalPostingDate: date, reason }, { guardInTx });
      return;
    }
    await this.postingService.assertPeriodOpenFor(scope, date);
    await this.postingService.ensureOnDemandAccounts(scope);
    await this.postingService.postEntry(scope, this.mapper.mapGuard(scope.unitId, { ...step, date }), { guardInTx });
  }

  /** An adjustment being reversed meanwhile needs no item: the reversal undoes its guard entries. */
  private async park(scope: AccountingScope, adjustmentId: string, reason: AdjustmentBlockedReason | null, error: unknown): Promise<void> {
    if (reason && !(await this.adjustmentRepo.setBlockedReason(scope, adjustmentId, reason))) return;
    const reasonDetail = reason ? ADJUSTMENT_BLOCKED_DETAILS[reason] : error instanceof Error ? error.message : String(error);
    await this.pendingRecorder.record(scope, { sourceType: INVENTORY_OPENING_OVERLAP_SOURCE_TYPE, sourceId: adjustmentId, reasonCode: reason ?? 'FAILED', reasonDetail, alert: 'none' });
  }

  /** What stopped before and has no step left. Writes only what is still marked. */
  private async clear(scope: AccountingScope, isDone: (adjustmentId: string) => boolean): Promise<void> {
    for (const a of await this.adjustmentRepo.findCovering(scope)) {
      if (a.applied && a.blockedReason && isDone(a.id)) await this.adjustmentRepo.setBlockedReason(scope, a.id, null);
    }
    for (const { sourceType, sourceId } of await this.pendingRepo.findUnresolved(scope)) {
      if (sourceType === INVENTORY_OPENING_OVERLAP_SOURCE_TYPE && isDone(sourceId)) await this.pendingRepo.resolvePending(scope, sourceType, sourceId);
    }
  }
}
