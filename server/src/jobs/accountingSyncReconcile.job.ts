/**
 * accountingSyncReconcile — durability backbone for AccountingSync (Incremento B).
 *
 * The live triggers (CRM controller / DynamicTable controllers, post-commit) are best-effort:
 * if the accounting effect fails after the source fact commits, it is missing. This job
 * re-drives every pending source fact idempotently. It is a HARD requirement — without it a
 * failed post is lost.
 *
 * CRM pass (ADR-CRM-AR-SEAM): a `Won` opportunity no longer posts directly to the ledger — it
 * creates a Contas a Receber via CrmReceivableBridge (recognition D 1.1.5 / C 3.1; settlement
 * is the human-registered receipt in the AR module). The bridge owns both idempotency guards
 * (legacy direct entry + tombstone-aware receivable lookup).
 *
 * Each core `reconcile*(deps)` is pure over injected collaborators (unit-tested);
 * `runAccountingSyncReconcile()` is the thin production wiring.
 *
 * TRAILING WATERMARK (BRIEF-W2-F, F6): every DynamicTable listing below used to scan the
 * source table's ENTIRE lifetime population every tick (no time filter at all) — the only
 * thing making that affordable is idempotency (`hasExistingEntry`/`findMovement`/status
 * checks), not a filter on novelty. `withReconcileWatermark` narrows each listing to rows
 * touched since a persisted `watermarkAt`, WITHOUT weakening the "never skip an eligible row"
 * invariant:
 *   - the watermark is the START of the run minus `OVERLAP_MS`, never the newest `updatedAt`
 *     SEEN among the rows read. A "max value seen" cursor is unsafe here: SQLite runs with
 *     `PRAGMA busy_timeout = 5000` (server/src/lib/prisma.ts) — a write can queue up to 5s
 *     behind a lock before it commits, so a later-committing write can carry an EARLIER
 *     `updatedAt` than one that raced ahead of it and already advanced the cursor. Filtering
 *     by "run start minus a safety margin" instead makes that ordering irrelevant: as long as
 *     `OVERLAP_MS` covers the worst-case commit-vs-timestamp skew, every row is caught by
 *     SOME tick's window before the watermark can pass it;
 *   - the new watermark is persisted ONLY after every pass below has returned without an
 *     unhandled exception (see `withReconcileWatermark`) — a round that dies partway leaves
 *     the watermark untouched, so the next run re-scans the same window instead of silently
 *     losing whatever the dead round didn't reach.
 * Absent watermark (first run post-deploy, or the row was never created) = EPOCH = full scan,
 * byte-identical to the pre-watermark behavior.
 *
 * KNOWN RESIDUAL — CLOSED by F-W2F-4 (ratified 2026-09-01, opção 1), then SUPERSEDED by
 * F-W2F-3/5 (2026-09-03, BE-INCR-RECONCILE-PENDING-brief.md, "Fork 1" — não fork, correção pós-
 * review: literal das duas cédulas mostra a questão já fechada como (B) Substitui). ESTE
 * PARÁGRAFO DESCREVE O MECANISMO ANTIGO, mantido por histórico — o mecanismo ATUAL está no
 * JSDoc de `withReconcileWatermark`, mais abaixo. An item that fails in isolation
 * (`summary.failed++`, batch continues — see each pass' catch block) used to silently drop out
 * of every future scan once the OLD unbounded-scan retry window closed (roughly `OVERLAP_MS`
 * after the row was last written), because the persisted watermark advanced right past it
 * regardless of the failure. `withReconcileWatermark` used to hold the watermark at its OLD
 * value for the whole round whenever `summary.failed > 0` — a safe instance of the ratified
 * `min(runStartAt - OVERLAP_MS, updatedAt da falha mais antiga)` formula, so a fault-isolated
 * item stayed inside every future scan's window until it stopped failing. SUPERSEDED because the
 * owner rejected holding the watermark as the shape of the fix (`CEDULA-DECISAO-2026-08-31.md`
 * §B², EMENDA de 2026-09-03: "Contra a recomendação (mecânica do F-W2F-4)"): the watermark now
 * ALWAYS advances (`runStartAt - OVERLAP_MS`, incondicional), and every item that falls into
 * `failed` OR `blocked` (any `reasonCode`, incl. `MAX_CENTS_EXCEEDED` — Fork 1-R, ratificado
 * "incluir" em `CEDULA-DECISAO-2026-09-07-forks-sdd.md`) is captured as a row in
 * `reconcile_pending_items` (Fork 2-b, the `onPending`/`onResolved` callbacks threaded through
 * every pass below) instead of relying on the watermark to keep it in view. The ONE case that
 * still holds the watermark is a NEW, narrower one — see Fork 5 / `pendingWriteFailed` in
 * `withReconcileWatermark`'s JSDoc: a failure writing the CAPTURE ROW itself, not a failure in
 * the item being reconciled.
 *
 * F-W2F-3 (accepted by the owner, 2026-08-30): the window-with-overlap design closes the
 * delayed-commit-under-contention failure mode above, but it assumes no write EXTERNAL to
 * this process (a direct DB import, an admin script, a future read replica) ever sets
 * `updatedAt` to a moment BEFORE the watermark at the instant that write becomes visible here.
 * Today that assumption holds only by the ABSENCE of any `$executeRaw` against
 * `dynamic_table_data` in this codebase — it is not enforced by a schema constraint.
 */

import prisma from '../lib/prisma';
import { ISS_RETIDO_SOURCE_TYPE, type IssRetidoResultado } from '../features/accounting/services/IssRetidoContabilService';
import { logger } from '../lib/logger';
import { getFactory } from '../lib/factory';
import { resolveAccountingScopeInternal } from '../features/platform/public/resolveAccountingScopeInternal';
import type { AccountingScope } from '../features/platform/public/accountingScope.types';
import { LEDGER_STATUSES } from '../features/accounting/models/ledgerStatus';
import { centsFromDb } from '../features/platform/public/money';
import {
  buildSaleFinalizedEvent,
  buildSaleCogsEvent,
  buildSaleReturnedEvent,
  buildSaleSettledEvent,
  buildSalePackageSoldEvent,
  buildSalePackageExpiredEvent,
} from '../features/accounting/ports/AccountingSyncPort';
import { AppError, AccountingPeriodNotOpenError, NoMapperForUnitError, PackageConsumptionPendingError, PackageOriginReversedError } from '../lib/errors';
import { AccountingPeriodRepository } from '../features/accounting/repositories/AccountingPeriodRepository';
import { scopeToday } from '../features/platform/public/dates';
import type { ExpireDueResult } from '../features/packages/services/PackageBalanceService';
import {
  expiresOnFromDb,
  expiryCompetence,
  expiryMovementKey,
  isDueForExpiry,
  parseExpiryMovementKey,
} from '../features/packages/models/validity';
import type {
  CrmBridgeOutcome,
  WonOpportunityFact,
} from '../features/accounting/services/bridges/CrmReceivableBridge';
import type { AccountingEvent, SyncResult } from '../features/accounting/ports/AccountingSyncPort';
import { syncSkipErrorCode } from '../features/accounting/ports/AccountingSyncPort';
import { JournalEntryRepository } from '../features/accounting/repositories/JournalEntryRepository';
import { PackageBalanceRepository } from '../features/packages/repositories/PackageBalanceRepository';
import { loadPackageValidityDays, loadSaleRevenueLines, loadSalePackageInfo, loadSaleTomadorTipo } from '../features/accounting/services/bridges/saleItems';
import { ledgerDays, reconcileReceitaFiscalRecebimentos, recebimentoSaleFromRow } from '../features/accounting/services/bridges/ReceitaFiscalRecebimentoBridge';
import type { PackageCreditCommand } from '../features/packages/services/PackageBalanceService';
import { saleDayAsWritten } from '../features/platform/public/dates';
import { JCP_CANCEL_PENDING_SOURCE_TYPE, JCP_LANCAMENTO_PENDING_SOURCE_TYPE } from '../features/accounting/models/interestOnEquity';
import { PROFIT_DISTRIBUTION_CANCEL_PENDING_SOURCE_TYPE, PROFIT_DISTRIBUTION_LANCAMENTO_PENDING_SOURCE_TYPE } from '../features/accounting/models/profitDistribution';
import { SUBLEDGER_SETTLEMENT_PENDING_SOURCE_TYPE } from '../features/accounting/models/Payable.model';
import type { CancelRedriveResult } from '../features/accounting/services/reconcilePendingRecorder';
import type { ProductLine } from '../features/accounting/services/bridges/saleItems';
import { ReconcilePendingRepository } from '../features/accounting/repositories/ReconcilePendingRepository';
import type { ReconcilePendingReasonCodeValue } from '../features/accounting/dtos/ReconcilePendingDto';
import { INVENTORY_ADJUSTMENT_SOURCE_TYPE, INVENTORY_OPENING_OVERLAP_SOURCE_TYPE } from '../features/accounting/models/Inventory.model';
import { ADJUSTMENT_BLOCKED_DETAILS, ADJUSTMENT_INTENT_STATUSES, type AdjustmentBlockedReason, type StalledStockAdjustment } from '../features/accounting/models/StockAdjustment.model';
import type { StockAdjustmentResponse } from '../features/accounting/dtos/StockAdjustmentDto';
import type { OpeningOverlapService } from '../features/accounting/services/OpeningOverlapService';
import { PACOTES_PRE_PAGOS_CODE } from '../features/accounting/fixtures/ChartOfAccountsFixture';
import { roundReaisToCents } from '../lib/decimalMoney';

/**
 * BE-INCR-RECONCILE-PENDING (nó C7, Fork 2-b) — one item newly/still pending after a pass'
 * classification. Reported to `onPending` at the SAME point each pass already logged
 * `summary.failed++`/`summary.blocked++` — never a parallel reclassification (Fork 2-c rejected).
 */
export interface ReconcilePendingCaptureItem {
  ownerUserId: string;
  unitId: string;
  sourceType: string;
  sourceId: string;
  reasonCode: ReconcilePendingReasonCodeValue;
  reasonDetail: string;
}

/**
 * Reporter pair threaded through every reconcile pass' Deps (Fork 2-b). Both are OPTIONAL so
 * every existing unit test of the 8 passes keeps compiling unchanged when it does not care about
 * pending capture. `reportPending` is on the FORK 5 hot path (its failure must be visible to the
 * caller, see `pendingWriteFailed` below); `reportResolved` is best-effort bookkeeping, so a pass
 * catches its own rejection internally and never lets it affect `ReconcileSummary`.
 */
export interface ReconcileOutcomeReporter {
  /**
   * A capture WRITE failing must propagate to the pass' catch block (FORK 5-b): it is the ONLY
   * remaining protection for a failed/blocked item now that the watermark no longer holds by
   * `failed`/`blocked` (Fork 1). Passes call this and catch ONLY the write failure themselves,
   * incrementing `summary.pendingWriteFailed` — never swallow it silently (that would be the
   * rejected Fork 5-c: "loga e segue, marca avança normalmente").
   */
  reportPending?: (item: ReconcilePendingCaptureItem) => Promise<void>;
  /**
   * Best-effort: resolves any existing pending row for this identity when the pass finds the
   * SAME item synced or an idempotent hit (checklist item 5). A rejection here is logged and
   * swallowed by the pass itself — it is bookkeeping cleanup, not the data-loss-risk path FORK 5
   * protects; a stale "pending" row left behind self-heals the next time this item succeeds.
   */
  reportResolved?: (item: {
    ownerUserId: string;
    unitId: string;
    sourceType: string;
    sourceId: string;
  }) => Promise<void>;
}

/** A `Won` opportunity normalized from its DynamicTable row, with its owning tenant. */
export interface WonOpportunity {
  /** Tenant that owns the source table — becomes owner AND actor in the re-drive. */
  ownerUserId: string;
  opportunityId: string;
  unitId: string;
  amount: number;
  occurredAt: string;
  label: string;
  /** Scoped ref to the CRM account row (relation id), when present. */
  accountRef?: string;
}

export interface CrmReceivableReconcileDeps extends ReconcileOutcomeReporter {
  listWonOpportunities: () => Promise<WonOpportunity[]>;
  /** CrmReceivableBridge.bookWonOpportunity — owns money guards + both idempotency guards. */
  book: (scope: AccountingScope, fact: WonOpportunityFact) => Promise<CrmBridgeOutcome>;
}

export interface ReconcileSummary {
  total: number;
  synced: number;
  idempotentHits: number;
  failed: number;
  /**
   * Deliberately deferred items (NOT failures):
   *  - settlement pass (Incremento D / D1): sales Finalized+Paid whose opening entry is not yet
   *    booked — left for a later run once it exists;
   *  - ANY sync pass (Council 1.5): events rejected by a skip-listed deterministic code —
   *    ACCOUNTING_PERIOD_NOT_OPEN (defers until the period reopens) or MAX_CENTS_EXCEEDED
   *    (POISON: can never succeed until the source amount is fixed; classifying it here keeps
   *    the re-drive from looping it as a retriable failure every cycle), or NO_MAPPER_FOR_UNIT
   *    (F-I5-3 a: no mapper for (unit, event) — the pending row is the signal), or UNKNOWN_EVENT_KEY
   *    (no kit declares the event; owner decision D-2026-10-14 L-2).
   * Optional so passes without occurrences keep their exact 4-field summary unchanged.
   */
  blocked?: number;
  /**
   * FORK 5-b (BE-INCR-RECONCILE-PENDING) — count of items whose `reportPending` WRITE itself
   * failed (infra failure on `reconcile_pending_items`, not a failure of the item being
   * reconciled). Distinct from `failed`/`blocked`: those items are captured and safe; a
   * `pendingWriteFailed` item has NO row anywhere — `withReconcileWatermark` holds the watermark
   * back when this is `> 0`, the one narrow case (post Fork 1) that still does. Optional so every
   * pass without a `reportPending` dep (or with zero write failures) keeps its summary unchanged.
   */
  pendingWriteFailed?: number;
}

/**
 * Shared poison/defer classifier for the sync passes (Council 1.5). Returns the skip-listed
 * code (period-closed / MAX_CENTS / no-mapper / unknown-event) or null. On a hit the pass counts the item as BLOCKED and
 * warns — the batch continues and the item is never spun as a retriable failure.
 */
function classifyBlockedSyncError(error: unknown): string | null {
  return syncSkipErrorCode(error);
}

// ───────────────────────────────────────────────────────────────────────────
// BE-INCR-RECONCILE-PENDING (nó C7) — shared reporter wiring for every pass' catch block
// (Fork 2-b `onPending`/`onResolved`, Fork 5-b `pendingWriteFailed`). Two tiny helpers so all 8
// call sites share ONE isolation behavior instead of re-deciding it locally 8 times.
// ───────────────────────────────────────────────────────────────────────────

/**
 * Attempts `reportPending`; on a write failure, increments `summary.pendingWriteFailed` and logs
 * — NEVER lets the write failure propagate out of the caller's catch block (FORK 5-b: preserves
 * "Isolated failure must NOT stop the batch" — rejected FORK 5-a would have broken that by
 * throwing here). No-op when the pass' deps did not wire a `reportPending`.
 */
async function reportPendingSafely(
  reportPending: ReconcileOutcomeReporter['reportPending'],
  summary: ReconcileSummary,
  item: ReconcilePendingCaptureItem,
): Promise<void> {
  if (!reportPending) return;
  try {
    await reportPending(item);
  } catch (writeError) {
    summary.pendingWriteFailed = (summary.pendingWriteFailed ?? 0) + 1;
    logger.error(
      'Reconcile pending-item capture write failed — item has NO record anywhere (FORK 5-b)',
      {
        sourceType: item.sourceType,
        sourceId: item.sourceId,
        reasonCode: item.reasonCode,
        error: writeError instanceof Error ? writeError.message : String(writeError),
      },
    );
  }
}

/**
 * Best-effort resolve (checklist item 5): a rejection here is logged and swallowed — it is
 * bookkeeping cleanup, not the data-loss-risk path FORK 5 protects. A stale "pending" row left
 * behind self-heals the next time this SAME item is found synced/idempotent.
 */
async function reportResolvedSafely(
  reportResolved: ReconcileOutcomeReporter['reportResolved'],
  item: { ownerUserId: string; unitId: string; sourceType: string; sourceId: string },
): Promise<void> {
  if (!reportResolved) return;
  try {
    await reportResolved(item);
  } catch (error) {
    logger.warn(
      'Reconcile pending-item resolve failed — best-effort, item stays pending until next success',
      { ...item, error: error instanceof Error ? error.message : String(error) },
    );
  }
}

// ───────────────────────────────────────────────────────────────────────────
// Trailing watermark (BRIEF-W2-F, F6) — see the module docstring for the design rationale.
// ───────────────────────────────────────────────────────────────────────────

/** Single global cursor row (F-W2F-2: no per-tenant/per-pass split — all 8 passes always run
 *  together, sequentially, in the same tick, so a finer-grained cursor would add complexity
 *  with no observed benefit). */
export const RECONCILE_WATERMARK_JOB = 'accounting_sync_reconcile';

/**
 * Overlap margin (F-W2F-1): 180x SQLite's documented `busy_timeout` ceiling (5000ms, see
 * `server/src/lib/prisma.ts`) — a generous but UNMEASURED starting point (no real production
 * lock-contention data backs this number), named + exported so it is trivial to retune once
 * that data exists. Do not inline this value at any call site.
 */
export const OVERLAP_MS = 15 * 60 * 1000; // 15 minutes

/** Watermark used when no row has ever been persisted (first run post-deploy) — makes
 *  `updatedAt >= EPOCH` match every row, i.e. a full scan identical to the pre-watermark
 *  behavior. Exported for tests. */
export const RECONCILE_WATERMARK_EPOCH = new Date(0);

export interface ReconcileWatermarkDeps {
  /** Reads the persisted watermark; `null` when absent (first run, or the row was never created). */
  getWatermark: () => Promise<Date | null>;
  /** Persists the new watermark. Called ONLY when `runPasses` resolves without throwing. */
  setWatermark: (watermarkAt: Date) => Promise<void>;
  /** Injectable clock (returns the run's start instant) for deterministic tests. */
  now: () => Date;
}

/**
 * Wraps one reconciliation round with the trailing watermark. Reads the persisted watermark
 * (EPOCH on the first run), runs `runPasses(watermarkAt)`, and — ONLY if it resolves without
 * throwing — advances the watermark, UNLESS the round reports a pending-CAPTURE write failure
 * (FORK 5-b, see below), in which case it stays at `watermarkAt`.
 *
 * GUARD: if `runPasses` throws (a whole-round failure — not the per-item fault isolation each
 * pass already does internally), `setWatermark` is never called: the watermark stays exactly
 * where it was, so the NEXT run re-scans the same `[watermarkAt, now]` window instead of
 * silently skipping whatever the failed round never reached.
 *
 * F-W2F-4 (ratified 2026-09-01, opção 1) is SUPERSEDED (BE-INCR-RECONCILE-PENDING-brief.md,
 * "Fork 1" — not a fork, correction post-review: the two cédulas literally already decide (B)
 * Substitui): the watermark no longer holds by `summary.failed > 0` — every failed/blocked item
 * is now captured as a row in `reconcile_pending_items` instead (Fork 2-b, `onPending` below),
 * which is a STRONGER guarantee than holding the watermark ever was (a captured row survives
 * forever, not just until the next successful round; it is also individually re-scannable via
 * the rescan command instead of waiting for the bulk window to catch it again).
 *
 * FORK 5-b (`pendingWriteFailed`, RATIFICADO via delegação em CEDULA-DECISAO-2026-09-07-forks-sdd.md):
 * the ONE case that still holds the watermark is narrower than the old one — not "an item failed
 * in the ledger" (that is now captured, see above) but "the CAPTURE ROW ITSELF failed to write".
 * When that happens the item has NO record anywhere (the ledger attempt failed AND the only proof
 * of that — the pending row — also failed to persist), so holding the watermark is the last
 * remaining safety net, exactly as it was for `failed` before Fork 1 superseded that use. This
 * preserves the existing "Isolated failure must NOT stop the batch" invariant in every pass' catch
 * block (rejected Fork 5-a would have broken it by propagating the write failure out of the loop).
 */
export async function withReconcileWatermark(
  deps: ReconcileWatermarkDeps,
  runPasses: (updatedAtFrom: Date) => Promise<ReconcileSummary>,
): Promise<ReconcileSummary> {
  const watermarkAt = (await deps.getWatermark()) ?? RECONCILE_WATERMARK_EPOCH;
  const runStartAt = deps.now();
  const summary = await runPasses(watermarkAt);
  const nextWatermarkAt =
    (summary.pendingWriteFailed ?? 0) > 0
      ? watermarkAt
      : new Date(runStartAt.getTime() - OVERLAP_MS);
  await deps.setWatermark(nextWatermarkAt);
  return summary;
}

/**
 * Re-drive every Won opportunity lacking its Contas a Receber (ADR-CRM-AR-SEAM). The bridge is
 * the idempotency authority (legacy direct entry / existing-or-tombstoned receivable both count
 * as idempotent hits). Deterministic skip-listed codes (period-closed — incl. the bridge's R2
 * preflight — / MAX_CENTS poison) classify as BLOCKED. Fault-isolated: an isolated failure is
 * logged and the batch continues.
 */
export async function reconcileCrmReceivables(
  deps: CrmReceivableReconcileDeps,
): Promise<ReconcileSummary> {
  const opportunities = await deps.listWonOpportunities();
  const summary: ReconcileSummary = {
    total: opportunities.length,
    synced: 0,
    idempotentHits: 0,
    failed: 0,
  };

  for (const opp of opportunities) {
    try {
      if (!opp.unitId) {
        throw new Error(`Oportunidade '${opp.opportunityId}' sem unitId — não reconciliável.`);
      }
      // Owner-as-actor: no HTTP user in a job. The scope is built from the SOURCE
      // record's tenant + unit only — never crossing tenants or units.
      const scope = resolveAccountingScopeInternal({ userId: opp.ownerUserId }, opp.unitId);
      const result = await deps.book(scope, {
        opportunityId: opp.opportunityId,
        unitId: opp.unitId,
        amount: opp.amount,
        occurredAt: opp.occurredAt,
        label: opp.label,
        accountRef: opp.accountRef,
      });

      if (result.outcome === 'created') {
        summary.synced++;
        logger.info('Reconcile created CRM receivable', {
          opportunityId: opp.opportunityId,
          receivableId: result.receivableId,
        });
        await reportResolvedSafely(deps.reportResolved, {
          ownerUserId: opp.ownerUserId,
          unitId: opp.unitId,
          sourceType: 'crm.opportunity.won',
          sourceId: opp.opportunityId,
        });
      } else {
        // 'already_booked' (live or user-cancelled tombstone) or 'legacy_entry'.
        summary.idempotentHits++;
        await reportResolvedSafely(deps.reportResolved, {
          ownerUserId: opp.ownerUserId,
          unitId: opp.unitId,
          sourceType: 'crm.opportunity.won',
          sourceId: opp.opportunityId,
        });
      }
    } catch (error) {
      // Poison/defer (Council 1.5): a skip-listed deterministic code is BLOCKED, not failed —
      // MAX_CENTS_EXCEEDED would otherwise re-fail identically every cycle (poison loop).
      const skipCode = classifyBlockedSyncError(error);
      if (skipCode) {
        summary.blocked = (summary.blocked ?? 0) + 1;
        const reason = error instanceof Error ? error.message : String(error);
        logger.warn('Reconcile blocked for opportunity — deterministic non-retriable code, skipping', {
          opportunityId: opp.opportunityId,
          code: skipCode,
          error: reason,
        });
        await reportPendingSafely(deps.reportPending, summary, {
          ownerUserId: opp.ownerUserId,
          unitId: opp.unitId,
          sourceType: 'crm.opportunity.won',
          sourceId: opp.opportunityId,
          reasonCode: skipCode as ReconcilePendingReasonCodeValue,
          reasonDetail: reason,
        });
        continue;
      }
      // Isolated failure must NOT stop the batch.
      // Durable, greppable per-item signal (Bloco A — observabilidade). A persistent failure
      // (e.g. Won sem unitId) re-surfaces every cycle; `failedSoFar` makes a stuck item visible.
      const reason = error instanceof Error ? error.message : String(error);
      summary.failed++;
      logger.event('error', 'job.reconcile_item_failed', 'Reconcile failed for opportunity — continuing', {
        sourceType: 'crm.opportunity.won',
        sourceId: opp.opportunityId,
        opportunityId: opp.opportunityId,
        unitId: opp.unitId,
        failedSoFar: summary.failed,
        reason,
      });
      await reportPendingSafely(deps.reportPending, summary, {
        ownerUserId: opp.ownerUserId,
        unitId: opp.unitId,
        sourceType: 'crm.opportunity.won',
        sourceId: opp.opportunityId,
        reasonCode: 'FAILED',
        reasonDetail: reason,
      });
      continue;
    }
  }

  logger.info('CRM receivables reconcile complete', { ...summary });
  return summary;
}

// ───────────────────────────────────────────────────────────────────────────
// Sale finalized pass (Incremento C, ADR-C01) — re-drive every Finalized sale
// that has no journal entry yet. Same durability contract as the CRM pass: the
// live trigger (DynamicTable controller, post-commit) is best-effort; this job is
// the safety net (and the only coverage for a sale born Finalized via create).
// ───────────────────────────────────────────────────────────────────────────

/** A `Finalized` sale normalized from its DynamicTable row, with its owning tenant. */
export interface FinalizedSale {
  /** Tenant that owns the source table — becomes owner AND actor in the re-drive. */
  ownerUserId: string;
  saleId: string;
  unitId: string;
  amount: number;
  currency: string;
  occurredAt: string;
  /** True for an all-Package sale — recognizes NO revenue (Incremento G P6); skip here. */
  isAllPackage?: boolean;
  /** Per-nature subtotals for the revenue split (ADR-INCR-REVENUE-SPLIT) — same source as the
   *  live bridge, so a re-driven sale books identically. Omitted → mapper falls back to 3.1. */
  revenueByNature?: { serviceReais: number; productReais: number };
}

export interface SaleReconcileDeps extends ReconcileOutcomeReporter {
  listFinalizedSales: () => Promise<FinalizedSale[]>;
  hasExistingEntry: (
    scope: AccountingScope,
    sourceType: string,
    sourceId: string,
  ) => Promise<boolean>;
  sync: (scope: AccountingScope, event: AccountingEvent) => Promise<SyncResult>;
}

/**
 * INV F-42.1 (A1): sales the revenue pass must consider = Finalized + Returned. A Returned sale may never
 * have had its revenue booked; the return bridge refuses to post without it (ordering gate), so the
 * revenue pass has to be able to book it first. Pure; dedupes by sale id.
 */
export function withReturnedSalesPendingRevenue<T extends { row: { id: string } }>(finalized: T[], returned: T[]): T[] {
  const seen = new Set(finalized.map((s) => s.row.id));
  return [...finalized, ...returned.filter((s) => !seen.has(s.row.id))];
}

/**
 * Re-drive every Finalized sale lacking a journal entry. Idempotent and
 * fault-isolated: an isolated failure is logged and the batch continues. Mirrors the
 * per-source pass shape (see reconcileCrmReceivables); kept as a separate core so each
 * source stays independently testable.
 */
export async function reconcileSaleSales(deps: SaleReconcileDeps): Promise<ReconcileSummary> {
  const sales = await deps.listFinalizedSales();
  const summary: ReconcileSummary = {
    total: sales.length,
    synced: 0,
    idempotentHits: 0,
    failed: 0,
  };

  for (const sale of sales) {
    try {
      if (!sale.unitId) {
        throw new Error(`Venda '${sale.saleId}' sem unitId — não reconciliável.`);
      }
      // Anti-revenue gate (Incremento G P6): an all-Package sale recognizes NO revenue — its
      // origin (C 2.1.1) is handled by the package-origin pass. Skip without sync.
      if (sale.isAllPackage) {
        logger.info('Reconcile skipped revenue for all-Package sale', { saleId: sale.saleId });
        continue;
      }
      // Owner-as-actor: no HTTP user in a job. The scope is built from the SOURCE
      // record's tenant + unit only — never crossing tenants or units.
      const scope = resolveAccountingScopeInternal({ userId: sale.ownerUserId }, sale.unitId);
      const event = buildSaleFinalizedEvent({
        saleId: sale.saleId,
        unitId: sale.unitId,
        amount: sale.amount,
        currency: sale.currency,
        occurredAt: sale.occurredAt,
        label: `Venda ${sale.saleId}`,
        revenueByNature: sale.revenueByNature,
      });

      // Classify already-booked sales (idempotent hit). sync() remains the authority
      // even if a race slips past this check — postEntry dedupes.
      const exists = await deps.hasExistingEntry(scope, event.sourceType, event.sourceId);
      if (exists) {
        summary.idempotentHits++;
        await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.finalized', sourceId: sale.saleId });
        continue;
      }

      const result = await deps.sync(scope, event);
      summary.synced++;
      logger.info('Reconcile booked sale', {
        saleId: sale.saleId,
        entryId: result.entryId,
      });
      await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.finalized', sourceId: sale.saleId });
    } catch (error) {
      // Poison/defer (Council 1.5): skip-listed deterministic code → BLOCKED, not failed.
      const skipCode = classifyBlockedSyncError(error);
      if (skipCode) {
        summary.blocked = (summary.blocked ?? 0) + 1;
        const reason = error instanceof Error ? error.message : String(error);
        logger.warn('Reconcile blocked for sale — deterministic non-retriable code, skipping', {
          saleId: sale.saleId,
          code: skipCode,
          error: reason,
        });
        await reportPendingSafely(deps.reportPending, summary, {
          ownerUserId: sale.ownerUserId,
          unitId: sale.unitId,
          sourceType: 'sale.finalized',
          sourceId: sale.saleId,
          reasonCode: skipCode as ReconcilePendingReasonCodeValue,
          reasonDetail: reason,
        });
        continue;
      }
      // Isolated failure must NOT stop the batch.
      // Durable, greppable per-item signal (Bloco A — observabilidade). A persistent failure
      // (e.g. venda sem unitId) re-surfaces every cycle; `failedSoFar` makes a stuck item visible.
      const reason = error instanceof Error ? error.message : String(error);
      summary.failed++;
      logger.event('error', 'job.reconcile_item_failed', 'Reconcile failed for sale — continuing', {
        sourceType: 'sale.finalized',
        sourceId: sale.saleId,
        saleId: sale.saleId,
        unitId: sale.unitId,
        failedSoFar: summary.failed,
        reason,
      });
      await reportPendingSafely(deps.reportPending, summary, {
        ownerUserId: sale.ownerUserId,
        unitId: sale.unitId,
        sourceType: 'sale.finalized',
        sourceId: sale.saleId,
        reasonCode: 'FAILED',
        reasonDetail: reason,
      });
      continue;
    }
  }

  logger.info('Sale finalized reconcile complete', { ...summary });
  return summary;
}

// ───────────────────────────────────────────────────────────────────────────
// Sale reversals pass (Incremento D) — the durability net for the post-commit
// SaleReversalBridge. Same contract as the finalize passes: the live trigger
// (SalesCancellationService, post-commit) is best-effort; these passes re-drive any
// transition whose accounting effect failed, idempotently.
//
//  • reconcileSaleCancellations: status Cancelled whose 'sale.finalized' entry is
//    still 'Posted' (not 'Reversed') → re-fire reverseEntry.
//  • reconcileSaleReturns: status Returned with no 'sale.returned' entry → re-fire sync.
// ───────────────────────────────────────────────────────────────────────────

/** A `Cancelled` sale normalized from its DynamicTable row, with its owning tenant. */
export interface CancelledSale {
  ownerUserId: string;
  saleId: string;
  unitId: string;
}

export interface SaleCancellationReconcileDeps extends ReconcileOutcomeReporter {
  listCancelledSales: () => Promise<CancelledSale[]>;
  /** Locate an entry by source within the scope (returns its id + status, or null). */
  findEntry: (
    scope: AccountingScope,
    sourceType: string,
    sourceId: string,
  ) => Promise<{ id: string; status: string } | null>;
  /** Reverse a posted entry (idempotent in PostingService). */
  reverse: (scope: AccountingScope, unitId: string, entryId: string) => Promise<void>;
  /** E-1: take back the package balance credit (PackageBalanceService.reverseCreditFromSale, idempotent). */
  reversePackageCredit: (scope: AccountingScope, saleId: string) => Promise<'reversed' | 'no_credit' | 'consumed'>;
}

/**
 * Re-drive every Cancelled sale whose revenue (and, when present, settlement) entry is
 * still Posted. reverseEntry is the idempotency authority, so a sale already reversed is a
 * no-op classified as an idempotent hit. Fault-isolated: an isolated failure is logged and the
 * batch continues.
 */
export async function reconcileSaleCancellations(
  deps: SaleCancellationReconcileDeps,
): Promise<ReconcileSummary> {
  const sales = await deps.listCancelledSales();
  const summary: ReconcileSummary = { total: sales.length, synced: 0, idempotentHits: 0, failed: 0 };

  for (const sale of sales) {
    try {
      if (!sale.unitId) {
        throw new Error(`Venda '${sale.saleId}' sem unitId — não reconciliável.`);
      }
      const scope = resolveAccountingScopeInternal({ userId: sale.ownerUserId }, sale.unitId);

      let didReverse = false;
      // E-1: the package balance before its 2.1.1 liability; a consumed package keeps both (owner, 22/10/2026).
      const pkg = await deps.reversePackageCredit(scope, sale.saleId);
      // Revenue + (adaptive D2-Q4) settlement + CMV (+ package liability): reverse each that is still Posted.
      const sourceTypes = ['sale.finalized', 'sale.settled', 'sale.cogs'];
      if (pkg !== 'consumed') sourceTypes.push('sale.package.sold');
      for (const sourceType of sourceTypes) {
        const entry = await deps.findEntry(scope, sourceType, sale.saleId);
        if (entry && entry.status === 'Posted') {
          await deps.reverse(scope, sale.unitId, entry.id);
          didReverse = true;
        } else if (entry && entry.status === 'Reconciled') {
          // INCR4-B: a bank-reconciled entry blocks the reversal — surface it as a
          // FAILURE (never an idempotent hit): the pending estorno would otherwise
          // be silently masked until someone unmatches.
          throw new Error(
            `Entry '${entry.id}' (${sourceType}) está conciliado — desfaça a conciliação (unmatch) antes de estornar.`,
          );
        }
      }

      if (pkg === 'consumed') {
        summary.blocked = (summary.blocked ?? 0) + 1;
        await reportPendingSafely(deps.reportPending, summary, {
          ownerUserId: sale.ownerUserId,
          unitId: sale.unitId,
          sourceType: 'sale.cancelled',
          sourceId: sale.saleId,
          reasonCode: 'PACKAGE_ORIGIN_REVERSED',
          reasonDetail: 'Pacote da venda cancelada já foi consumido — estorno do pacote aguarda decisão (E-1).',
        });
        continue;
      }
      if (didReverse) {
        summary.synced++;
        logger.info('Reconcile reversed cancelled sale', { saleId: sale.saleId });
      } else {
        // Nothing Posted to reverse (already reversed, or never booked) — idempotent.
        summary.idempotentHits++;
      }
      await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.cancelled', sourceId: sale.saleId });
    } catch (error) {
      // Poison/defer (Council 1.5): the reversal path can hit the period gate too — BLOCKED.
      const skipCode = classifyBlockedSyncError(error);
      if (skipCode) {
        summary.blocked = (summary.blocked ?? 0) + 1;
        const reason = error instanceof Error ? error.message : String(error);
        logger.warn('Reconcile blocked for cancelled sale — deterministic non-retriable code, skipping', {
          saleId: sale.saleId,
          code: skipCode,
          error: reason,
        });
        await reportPendingSafely(deps.reportPending, summary, {
          ownerUserId: sale.ownerUserId,
          unitId: sale.unitId,
          sourceType: 'sale.cancelled',
          sourceId: sale.saleId,
          reasonCode: skipCode as ReconcilePendingReasonCodeValue,
          reasonDetail: reason,
        });
        continue;
      }
      const reason = error instanceof Error ? error.message : String(error);
      summary.failed++;
      logger.error('Reconcile failed for cancelled sale — continuing', {
        saleId: sale.saleId,
        error: reason,
      });
      await reportPendingSafely(deps.reportPending, summary, {
        ownerUserId: sale.ownerUserId,
        unitId: sale.unitId,
        sourceType: 'sale.cancelled',
        sourceId: sale.saleId,
        reasonCode: 'FAILED',
        reasonDetail: reason,
      });
      continue;
    }
  }

  logger.info('Sale cancellations reconcile complete', { ...summary });
  return summary;
}

/** A `Returned` sale normalized from its DynamicTable row, with its owning tenant. */
export interface ReturnedSale {
  ownerUserId: string;
  saleId: string;
  unitId: string;
  amount: number;
  currency: string;
  occurredAt: string;
  /** True for an all-Package sale — recognizes no revenue, so the INV F-42.1 ordering gate does not apply. */
  isAllPackage?: boolean;
}

export interface SaleReturnReconcileDeps extends ReconcileOutcomeReporter {
  listReturnedSales: () => Promise<ReturnedSale[]>;
  hasExistingEntry: (
    scope: AccountingScope,
    sourceType: string,
    sourceId: string,
  ) => Promise<boolean>;
  sync: (scope: AccountingScope, event: AccountingEvent) => Promise<SyncResult>;
}

/**
 * Re-drive every Returned sale lacking a 'sale.returned' contra-revenue entry.
 * Mirrors reconcileSaleSales (sync of a new entry, not a reversal). Idempotent and
 * fault-isolated.
 */
export async function reconcileSaleReturns(deps: SaleReturnReconcileDeps): Promise<ReconcileSummary> {
  const sales = await deps.listReturnedSales();
  const summary: ReconcileSummary = { total: sales.length, synced: 0, idempotentHits: 0, failed: 0 };

  for (const sale of sales) {
    try {
      if (!sale.unitId) {
        throw new Error(`Venda '${sale.saleId}' sem unitId — não reconciliável.`);
      }
      const scope = resolveAccountingScopeInternal({ userId: sale.ownerUserId }, sale.unitId);
      const event = buildSaleReturnedEvent({
        saleId: sale.saleId,
        unitId: sale.unitId,
        amount: sale.amount,
        currency: sale.currency,
        occurredAt: sale.occurredAt,
        label: `Devolução ${sale.saleId}`,
      });

      // Classify already-booked returns (idempotent hit). sync() remains the authority even if
      // a race slips past this check — postEntry dedupes on (sourceType, sourceId).
      const exists = await deps.hasExistingEntry(scope, event.sourceType, event.sourceId);
      if (exists) {
        summary.idempotentHits++;
        await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.returned', sourceId: sale.saleId });
        continue;
      }

      // INV F-42.1 — ordering gate (mesmo da liquidação): sem a receita lançada, a devolução fica pendente
      // (OPENING_ENTRY_MISSING), não 'FAILED'; `reportResolved` acima a limpa quando postar.
      if (!sale.isAllPackage && !(await deps.hasExistingEntry(scope, 'sale.finalized', sale.saleId))) {
        summary.blocked = (summary.blocked ?? 0) + 1;
        logger.warn('Reconcile return blocked — revenue entry missing', { saleId: sale.saleId });
        await reportPendingSafely(deps.reportPending, summary, {
          ownerUserId: sale.ownerUserId,
          unitId: sale.unitId,
          sourceType: 'sale.returned',
          sourceId: sale.saleId,
          reasonCode: 'OPENING_ENTRY_MISSING',
          reasonDetail: `receita 'sale.finalized' ausente para a venda ${sale.saleId}`,
        });
        continue;
      }

      const result = await deps.sync(scope, event);
      summary.synced++;
      logger.info('Reconcile booked sale return', { saleId: sale.saleId, entryId: result.entryId });
      await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.returned', sourceId: sale.saleId });
    } catch (error) {
      // Poison/defer (Council 1.5): skip-listed deterministic code → BLOCKED, not failed.
      const skipCode = classifyBlockedSyncError(error);
      if (skipCode) {
        summary.blocked = (summary.blocked ?? 0) + 1;
        const reason = error instanceof Error ? error.message : String(error);
        logger.warn('Reconcile blocked for sale return — deterministic non-retriable code, skipping', {
          saleId: sale.saleId,
          code: skipCode,
          error: reason,
        });
        await reportPendingSafely(deps.reportPending, summary, {
          ownerUserId: sale.ownerUserId,
          unitId: sale.unitId,
          sourceType: 'sale.returned',
          sourceId: sale.saleId,
          reasonCode: skipCode as ReconcilePendingReasonCodeValue,
          reasonDetail: reason,
        });
        continue;
      }
      const reason = error instanceof Error ? error.message : String(error);
      summary.failed++;
      logger.error('Reconcile failed for sale return — continuing', {
        saleId: sale.saleId,
        error: reason,
      });
      await reportPendingSafely(deps.reportPending, summary, {
        ownerUserId: sale.ownerUserId,
        unitId: sale.unitId,
        sourceType: 'sale.returned',
        sourceId: sale.saleId,
        reasonCode: 'FAILED',
        reasonDetail: reason,
      });
      continue;
    }
  }

  logger.info('Sale returns reconcile complete', { ...summary });
  return summary;
}

/** A `Finalized` + `Paid` sale normalized from its DynamicTable row, with its owning tenant. */
export interface SettledSale {
  ownerUserId: string;
  saleId: string;
  unitId: string;
  amount: number;
  currency: string;
  occurredAt: string;
  paymentMethod: string;
  /** Instante do pagamento como gravado na venda; ausente ⇒ `occurredAt` veio de outra data (item 25: recebimento pelo bruto). */
  paidAt?: string;
  /** True for an all-Package sale — its A Receber opening is 'sale.package.sold', not revenue. */
  isAllPackage?: boolean;
}

export interface SaleSettlementReconcileDeps extends ReconcileOutcomeReporter {
  listSettledSales: () => Promise<SettledSale[]>;
  hasExistingEntry: (
    scope: AccountingScope,
    sourceType: string,
    sourceId: string,
  ) => Promise<boolean>;
  sync: (scope: AccountingScope, event: AccountingEvent) => Promise<SyncResult>;
}

/**
 * Re-drive every Finalized+Paid sale lacking a 'sale.settled' entry — the durability
 * net for the post-commit SaleSettlementBridge (and the only coverage for a sale born
 * Finalized+Paid). Mirrors reconcileSaleSales (sync of a new entry, not a reversal).
 *
 * ORDERING: the settlement clears A Receber, which only exists if the revenue entry was booked. A
 * sale Finalized+Paid whose 'sale.finalized' entry is still missing is counted as BLOCKED
 * (deferred), NOT failed — a later run settles it once the revenue pass has booked the receivable.
 * Idempotent and fault-isolated: an isolated failure is logged and the batch continues.
 */
export async function reconcileSaleSettlements(
  deps: SaleSettlementReconcileDeps,
): Promise<ReconcileSummary> {
  const sales = await deps.listSettledSales();
  const summary: ReconcileSummary = {
    total: sales.length,
    synced: 0,
    idempotentHits: 0,
    failed: 0,
    blocked: 0,
  };

  for (const sale of sales) {
    try {
      if (!sale.unitId) {
        throw new Error(`Venda '${sale.saleId}' sem unitId — não reconciliável.`);
      }
      const scope = resolveAccountingScopeInternal({ userId: sale.ownerUserId }, sale.unitId);

      // Already settled? idempotent hit (sync stays the authority even if a race slips past).
      const exists = await deps.hasExistingEntry(scope, 'sale.settled', sale.saleId);
      if (exists) {
        summary.idempotentHits++;
        await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.settled', sourceId: sale.saleId });
        continue;
      }

      // Ordering gate: without the A Receber opening entry there is nothing to clear — defer
      // (blocked), do NOT fail the batch. The opening is the revenue entry for a normal sale, or
      // the prepaid origin ('sale.package.sold') for an all-Package sale (Incremento G P6).
      //
      // C7r (cédula 2026-09-10 §2 resposta 23 → a): este "blocked" ganhou código próprio
      // (OPENING_ENTRY_MISSING — dependência de ordenação auto-resolvível, nunca 'FAILED') e entra
      // na tabela de pendências; `reportResolved` abaixo o limpa quando a abertura postar.
      const openingSourceType = sale.isAllPackage ? 'sale.package.sold' : 'sale.finalized';
      const hasOpening = await deps.hasExistingEntry(scope, openingSourceType, sale.saleId);
      if (!hasOpening) {
        summary.blocked = (summary.blocked ?? 0) + 1;
        logger.warn('Reconcile settlement blocked — opening entry missing', {
          saleId: sale.saleId,
          openingSourceType,
        });
        await reportPendingSafely(deps.reportPending, summary, {
          ownerUserId: sale.ownerUserId,
          unitId: sale.unitId,
          sourceType: 'sale.settled',
          sourceId: sale.saleId,
          reasonCode: 'OPENING_ENTRY_MISSING',
          reasonDetail: `abertura '${openingSourceType}' ausente para a venda ${sale.saleId}`,
        });
        continue;
      }

      const event = buildSaleSettledEvent({
        saleId: sale.saleId,
        unitId: sale.unitId,
        amount: sale.amount,
        currency: sale.currency,
        occurredAt: sale.occurredAt,
        paymentMethod: sale.paymentMethod,
        paidAt: sale.paidAt,
        label: `Liquidação ${sale.saleId}`,
      });

      const result = await deps.sync(scope, event);
      summary.synced++;
      logger.info('Reconcile booked sale settlement', {
        saleId: sale.saleId,
        entryId: result.entryId,
      });
      await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.settled', sourceId: sale.saleId });
    } catch (error) {
      // Poison/defer (Council 1.5): skip-listed deterministic code → BLOCKED, not failed.
      const skipCode = classifyBlockedSyncError(error);
      if (skipCode) {
        summary.blocked = (summary.blocked ?? 0) + 1;
        const reason = error instanceof Error ? error.message : String(error);
        logger.warn('Reconcile blocked for sale settlement — deterministic non-retriable code, skipping', {
          saleId: sale.saleId,
          code: skipCode,
          error: reason,
        });
        await reportPendingSafely(deps.reportPending, summary, {
          ownerUserId: sale.ownerUserId,
          unitId: sale.unitId,
          sourceType: 'sale.settled',
          sourceId: sale.saleId,
          reasonCode: skipCode as ReconcilePendingReasonCodeValue,
          reasonDetail: reason,
        });
        continue;
      }
      const reason = error instanceof Error ? error.message : String(error);
      summary.failed++;
      logger.error('Reconcile failed for sale settlement — continuing', {
        saleId: sale.saleId,
        error: reason,
      });
      await reportPendingSafely(deps.reportPending, summary, {
        ownerUserId: sale.ownerUserId,
        unitId: sale.unitId,
        sourceType: 'sale.settled',
        sourceId: sale.saleId,
        reasonCode: 'FAILED',
        reasonDetail: reason,
      });
      continue;
    }
  }

  logger.info('Sale settlements reconcile complete', { ...summary });
  return summary;
}

// ───────────────────────────────────────────────────────────────────────────
// Fiscal revenue subledger pass (BE-INCR-SIMPLES-NACIONAL PR-2, nó X14 item 15) — the durability net for the
// post-commit subledger seam (maybeRecordReceitaFiscal): commit 1 is the 'sale.finalized' entry, commit 2 the
// `receita_fiscal_linhas` of the sale. A crash between them leaves revenue without subledger; this pass re-drives
// every Finalized non-package sale whose revenue entry exists and whose subledger is missing. `registrarVenda` is
// idempotent by @@unique (a replay creates nothing).
// ───────────────────────────────────────────────────────────────────────────

/** RETENCOES-FONTE item 25: nota com ISS retido em desacordo com o razão, mais as que já têm pendência aberta. */
export interface IssRetidoReconcileDeps extends ReconcileOutcomeReporter {
  listNotas: () => Promise<Array<{ id: string; userId: string; unitId: string }>>;
  sync: (scope: AccountingScope, documentId: string) => Promise<IssRetidoResultado>;
}

/**
 * Lança o ISS retido da nota válida que ficou sem lançamento e estorna o da nota cancelada. Mês fechado fica pendente, sem
 * trocar a data. Isolada por nota: uma falha vira pendência e o lote segue.
 */
export async function reconcileIssRetido(deps: IssRetidoReconcileDeps): Promise<ReconcileSummary> {
  const notas = await deps.listNotas();
  const summary: ReconcileSummary = { total: notas.length, synced: 0, idempotentHits: 0, failed: 0, blocked: 0 };
  for (const nota of notas) {
    const chave = { ownerUserId: nota.userId, unitId: nota.unitId, sourceType: ISS_RETIDO_SOURCE_TYPE, sourceId: nota.id };
    try {
      const r = await deps.sync(resolveAccountingScopeInternal({ userId: nota.userId }, nota.unitId), nota.id);
      if (r === 'nada') summary.idempotentHits++;
      else summary.synced++;
      await reportResolvedSafely(deps.reportResolved, chave);
    } catch (error) {
      const skipCode = classifyBlockedSyncError(error);
      const reasonDetail = error instanceof Error ? error.message : String(error);
      if (skipCode) summary.blocked = (summary.blocked ?? 0) + 1;
      else summary.failed++;
      logger.warn('Reconcile pending for withheld ISS — continuing', { documentId: nota.id, code: skipCode ?? 'FAILED', error: reasonDetail });
      await reportPendingSafely(deps.reportPending, summary, { ...chave, reasonCode: (skipCode ?? 'FAILED') as ReconcilePendingReasonCodeValue, reasonDetail });
    }
  }
  logger.info('Withheld ISS reconcile complete', { ...summary });
  return summary;
}

export interface ReceitaFiscalSale {
  ownerUserId: string;
  saleId: string;
  unitId: string;
  amount: number;
  /** Raw `data.date` of the sale; the pass resolves the day exactly like the bridge (`saleDayAsWritten`). */
  date: string | undefined;
}

export interface ReceitaFiscalReconcileDeps {
  listSales: () => Promise<ReceitaFiscalSale[]>;
  hasExistingEntry: (scope: AccountingScope, sourceType: string, sourceId: string) => Promise<boolean>;
  alreadyRecorded: (scope: AccountingScope, saleId: string) => Promise<boolean>;
  record: (scope: AccountingScope, sale: ReceitaFiscalSale, dia: string) => Promise<number>;
}

export async function reconcileReceitaFiscal(deps: ReceitaFiscalReconcileDeps): Promise<ReconcileSummary> {
  const sales = await deps.listSales();
  const summary: ReconcileSummary = { total: sales.length, synced: 0, idempotentHits: 0, failed: 0 };
  for (const sale of sales) {
    try {
      if (!sale.unitId) throw new Error(`Venda '${sale.saleId}' sem unitId — subrazão não reconciliável.`);
      const scope = resolveAccountingScopeInternal({ userId: sale.ownerUserId }, sale.unitId);
      // Sem receita no razão não há o que espelhar: o passe de vendas cuida dela primeiro.
      if (!(await deps.hasExistingEntry(scope, 'sale.finalized', sale.saleId)) || (await deps.alreadyRecorded(scope, sale.saleId))) {
        summary.idempotentHits++;
        continue;
      }
      await deps.record(scope, sale, saleDayAsWritten(scope, sale.date));
      summary.synced++;
    } catch (error) {
      summary.failed++;
      logger.error('Receita fiscal reconcile failed — continuing', {
        saleId: sale.saleId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return summary;
}

// X14 PR-3 (lacuna 1 do PR-2) — durability net for the negative subledger lines of a cancellation (reversal of the
// 'sale.finalized') or a return ('sale.returned', D 3.2). Re-drives every Cancelled/Returned sale whose ledger event
// exists and whose negative lines are missing; the day comes from the LEDGER entry (mirror). A sale whose positive
// lines never got written is written first (from its items, on the revenue entry's day).
export interface ReceitaFiscalEstornoSale {
  ownerUserId: string;
  saleId: string;
  unitId: string;
  amount: number;
  tipo: 'CANCELAMENTO' | 'DEVOLUCAO';
}

export interface ReceitaFiscalEstornoReconcileDeps {
  listSales: () => Promise<ReceitaFiscalEstornoSale[]>;
  /** Day (YYYY-MM-DD) of the ledger event mirrored by the negative lines, or null when it was not booked. */
  eventDay: (scope: AccountingScope, sale: ReceitaFiscalEstornoSale) => Promise<string | null>;
  /** Day of the 'sale.finalized' entry, or null. */
  revenueDay: (scope: AccountingScope, saleId: string) => Promise<string | null>;
  alreadyRecorded: (scope: AccountingScope, saleId: string, tipo: 'VENDA' | 'CANCELAMENTO' | 'DEVOLUCAO') => Promise<boolean>;
  recordVenda: (scope: AccountingScope, sale: ReceitaFiscalEstornoSale, dia: string) => Promise<number>;
  recordEstorno: (scope: AccountingScope, sale: ReceitaFiscalEstornoSale, dia: string) => Promise<number>;
}

export async function reconcileReceitaFiscalEstornos(deps: ReceitaFiscalEstornoReconcileDeps): Promise<ReconcileSummary> {
  const sales = await deps.listSales();
  const summary: ReconcileSummary = { total: sales.length, synced: 0, idempotentHits: 0, failed: 0 };
  for (const sale of sales) {
    try {
      if (!sale.unitId) throw new Error(`Venda '${sale.saleId}' sem unitId — subrazão não reconciliável.`);
      const scope = resolveAccountingScopeInternal({ userId: sale.ownerUserId }, sale.unitId);
      const dia = await deps.eventDay(scope, sale);
      if (dia === null || (await deps.alreadyRecorded(scope, sale.saleId, sale.tipo))) {
        summary.idempotentHits++;
        continue;
      }
      if (!(await deps.alreadyRecorded(scope, sale.saleId, 'VENDA'))) {
        const diaVenda = await deps.revenueDay(scope, sale.saleId);
        if (diaVenda === null) {
          summary.idempotentHits++;
          continue;
        }
        await deps.recordVenda(scope, sale, diaVenda);
      }
      await deps.recordEstorno(scope, sale, dia);
      summary.synced++;
    } catch (error) {
      summary.failed++;
      logger.error('Receita fiscal (estorno) reconcile failed — continuing', {
        saleId: sale.saleId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return summary;
}

// ───────────────────────────────────────────────────────────────────────────
// Sale CMV pass (INCR-INVENTORY Body 2, Gap 2 crash-recovery) — the durability net
// for the post-commit CMV seam (maybeSyncSaleCogs). The live emission runs the
// subledger baixa (tx1) then posts the razão (tx2, D 4.2 / C 1.1.6); if the process
// crashes between the two commits the baixa is durable but the razão is missing. This
// pass re-drives every Finalized non-package sale with product lines that has no
// 'sale.cogs' entry: recordSaleCogs is READ-FIRST idempotent (a replay returns
// the already-booked cents WITHOUT a second decrement), so re-driving posts the razão
// at most once and never double-baixa's stock.
// ───────────────────────────────────────────────────────────────────────────

/** A `Finalized` non-package sale with product lines needing a CMV entry. */
export interface CogsSale {
  ownerUserId: string;
  saleId: string;
  unitId: string;
  currency: string;
  occurredAt: string;
  /** Product lines for the CMV baixa; a sale with none has no cost to book (skipped upstream). */
  productLines: ProductLine[];
}

export interface SaleCogsReconcileDeps extends ReconcileOutcomeReporter {
  listCogsSales: () => Promise<CogsSale[]>;
  hasExistingEntry: (
    scope: AccountingScope,
    sourceType: string,
    sourceId: string,
  ) => Promise<boolean>;
  /** Re-drive the subledger baixa (read-first idempotent) → total CMV cents (existing on replay). */
  recordSaleCogs: (
    scope: AccountingScope,
    params: { saleId: string; unitId: string; occurredAt: Date; lines: ProductLine[] },
  ) => Promise<{ totalCogsCents: number }>;
  sync: (scope: AccountingScope, event: AccountingEvent) => Promise<SyncResult>;
}

/**
 * Re-drive every Finalized non-package sale (with product lines) lacking a 'sale.cogs' entry:
 * run the read-first idempotent baixa, then post the razão. Idempotent and fault-isolated — an
 * isolated failure (insufficient stock, period closed, posting down) is logged and the batch
 * continues. A zero-cost result posts nothing (counted as an idempotent hit, not a failure).
 */
export async function reconcileSaleCogs(deps: SaleCogsReconcileDeps): Promise<ReconcileSummary> {
  const sales = await deps.listCogsSales();
  const summary: ReconcileSummary = { total: sales.length, synced: 0, idempotentHits: 0, failed: 0 };

  for (const sale of sales) {
    try {
      if (!sale.unitId) {
        throw new Error(`Venda '${sale.saleId}' sem unitId — CMV não reconciliável.`);
      }
      if (sale.productLines.length === 0) {
        // No product lines → no cost of goods; nothing to book.
        summary.idempotentHits++;
        await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.cogs', sourceId: sale.saleId });
        continue;
      }
      const scope = resolveAccountingScopeInternal({ userId: sale.ownerUserId }, sale.unitId);

      // Already booked CMV? idempotent hit. sync() stays the authority even if a race slips past
      // this check — postEntry dedupes on ('sale.cogs', saleId).
      const exists = await deps.hasExistingEntry(scope, 'sale.cogs', sale.saleId);
      if (exists) {
        summary.idempotentHits++;
        await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.cogs', sourceId: sale.saleId });
        continue;
      }

      // Re-drive the baixa (tx1). READ-FIRST idempotent: a prior run that baixa'd but crashed before
      // posting returns the SAME cents here with NO second decrement — this is the Gap 2 recovery path.
      const { totalCogsCents } = await deps.recordSaleCogs(scope, {
        saleId: sale.saleId,
        unitId: sale.unitId,
        occurredAt: new Date(sale.occurredAt),
        lines: sale.productLines,
      });
      if (totalCogsCents <= 0) {
        // Zero-cost sale (e.g. every product line valued at 0) — nothing to post.
        summary.idempotentHits++;
        await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.cogs', sourceId: sale.saleId });
        continue;
      }

      const event = buildSaleCogsEvent({
        saleId: sale.saleId,
        unitId: sale.unitId,
        costCents: totalCogsCents,
        currency: sale.currency,
        occurredAt: sale.occurredAt,
        label: `CMV Venda ${sale.saleId}`,
      });
      const result = await deps.sync(scope, event);
      summary.synced++;
      logger.info('Reconcile booked sale CMV', { saleId: sale.saleId, entryId: result.entryId });
      await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.cogs', sourceId: sale.saleId });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      // Period closed, or a product with no value in the subledger (EV-3) → BLOCKED with its own code.
      const skipCode = classifyBlockedSyncError(error);
      if (skipCode) {
        summary.blocked = (summary.blocked ?? 0) + 1;
        logger.warn('Reconcile blocked for sale CMV — deterministic non-retriable code, skipping', {
          saleId: sale.saleId,
          code: skipCode,
          error: reason,
        });
        await reportPendingSafely(deps.reportPending, summary, {
          ownerUserId: sale.ownerUserId,
          unitId: sale.unitId,
          sourceType: 'sale.cogs',
          sourceId: sale.saleId,
          reasonCode: skipCode as ReconcilePendingReasonCodeValue,
          reasonDetail: reason,
        });
        continue;
      }
      summary.failed++;
      logger.error('Reconcile failed for sale CMV — continuing', {
        saleId: sale.saleId,
        error: reason,
      });
      await reportPendingSafely(deps.reportPending, summary, {
        ownerUserId: sale.ownerUserId,
        unitId: sale.unitId,
        sourceType: 'sale.cogs',
        sourceId: sale.saleId,
        reasonCode: 'FAILED',
        reasonDetail: reason,
      });
      continue;
    }
  }

  logger.info('Sale CMV reconcile complete', { ...summary });
  return summary;
}

// ───────────────────────────────────────────────────────────────────────────
// Prepaid package passes (Incremento G P6) — durability net for the package origin
// (C 2.1.1 + balance credit) and consumption (balance debit), plus a warn-only
// balance↔2.1.1 reconciliation. All idempotent, fault-isolated, never autocorrecting.
// ───────────────────────────────────────────────────────────────────────────

/** An all-Package `Finalized` sale, with its single distinct package and owning tenant. */
export interface PackageOriginSale {
  ownerUserId: string;
  saleId: string;
  unitId: string;
  amount: number;
  currency: string;
  occurredAt: string;
  customerId: string;
  /** The single distinct packageId for the sale ('' when not exactly one — credit is skipped). */
  packageId: string;
}

export interface SalePackageOriginReconcileDeps extends ReconcileOutcomeReporter {
  listPackageSales: () => Promise<PackageOriginSale[]>;
  hasExistingEntry: (scope: AccountingScope, sourceType: string, sourceId: string) => Promise<boolean>;
  sync: (scope: AccountingScope, event: AccountingEvent) => Promise<SyncResult>;
  hasCreditMovement: (scope: AccountingScope, saleId: string) => Promise<boolean>;
  creditBalance: (
    scope: AccountingScope,
    cmd: {
      customerId: string;
      packageId: string;
      saleId: string;
      amountCents: number;
      saleDate: string;
      validityDays: number | null;
    },
  ) => Promise<void>;
  /** BE-INCR-PACOTE-VALIDADE item 3 — the catalog's `validityDays` (the same helper the bridge uses). */
  loadValidityDays: (ownerUserId: string, packageId: string) => Promise<number | null>;
}

/**
 * Re-drive every all-Package Finalized sale: book its 'sale.package.sold' origin (D 1.1.2 /
 * C 2.1.1) if missing, AND credit the prepaid balance if the credit movement is missing. Both
 * idempotent; fault-isolated. The credit needs a customerId and exactly one packageId — without
 * them it is skipped (warn), never inferred.
 */
export async function reconcileSalePackageOrigin(
  deps: SalePackageOriginReconcileDeps,
): Promise<ReconcileSummary> {
  const sales = await deps.listPackageSales();
  const summary: ReconcileSummary = { total: sales.length, synced: 0, idempotentHits: 0, failed: 0 };

  for (const sale of sales) {
    try {
      if (!sale.unitId) {
        throw new Error(`Venda de pacote '${sale.saleId}' sem unitId — não reconciliável.`);
      }
      const scope = resolveAccountingScopeInternal({ userId: sale.ownerUserId }, sale.unitId);

      // (1) Origin posting (C 2.1.1) — idempotent on (sourceType, sourceId).
      const hasOrigin = await deps.hasExistingEntry(scope, 'sale.package.sold', sale.saleId);
      if (hasOrigin) {
        summary.idempotentHits++;
      } else {
        const event = buildSalePackageSoldEvent({
          saleId: sale.saleId,
          unitId: sale.unitId,
          amount: sale.amount,
          currency: sale.currency,
          occurredAt: sale.occurredAt,
          label: `Pacote pré-pago — Venda ${sale.saleId}`,
        });
        const result = await deps.sync(scope, event);
        summary.synced++;
        logger.info('Reconcile booked package origin', { saleId: sale.saleId, entryId: result.entryId });
      }

      // (2) Balance credit — idempotent per (saleId,'credit'). Needs customer + single package.
      if (sale.customerId && sale.packageId && Number.isFinite(sale.amount)) {
        const hasCredit = await deps.hasCreditMovement(scope, sale.saleId);
        if (!hasCredit) {
          await deps.creditBalance(scope, {
            customerId: sale.customerId,
            packageId: sale.packageId,
            saleId: sale.saleId,
            amountCents: roundReaisToCents(sale.amount),
            // Same day the bridge uses: the sale `date` read AS WRITTEN (the engine stores it as ISO at UTC midnight).
            saleDate: saleDayAsWritten(scope, sale.occurredAt),
            validityDays: await deps.loadValidityDays(sale.ownerUserId, sale.packageId),
          });
          logger.info('Reconcile credited package balance', { saleId: sale.saleId });
        }
      } else {
        logger.warn('Reconcile package credit skipped — missing customerId/packageId', {
          saleId: sale.saleId,
        });
      }
      // Both sub-steps above either already existed or just succeeded — the origin identity is
      // resolved (the credit is a secondary effect of the same item, not a separate pending row).
      await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.package.sold', sourceId: sale.saleId });
    } catch (error) {
      // Poison/defer (Council 1.5): skip-listed deterministic code → BLOCKED, not failed.
      const skipCode = classifyBlockedSyncError(error);
      if (skipCode) {
        summary.blocked = (summary.blocked ?? 0) + 1;
        const reason = error instanceof Error ? error.message : String(error);
        logger.warn('Reconcile blocked for package origin — deterministic non-retriable code, skipping', {
          saleId: sale.saleId,
          code: skipCode,
          error: reason,
        });
        await reportPendingSafely(deps.reportPending, summary, {
          ownerUserId: sale.ownerUserId,
          unitId: sale.unitId,
          sourceType: 'sale.package.sold',
          sourceId: sale.saleId,
          reasonCode: skipCode as ReconcilePendingReasonCodeValue,
          reasonDetail: reason,
        });
        continue;
      }
      const reason = error instanceof Error ? error.message : String(error);
      summary.failed++;
      logger.error('Reconcile failed for package origin — continuing', {
        saleId: sale.saleId,
        error: reason,
      });
      await reportPendingSafely(deps.reportPending, summary, {
        ownerUserId: sale.ownerUserId,
        unitId: sale.unitId,
        sourceType: 'sale.package.sold',
        sourceId: sale.saleId,
        reasonCode: 'FAILED',
        reasonDetail: reason,
      });
      continue;
    }
  }

  logger.info('Sale package origin reconcile complete', { ...summary });
  return summary;
}

/** A `Finalized` + `Paid` Package-Balance sale (a consumption), with its owning tenant. */
export interface PackageConsumptionSale {
  ownerUserId: string;
  saleId: string;
  unitId: string;
  amount: number;
  customerId: string;
  /** The package the sale was paid from — persisted at payment time, NEVER inferred. */
  paidWithPackageId: string;
}

export interface SalePackageConsumptionReconcileDeps extends ReconcileOutcomeReporter {
  listPackageConsumptions: () => Promise<PackageConsumptionSale[]>;
  hasDebitMovement: (scope: AccountingScope, saleId: string) => Promise<boolean>;
  debitBalance: (
    scope: AccountingScope,
    cmd: { customerId: string; packageId: string; saleId: string; amountCents: number },
  ) => Promise<void>;
}

/**
 * Re-drive the balance debit for every Finalized+Paid Package-Balance sale whose debit movement is
 * missing. The package is read from the persisted paidWithPackageId — if absent, the sale is BLOCKED
 * (blocked_missing_paid_with_package_id), never inferred. Idempotent per (saleId,'debit'); the
 * atomic decrement keeps balanceCents >= 0, so an insufficient balance fails this item (logged) and
 * the batch continues — it never produces a negative balance.
 */
export async function reconcileSalePackageConsumption(
  deps: SalePackageConsumptionReconcileDeps,
): Promise<ReconcileSummary> {
  const sales = await deps.listPackageConsumptions();
  const summary: ReconcileSummary = { total: sales.length, synced: 0, idempotentHits: 0, failed: 0, blocked: 0 };

  for (const sale of sales) {
    try {
      if (!sale.unitId) {
        throw new Error(`Consumo '${sale.saleId}' sem unitId — não reconciliável.`);
      }
      const scope = resolveAccountingScopeInternal({ userId: sale.ownerUserId }, sale.unitId);

      // C7r (cédula 2026-09-10 §2 resposta 23 → a): 'blocked_missing_paid_with_package_id' ganhou
      // código próprio (MISSING_PAID_WITH_PACKAGE_ID, poison) e entra na tabela de pendências.
      if (!sale.paidWithPackageId || !sale.customerId) {
        summary.blocked = (summary.blocked ?? 0) + 1;
        logger.warn('Reconcile debit blocked — blocked_missing_paid_with_package_id', {
          saleId: sale.saleId,
        });
        await reportPendingSafely(deps.reportPending, summary, {
          ownerUserId: sale.ownerUserId,
          unitId: sale.unitId,
          sourceType: 'sale.package.consumption',
          sourceId: sale.saleId,
          reasonCode: 'MISSING_PAID_WITH_PACKAGE_ID',
          reasonDetail: `venda ${sale.saleId} sem paidWithPackageId/customerId persistido`,
        });
        continue;
      }

      const hasDebit = await deps.hasDebitMovement(scope, sale.saleId);
      if (hasDebit) {
        summary.idempotentHits++;
        await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.package.consumption', sourceId: sale.saleId });
        continue;
      }

      await deps.debitBalance(scope, {
        customerId: sale.customerId,
        packageId: sale.paidWithPackageId,
        saleId: sale.saleId,
        amountCents: roundReaisToCents(sale.amount),
      });
      summary.synced++;
      logger.info('Reconcile debited package balance', { saleId: sale.saleId });
      await reportResolvedSafely(deps.reportResolved, { ownerUserId: sale.ownerUserId, unitId: sale.unitId, sourceType: 'sale.package.consumption', sourceId: sale.saleId });
    } catch (error) {
      // Insufficient (the atomic decrement refuses, never going negative) or transient — fail this
      // item, never autocorrect, continue the batch.
      const reason = error instanceof Error ? error.message : String(error);
      summary.failed++;
      logger.error('Reconcile failed for package consumption — continuing', {
        saleId: sale.saleId,
        error: reason,
      });
      await reportPendingSafely(deps.reportPending, summary, {
        ownerUserId: sale.ownerUserId,
        unitId: sale.unitId,
        sourceType: 'sale.package.consumption',
        sourceId: sale.saleId,
        reasonCode: 'FAILED',
        reasonDetail: reason,
      });
      continue;
    }
  }

  logger.info('Sale package consumption reconcile complete', { ...summary });
  return summary;
}

/** A per-(tenant,unit) prepaid-balance total to compare against the 2.1.1 liability. */
export interface PackageBalanceSum {
  ownerUserId: string;
  unitId: string;
  balanceCents: number;
}

export interface PackageBalanceVsLiabilityDeps {
  listBalanceSums: () => Promise<PackageBalanceSum[]>;
  /** Current 2.1.1 'Pacotes Pré-pagos' liability balance in cents for the scope. */
  getLiabilityCents: (scope: AccountingScope) => Promise<number>;
}

/**
 * WARN-ONLY reconciliation: compare Σ(CustomerPackageBalance.balanceCents) against the 2.1.1
 * liability per (tenant, unit). A divergence is logged for a human to investigate — this pass
 * NEVER writes anything (no autocorrection). Returns the divergence count.
 */
export async function reconcilePackageBalanceVsLiability(
  deps: PackageBalanceVsLiabilityDeps,
): Promise<{ checked: number; divergences: number }> {
  const rows = await deps.listBalanceSums();
  let divergences = 0;

  for (const row of rows) {
    try {
      const scope = resolveAccountingScopeInternal({ userId: row.ownerUserId }, row.unitId);
      const liabilityCents = await deps.getLiabilityCents(scope);
      if (liabilityCents !== row.balanceCents) {
        divergences++;
        logger.warn('Package balance ↔ 2.1.1 divergence (warn-only, not autocorrected)', {
          ownerUserId: row.ownerUserId,
          unitId: row.unitId,
          balanceCents: row.balanceCents,
          liabilityCents,
        });
      }
    } catch (error) {
      logger.error('Package balance ↔ 2.1.1 check failed — continuing', {
        ownerUserId: row.ownerUserId,
        unitId: row.unitId,
        error: error instanceof Error ? error.message : String(error),
      });
      continue;
    }
  }

  logger.info('Package balance ↔ 2.1.1 reconcile complete', { checked: rows.length, divergences });
  return { checked: rows.length, divergences };
}

// ───────────────────────────────────────────────────────────────────────────
// BE-INCR-PACOTE-VALIDADE — vencimento do saldo pré-pago (itens 9, 11, 14, 14a, 15; F-PV-5/6/7/8/9 ratificados).
// Passe novo DENTRO do reconcile (F-PV-7 a), fora do merge do summary (como `reconcilePhysicalInventory`) para
// nunca segurar a marca d'água. Desenho de 2 commits (memória postentry-tx-raiz-subrazao-2-commits): o
// movimento `expiry` (subrazão) fixa o valor e commita; o lançamento D 2.1.1 / C 3.4 vem depois, re-dirigível
// (item 11); a NFS-e do vencido (14a) é efeito posterior, nunca gate.
// ───────────────────────────────────────────────────────────────────────────

/** Pending-row identity for everything about one expiry: sourceType 'sale.package.expired', sourceId = movement key. */
const PACKAGE_EXPIRED_SOURCE_TYPE = 'sale.package.expired';

/** Codes this section classifies as BLOCKED (each guard has its OWN code — never a base error class). */
const PACKAGE_EXPIRY_BLOCKED_CODES: readonly ReconcilePendingReasonCodeValue[] = [
  'PACKAGE_CONSUMPTION_PENDING',
  'PACKAGE_ORIGIN_REVERSED',
  'NO_MAPPER_FOR_UNIT',
  'ACCOUNTING_PERIOD_NOT_OPEN',
  'MAX_CENTS_EXCEEDED',
  'PACKAGE_EXPIRY_NFSE_PENDING',
];

function packageExpiryBlockedCode(error: unknown): ReconcilePendingReasonCodeValue | null {
  return error instanceof AppError && (PACKAGE_EXPIRY_BLOCKED_CODES as readonly string[]).includes(error.errorCode)
    ? (error.errorCode as ReconcilePendingReasonCodeValue)
    : null;
}

/** One live balance with a validity and something left (item 14 listing). */
export interface PackageExpiryCandidate {
  ownerUserId: string;
  unitId: string;
  balanceId: string;
  customerId: string;
  packageId: string;
  /** Last valid day, 'YYYY-MM-DD'. */
  expiresOn: string;
}

/** Collaborators shared by the expiry pass and the post-expiry re-drive (posting + NFS-e). */
export interface PackageExpiryEffectsDeps extends ReconcileOutcomeReporter {
  sync: (scope: AccountingScope, event: AccountingEvent) => Promise<SyncResult>;
  /** §5.2 item 14a: emits the expiry NFS-e when the unit profile is CONSUMO; throws PACKAGE_EXPIRY_NFSE_PENDING on a faltante. */
  emitExpiryNfse: (scope: AccountingScope, movementKey: string) => Promise<'emitted' | 'exists' | 'not_applicable'>;
}

export interface PackageExpiryReconcileDeps extends PackageExpiryEffectsDeps {
  listCandidates: () => Promise<PackageExpiryCandidate[]>;
  /** "Today" in the scope's zone — injectable clock (the E2E test advances it to expiresOn + 2). */
  today: (scope: AccountingScope) => string;
  /** Guard 9.1: a Finalized+Paid 'Package Balance' sale of this package/customer WITHOUT its debit → its saleId. */
  findPendingConsumption: (scope: AccountingScope, c: PackageExpiryCandidate) => Promise<string | null>;
  /** Guard 9.2 (F-PV-8 a): a credit of this balance whose origin sale is Cancelled/Returned → its saleId. */
  findReversedOrigin: (scope: AccountingScope, c: PackageExpiryCandidate) => Promise<string | null>;
  /** Guard 9.3 (F-PV-6 a): `AccountingSyncService.hasMapper` — same resolution as `sync()`. */
  hasMapper: (unitId: string, sourceType: string) => boolean;
  /** Guard 9.4 (F-PV-5): is the period of the posting date OPEN? */
  isPeriodOpen: (scope: AccountingScope, dateOnly: string) => Promise<boolean>;
  expireDue: (scope: AccountingScope, balanceId: string, today: string) => Promise<ExpireDueResult | null>;
  /** Pending-row identity while the guards run: the key the next expiry of this balance would take (achado 3). */
  nextMovementKey: (scope: AccountingScope, c: PackageExpiryCandidate) => Promise<string>;
}

/**
 * The effects AFTER the `expiry` movement, in order: (1) the posting `sale.package.expired` (D 2.1.1 / C 3.4,
 * competence `expiresOn + 1`), idempotent on (sourceType, sourceId = movementKey); (2) the expiry NFS-e when the
 * profile is CONSUMO. Throws the classified error of the first step that fails — the movement stays, and the
 * post-expiry re-drive finishes the job later.
 */
async function applyPackageExpiryEffects(
  deps: PackageExpiryEffectsDeps,
  scope: AccountingScope,
  movement: { movementKey: string; amountCents: number; expiresOn: string },
  needsPosting: boolean,
): Promise<'emitted' | 'exists' | 'not_applicable'> {
  if (needsPosting) {
    await deps.sync(
      scope,
      buildSalePackageExpiredEvent({
        movementKey: movement.movementKey,
        unitId: scope.unitId,
        releasedCents: movement.amountCents,
        occurredAt: expiryCompetence(movement.expiresOn),
        label: `Pacote vencido sem uso — ${movement.movementKey}`,
        currency: scope.baseCurrencyCode,
      }),
    );
  }
  return deps.emitExpiryNfse(scope, movement.movementKey);
}

/** Shared catch for one expiry item: classified guard/skip code → BLOCKED + pending; anything else → FAILED + pending. */
async function capturePackageExpiryFailure(
  deps: ReconcileOutcomeReporter,
  summary: ReconcileSummary,
  item: { ownerUserId: string; unitId: string; movementKey: string },
  error: unknown,
): Promise<void> {
  const reason = error instanceof Error ? error.message : String(error);
  const code = packageExpiryBlockedCode(error);
  if (code) {
    summary.blocked = (summary.blocked ?? 0) + 1;
    logger.warn('Reconcile blocked for package expiry — deterministic code, skipping', { movementKey: item.movementKey, code, error: reason });
  } else {
    summary.failed++;
    logger.error('Reconcile failed for package expiry — continuing', { movementKey: item.movementKey, error: reason });
  }
  await reportPendingSafely(deps.reportPending, summary, {
    ownerUserId: item.ownerUserId,
    unitId: item.unitId,
    sourceType: PACKAGE_EXPIRED_SOURCE_TYPE,
    sourceId: item.movementKey,
    reasonCode: code ?? 'FAILED',
    reasonDetail: reason,
  });
}

/**
 * Item 14 — expires every due balance: guards of item 9 (each with its own code, in order, BEFORE the
 * irreversible effect) → `expireDue` (movement + decrement, one tx) → posting → NFS-e (14a). Fault-isolated per
 * balance; every blocked/failed item is captured as a pending row keyed by the movement key. Residual declared in
 * the BRIEF: TOCTOU between guard 9.4 and the posting commit (the period closes in between) — the movement then
 * stays without its posting and `reconcileSalePackageExpiryPosting` re-drives it when the period reopens.
 */
export async function reconcilePackageExpiry(deps: PackageExpiryReconcileDeps): Promise<ReconcileSummary> {
  const candidates = await deps.listCandidates();
  const due: Array<{ c: PackageExpiryCandidate; scope: AccountingScope; today: string }> = [];
  for (const c of candidates) {
    const scope = resolveAccountingScopeInternal({ userId: c.ownerUserId }, c.unitId);
    const today = deps.today(scope);
    if (isDueForExpiry(c.expiresOn, today)) due.push({ c, scope, today });
  }
  const summary: ReconcileSummary = { total: due.length, synced: 0, idempotentHits: 0, failed: 0, blocked: 0 };

  for (const { c, scope, today } of due) {
    let movementKey = expiryMovementKey(c.balanceId, c.expiresOn);
    try {
      movementKey = await deps.nextMovementKey(scope, c);
      // 9.1 consumo pendente (transitório)
      const pendingSale = await deps.findPendingConsumption(scope, c);
      if (pendingSale) throw new PackageConsumptionPendingError(c.balanceId, pendingSale);
      // 9.2 origem estornada (poison até o E-1)
      const reversedSale = await deps.findReversedOrigin(scope, c);
      if (reversedSale) throw new PackageOriginReversedError(c.balanceId, reversedSale);
      // 9.3 sem mapper na unidade (binding Active anterior ao evento)
      if (!deps.hasMapper(c.unitId, 'sale.package.expired')) throw new NoMapperForUnitError(c.unitId, 'sale.package.expired');
      // 9.4 período da data do lançamento (expiresOn + 1) aberto
      const competence = expiryCompetence(c.expiresOn);
      if (!(await deps.isPeriodOpen(scope, competence))) {
        throw new AccountingPeriodNotOpenError(Number(competence.slice(0, 4)), Number(competence.slice(5, 7)));
      }

      const expired = await deps.expireDue(scope, c.balanceId, today);
      if (!expired) {
        summary.idempotentHits++; // already expired (or emptied) by a concurrent run
        continue;
      }
      movementKey = expired.movementKey; // the key the tx actually wrote (normally the same)
      await applyPackageExpiryEffects(deps, scope, expired, true);
      summary.synced++;
      logger.info('Reconcile expired package balance', { movementKey, amountCents: expired.amountCents });
      await reportResolvedSafely(deps.reportResolved, { ownerUserId: c.ownerUserId, unitId: c.unitId, sourceType: PACKAGE_EXPIRED_SOURCE_TYPE, sourceId: movementKey });
    } catch (error) {
      await capturePackageExpiryFailure(deps, summary, { ownerUserId: c.ownerUserId, unitId: c.unitId, movementKey }, error);
    }
  }

  logger.info('Package expiry reconcile complete', { ...summary });
  return summary;
}

export interface StockAdjustmentReconcileDeps extends ReconcileOutcomeReporter {
  /** Intents that stopped: old enough and held by nobody. By state, not by the watermark. */
  listStalled: () => Promise<StalledStockAdjustment[]>;
  resume: (scope: AccountingScope, adjustmentId: string) => Promise<Pick<StockAdjustmentResponse, 'status' | 'blockedReason'>>;
}

const isStockAdjustmentOpen = (status: string) => (ADJUSTMENT_INTENT_STATUSES as readonly string[]).includes(status);
const blockedPending = (blockedReason: string) => {
  const reasonCode = blockedReason as AdjustmentBlockedReason;
  return { reasonCode, reasonDetail: ADJUSTMENT_BLOCKED_DETAILS[reasonCode] };
};

/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-13 — finishes every stock adjustment (applying or reversing) whose steps stopped. A rule that still
 * stops it becomes an `inventory.adjustment` pending item with the reason; the close of the adjustment resolves the item. Somebody
 * else running it meanwhile is not a failure. Fault-isolated per adjustment.
 */
export async function reconcileStockAdjustments(deps: StockAdjustmentReconcileDeps): Promise<ReconcileSummary> {
  const stalled = await deps.listStalled();
  const summary: ReconcileSummary = { total: stalled.length, synced: 0, idempotentHits: 0, failed: 0, blocked: 0 };
  for (const { ownerUserId, unitId, adjustmentId } of stalled) {
    const report = (reasonCode: ReconcilePendingReasonCodeValue, reasonDetail: string) =>
      reportPendingSafely(deps.reportPending, summary, { ownerUserId, unitId, sourceType: INVENTORY_ADJUSTMENT_SOURCE_TYPE, sourceId: adjustmentId, reasonCode, reasonDetail });
    try {
      const { status, blockedReason } = await deps.resume(resolveAccountingScopeInternal({ userId: ownerUserId }, unitId), adjustmentId);
      if (!isStockAdjustmentOpen(status)) {
        summary.synced++;
      } else if (blockedReason) {
        summary.blocked = (summary.blocked ?? 0) + 1;
        const { reasonCode, reasonDetail } = blockedPending(blockedReason);
        await report(reasonCode, reasonDetail);
      } else {
        summary.idempotentHits++; // somebody else took it over right after this run let it go
      }
    } catch (error) {
      if (error instanceof AppError && error.errorCode === 'ADJUSTMENT_BUSY') {
        summary.idempotentHits++;
        continue;
      }
      summary.failed++;
      const reason = error instanceof Error ? error.message : String(error);
      logger.error('Reconcile failed for stock adjustment — continuing', { adjustmentId, error: reason });
      await report('FAILED', reason);
    }
  }
  if (stalled.length > 0) logger.info('Stock adjustment reconcile complete', { ...summary });
  return summary;
}

/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-16 — keeps the stock of the applied adjustments and the imported opening balance from adding up twice,
 * in every unit that has one, by state: it also finds the balance the accountant reversed. The service records what stopped it.
 */
export async function reconcileOpeningOverlaps(service: Pick<OpeningOverlapService, 'listUnits' | 'settleUnit'>): Promise<ReconcileSummary> {
  const units = await service.listUnits();
  const summary: ReconcileSummary = { total: units.length, synced: 0, idempotentHits: 0, failed: 0, blocked: 0 };
  for (const { ownerUserId, unitId } of units) {
    const { settled, blocked, failed } = await service.settleUnit(resolveAccountingScopeInternal({ userId: ownerUserId }, unitId));
    summary.synced += settled;
    summary.blocked = (summary.blocked ?? 0) + blocked;
    summary.failed += failed;
  }
  if (summary.synced + summary.failed + (summary.blocked ?? 0) > 0) logger.info('Opening overlap reconcile complete', { ...summary });
  return summary;
}

/** One `expiry` movement (the subledger fact) with its owning tenant. */
export interface PackageExpiryMovement {
  ownerUserId: string;
  unitId: string;
  movementKey: string;
  amountCents: number;
}

export interface PackageExpiryPostingReconcileDeps extends PackageExpiryEffectsDeps {
  listExpiryMovements: () => Promise<PackageExpiryMovement[]>;
  hasExistingEntry: (scope: AccountingScope, sourceType: string, sourceId: string) => Promise<boolean>;
}

/**
 * Item 11 + §5.2 item 9.5 re-drive — for every `expiry` movement: books the missing posting
 * `('sale.package.expired', movementKey)` (idempotent on PostingService's @@unique), then emits the missing
 * expiry NFS-e when the profile is CONSUMO (idempotent on the document's @@unique). A movement already posted
 * and already with its note (or not CONSUMO) is a silent no-op. Pending rows reuse the movement key.
 * atalho: lê todos os movimentos `expiry` a cada tick; upgrade = filtrar por "sem lançamento/sem nota" no SQL se a tabela crescer.
 */
export async function reconcileSalePackageExpiryPosting(deps: PackageExpiryPostingReconcileDeps): Promise<ReconcileSummary> {
  const movements = await deps.listExpiryMovements();
  const summary: ReconcileSummary = { total: movements.length, synced: 0, idempotentHits: 0, failed: 0, blocked: 0 };

  for (const m of movements) {
    try {
      const parsed = parseExpiryMovementKey(m.movementKey);
      if (!parsed) throw new Error(`Movimento de vencimento com chave inválida '${m.movementKey}'.`);
      const scope = resolveAccountingScopeInternal({ userId: m.ownerUserId }, m.unitId);
      const needsPosting = !(await deps.hasExistingEntry(scope, PACKAGE_EXPIRED_SOURCE_TYPE, m.movementKey));
      const nfse = await applyPackageExpiryEffects(deps, scope, { movementKey: m.movementKey, amountCents: m.amountCents, expiresOn: parsed.expiresOn }, needsPosting);
      if (needsPosting || nfse === 'emitted') {
        summary.synced++;
        logger.info('Reconcile completed package expiry effects', { movementKey: m.movementKey, posted: needsPosting, nfse });
        await reportResolvedSafely(deps.reportResolved, { ownerUserId: m.ownerUserId, unitId: m.unitId, sourceType: PACKAGE_EXPIRED_SOURCE_TYPE, sourceId: m.movementKey });
      } else {
        summary.idempotentHits++;
      }
    } catch (error) {
      await capturePackageExpiryFailure(deps, summary, m, error);
    }
  }

  logger.info('Package expiry posting/NFS-e re-drive complete', { ...summary });
  return summary;
}

/**
 * Production collaborators of the two expiry passes. Exported so the integration test drives the SAME wiring
 * with an advanced clock (`today`) instead of a parallel reimplementation.
 */
export function buildPackageExpiryDeps(opts: {
  today?: (scope: AccountingScope) => string;
  reportPending?: ReconcileOutcomeReporter['reportPending'];
  reportResolved?: ReconcileOutcomeReporter['reportResolved'];
} = {}): PackageExpiryReconcileDeps & PackageExpiryPostingReconcileDeps {
  const factory = getFactory();
  const dtRepo = factory.getDynamicTableRepository();
  const pkgRepo = new PackageBalanceRepository();
  const journalRepo = new JournalEntryRepository();
  const periodRepo = new AccountingPeriodRepository();

  const salesTableOf = async (ownerUserId: string) => dtRepo.findTableByInternalName(ownerUserId, 'sales');

  return {
    reportPending: opts.reportPending,
    reportResolved: opts.reportResolved,
    today: opts.today ?? ((scope) => scopeToday(scope)),
    listCandidates: async () =>
      (await pkgRepo.listExpiryCandidates()).map((b) => ({
        ownerUserId: b.userId,
        unitId: b.unitId,
        balanceId: b.id,
        customerId: b.customerId,
        packageId: b.packageId,
        expiresOn: expiresOnFromDb(b.expiresAt)!,
      })),
    // 9.1 — same predicate as the consumption pass' listing (Finalized + Paid + 'Package Balance' + persisted
    // paidWithPackageId), but WITHOUT the trailing watermark: the job acts ≥ 2 days after the last valid day, long
    // after a consumption's row left the 15-min window, so the watermarked listing would never see it.
    findPendingConsumption: async (scope, c) => {
      const salesTable = await salesTableOf(scope.ownerUserId);
      if (!salesTable) return null;
      const rows = await dtRepo.findRowsByFieldValue(salesTable.id, 'paidWithPackageId', c.packageId);
      for (const row of rows) {
        const d = (row.data ?? {}) as Record<string, unknown>;
        if (d.unitId !== c.unitId || d.customerId !== c.customerId) continue;
        if (d.status !== 'Finalized' || d.paymentStatus !== 'Paid' || d.paymentMethod !== 'Package Balance') continue;
        if (!(await pkgRepo.findMovement(scope, row.id, 'debit'))) return row.id;
      }
      return null;
    },
    findReversedOrigin: async (scope, c) => {
      const credits = await pkgRepo.listCreditMovements(scope, c.customerId, c.packageId);
      if (credits.length === 0) return null;
      const rows = await dtRepo.findDataByIds(credits.map((m) => m.saleId));
      for (const r of rows) {
        const status = ((r.data ?? {}) as Record<string, unknown>).status;
        if (status !== 'Cancelled' && status !== 'Returned') continue;
        // E-1: a cancellation whose credit was already taken back no longer blocks the expiry.
        if (status === 'Cancelled' && (await pkgRepo.findMovement(scope, r.id, 'reversal'))) continue;
        return r.id;
      }
      return null;
    },
    hasMapper: (unitId, sourceType) => factory.getAccountingSyncService().hasMapper(unitId, sourceType),
    isPeriodOpen: async (scope, dateOnly) => {
      const period = await periodRepo.findByYearMonth(scope, Number(dateOnly.slice(0, 4)), Number(dateOnly.slice(5, 7)));
      return period?.status === 'OPEN';
    },
    expireDue: (scope, balanceId, today) => factory.getPackageBalanceService().expireDue(scope, balanceId, today),
    nextMovementKey: (scope, c) => factory.getPackageBalanceService().nextExpiryMovementKey(scope, c.balanceId, c.expiresOn),
    sync: (scope, event) => factory.getAccountingSyncService().sync(scope, event),
    emitExpiryNfse: (scope, movementKey) => factory.getFiscalDocumentEmissionService().emitPackageExpiry(scope, movementKey),
    listExpiryMovements: async () =>
      (await pkgRepo.listMovementsOfKind('expiry')).map((m) => ({
        ownerUserId: m.userId,
        unitId: m.unitId,
        movementKey: m.saleId,
        amountCents: centsFromDb(m.deltaCents),
      })),
    hasExistingEntry: (scope, sourceType, sourceId) =>
      journalRepo.findBySource(scope, sourceType, sourceId).then((entry) => entry != null),
  };
}

// ─── Physical × subledger inventory check (BE-INCR-INVENTORY-TIEOUT / LAC-E) ─────────────────

export interface PhysicalInventoryDeps {
  /** Every (owner, unit) scope that has live subledger valuation rows. */
  listInventoryScopes: () => Promise<Array<{ ownerUserId: string; unitId: string }>>;
  /** Live valuation rows of the scope: productRef + qtyOnHand. */
  listSubledgerItems: (
    scope: AccountingScope,
  ) => Promise<Array<{ productRef: string; qtyOnHand: number }>>;
  /** Σ physical `productUnits.stock` of the scope, keyed by productRef (= DT productId). */
  sumPhysicalByProduct: (scope: AccountingScope) => Promise<Map<string, number>>;
  /**
   * F-E1(a): the subledger's own snapshot↔movements repairer (InventoryService.reconcileInventory).
   * Conservative by construction (recomputes from the append-only log); runs best-effort BEFORE the
   * physical comparison so the compare reads a self-consistent subledger.
   */
  reconcileSubledger: (scope: AccountingScope) => Promise<{ itemsChecked: number; itemsRepaired: number }>;
}

/**
 * WARN-ONLY reconciliation: compare physical stock (DynamicTable `productUnits.stock`) against the
 * valued subledger (`InventoryItem.qtyOnHand`) per scope, aggregated by product (F-E3(a) — the
 * subledger has no per-unit granularity). NEVER writes to either side; a divergence is logged for a
 * human. The signature case it exists to catch (LAC-D): physical stock > 0 with NO subledger row —
 * merchandise that entered through the stock screen and was never valued (revenue-without-COGS).
 * Called OUTSIDE the summary merge so it can never hold the watermark back (F-W2F-4).
 */
export async function reconcilePhysicalInventory(
  deps: PhysicalInventoryDeps,
): Promise<{ checked: number; divergences: number }> {
  const scopes = await deps.listInventoryScopes();
  let checked = 0;
  let divergences = 0;

  for (const { ownerUserId, unitId } of scopes) {
    try {
      const scope = resolveAccountingScopeInternal({ userId: ownerUserId }, unitId);

      // F-E1(a): self-repair the subledger first (best-effort; isolated so a repair failure never
      // kills the comparison of the remaining scopes).
      try {
        const repaired = await deps.reconcileSubledger(scope);
        if (repaired.itemsRepaired > 0) {
          logger.warn('Inventory subledger self-repair applied during physical check', {
            ownerUserId,
            unitId,
            ...repaired,
          });
        }
      } catch (error) {
        logger.error('Inventory subledger self-repair failed — comparing anyway', {
          ownerUserId,
          unitId,
          error: error instanceof Error ? error.message : String(error),
        });
      }

      const [items, physical] = await Promise.all([
        deps.listSubledgerItems(scope),
        deps.sumPhysicalByProduct(scope),
      ]);

      // Union of productRefs on both sides: a subledger row without physical stock diverges the
      // same way physical stock without a valuation row does (the LAC-D signature).
      const refs = new Set<string>([...items.map((i) => i.productRef), ...physical.keys()]);
      for (const ref of refs) {
        checked++;
        const subledgerQty = items.find((i) => i.productRef === ref)?.qtyOnHand ?? 0;
        const physicalQty = physical.get(ref) ?? 0;
        if (subledgerQty !== physicalQty) {
          divergences++;
          logger.warn('Physical × subledger inventory divergence (warn-only, not autocorrected)', {
            ownerUserId,
            unitId,
            productRef: ref,
            physicalQty,
            subledgerQty,
          });
        }
      }
    } catch (error) {
      logger.error('Physical × subledger inventory check failed — continuing', {
        ownerUserId,
        unitId,
        error: error instanceof Error ? error.message : String(error),
      });
      continue;
    }
  }

  logger.info('Physical × subledger inventory reconcile complete', { checked, divergences });
  return { checked, divergences };
}

/** Moeda da venda sem `currency` gravada: a do razão do dono da linha (nas listas em lote não há um escopo só). */
function moedaDoRazao(ownerUserId: string, unitId: unknown): string {
  return resolveAccountingScopeInternal({ userId: ownerUserId }, typeof unitId === 'string' ? unitId : '').baseCurrencyCode;
}

/** Sum two summaries into one (the job runs CRM + sale passes and reports the total). */
function mergeSummaries(a: ReconcileSummary, b: ReconcileSummary): ReconcileSummary {
  return {
    total: a.total + b.total,
    synced: a.synced + b.synced,
    idempotentHits: a.idempotentHits + b.idempotentHits,
    failed: a.failed + b.failed,
    blocked: (a.blocked ?? 0) + (b.blocked ?? 0),
    pendingWriteFailed: (a.pendingWriteFailed ?? 0) + (b.pendingWriteFailed ?? 0),
  };
}

/** Production wiring: assemble real collaborators and run BOTH reconciliation passes. */
export async function runAccountingSyncReconcile(): Promise<ReconcileSummary> {
  const factory = getFactory();
  const dtRepo = factory.getDynamicTableRepository();
  const sync = factory.getAccountingSyncService();
  const posting = factory.getPostingService();
  const journalRepo = new JournalEntryRepository();
  const watermarkRepo = factory.getJobWatermarkRepository();

  // Everything below is the body of ONE reconciliation round, closed over `updatedAtFrom` (the
  // trailing watermark — see the module docstring and `withReconcileWatermark`). It is invoked
  // by `withReconcileWatermark` below, which only persists the advanced watermark if this
  // resolves without throwing.
  const runPasses = async (updatedAtFrom: Date): Promise<ReconcileSummary> => {
    const hasExistingEntry = (scope: AccountingScope, sourceType: string, sourceId: string) =>
      journalRepo.findBySource(scope, sourceType, sourceId).then((entry) => entry != null);
    const doSync = (scope: AccountingScope, event: AccountingEvent) => sync.sync(scope, event);

    // For the cancellations pass: locate an entry (id + status) and reverse it via PostingService.
    const findEntry = (scope: AccountingScope, sourceType: string, sourceId: string) =>
      journalRepo
        .findBySource(scope, sourceType, sourceId)
        .then((entry) => (entry ? { id: entry.id, status: entry.status } : null));
    const reverse = async (scope: AccountingScope, unitId: string, entryId: string) => {
      await posting.reverseEntry(scope, {
        unitId,
        lancamentoId: entryId,
        reversalPostingDate: scopeToday(scope),
        reason: 'Cancelamento da venda — estorno refeito pela reconciliação contábil',
        automaticWriter: true,
      });
    };

    // BE-INCR-RECONCILE-PENDING (nó C7, Fork 2-b) — reporter pair threaded into every pass below.
    // Instantiated directly here (NOT via getFactory()/a Service+Policy), mirroring the existing
    // pattern for JournalEntryRepository/PackageBalanceRepository above: the job's write-path
    // collaborators are system-actor infra, not an HTTP-authenticated operation — Policy checks
    // apply to the Service used by the rescan ROUTE (Fork 3-b), never to this bulk tick.
    const pendingRepo = new ReconcilePendingRepository();
    const reportPending = async (item: ReconcilePendingCaptureItem) => {
      const scope = resolveAccountingScopeInternal({ userId: item.ownerUserId }, item.unitId);
      await pendingRepo.upsertPending(scope, {
        sourceType: item.sourceType,
        sourceId: item.sourceId,
        reasonCode: item.reasonCode,
        reasonDetail: item.reasonDetail,
      });
    };
    const reportResolved = async (item: {
      ownerUserId: string;
      unitId: string;
      sourceType: string;
      sourceId: string;
    }) => {
      const scope = resolveAccountingScopeInternal({ userId: item.ownerUserId }, item.unitId);
      await pendingRepo.resolvePending(scope, item.sourceType, item.sourceId);
    };

    /** Normalize the sale `sales` rows of a given status across every tenant, since the watermark. */
    const listSalesByStatus = async (status: string) => {
      const tables = await prisma.dynamicTable.findMany({
        where: { internalName: 'sales' },
        select: { id: true, userId: true },
      });
      const out: Array<{ ownerUserId: string; row: { id: string; data: Record<string, unknown> } }> = [];
      for (const table of tables) {
        const rows = await dtRepo.findRowsByFieldValueSince(table.id, 'status', status, updatedAtFrom);
        for (const row of rows) {
          out.push({ ownerUserId: table.userId, row: { id: row.id, data: row.data as Record<string, unknown> } });
        }
      }
      return out;
    };

    // Prepaid package collaborators (Incremento G P6). PackageBalanceRepository is instantiated here
    // (same pattern as JournalEntryRepository) — features/packages is reused, not modified.
    const pkgRepo = new PackageBalanceRepository();
    const pkgService = factory.getPackageBalanceService();
    const hasCreditMovement = (scope: AccountingScope, saleId: string) =>
      pkgRepo.findMovement(scope, saleId, 'credit').then((m) => m != null);
    const hasDebitMovement = (scope: AccountingScope, saleId: string) =>
      pkgRepo.findMovement(scope, saleId, 'debit').then((m) => m != null);
    const creditBalance = (scope: AccountingScope, cmd: PackageCreditCommand) => pkgService.creditFromSale(scope, cmd);
    const debitBalance = (
      scope: AccountingScope,
      cmd: { customerId: string; packageId: string; saleId: string; amountCents: number },
    ) => pkgService.debitForConsumption(scope, cmd);

    // Classify every Finalized sale ONCE (all-Package routing + single packageId), reused by the
    // revenue pass (skip all-Package), the package-origin pass and the settlement ordering gate.
    const classifySales = async (status: string) => {
      const found = await listSalesByStatus(status);
      const out: Array<{
        ownerUserId: string;
        row: { id: string; data: Record<string, unknown> };
        isAllPackage: boolean;
        packageId: string;
        revenueByNature: { serviceReais: number; productReais: number };
        productLines: ProductLine[];
      }> = [];
      for (const { ownerUserId, row } of found) {
        const info = await loadSalePackageInfo(ownerUserId, row.id);
        out.push({
          ownerUserId,
          row,
          isAllPackage: info.kind === 'Package',
          packageId: info.packageIds.length === 1 ? info.packageIds[0] : '',
          revenueByNature: info.revenueByNature,
          productLines: info.productLines,
        });
      }
      return out;
    };
    const classifiedFinalized = await classifySales('Finalized');
    // INV F-42.1 (A1): a Returned sale whose revenue was never booked (e.g. skipped by a closed month)
    // is invisible to a Finalized-only pass, so its return would stay pending forever. The revenue pass
    // also covers those; idempotent (hasExistingEntry), and it runs BEFORE the returns pass.
    const revenueCandidates = withReturnedSalesPendingRevenue(classifiedFinalized, await classifySales('Returned'));
    // #1680 (M1): a PAID sale can now be Returned. If its settlement (or recebimento) bridge failed before the return,
    // a Finalized-only pass would never re-drive it; the paid candidates are the same Finalized + Returned set.
    const paidCandidates = revenueCandidates.filter(({ row }) => row.data.paymentStatus === 'Paid');

    const crm = await reconcileCrmReceivables({
      listWonOpportunities: async () => {
        // Cross-tenant discovery: every crmOpportunities table (each owned by a userId).
        const tables = await prisma.dynamicTable.findMany({
          where: { internalName: 'crmOpportunities' },
          select: { id: true, userId: true },
        });
        const out: WonOpportunity[] = [];
        for (const table of tables) {
          const rows = await dtRepo.findRowsByFieldValueSince(table.id, 'status', 'Won', updatedAtFrom);
          for (const row of rows) {
            const data = row.data as Record<string, unknown>;
            out.push({
              ownerUserId: table.userId,
              opportunityId: row.id,
              unitId: typeof data.unitId === 'string' ? data.unitId : '',
              amount: typeof data.amount === 'number' ? data.amount : NaN,
              occurredAt:
                typeof data.closedAt === 'string' ? data.closedAt : new Date().toISOString(),
              label: typeof data.name === 'string' ? data.name : `Oportunidade ${row.id}`,
              accountRef: typeof data.accountId === 'string' ? data.accountId : undefined,
            });
          }
        }
        return out;
      },
      book: (scope, fact) => factory.getCrmReceivableBridge().bookWonOpportunity(scope, fact),
      reportPending,
      reportResolved,
    });

    const sale = await reconcileSaleSales({
      listFinalizedSales: async () =>
        revenueCandidates.map(({ ownerUserId, row, isAllPackage, revenueByNature }) => ({
          ownerUserId,
          saleId: row.id,
          unitId: typeof row.data.unitId === 'string' ? row.data.unitId : '',
          amount: typeof row.data.totalAmount === 'number' ? row.data.totalAmount : NaN,
          currency: typeof row.data.currency === 'string' ? row.data.currency : moedaDoRazao(ownerUserId, row.data.unitId),
          occurredAt: typeof row.data.date === 'string' ? row.data.date : new Date().toISOString(),
          isAllPackage,
          revenueByNature,
        })),
      hasExistingEntry,
      sync: doSync,
      reportPending,
      reportResolved,
    });

    const cancellations = await reconcileSaleCancellations({
      listCancelledSales: async () => {
        const found = await listSalesByStatus('Cancelled');
        return found.map(({ ownerUserId, row }) => ({
          ownerUserId,
          saleId: row.id,
          unitId: typeof row.data.unitId === 'string' ? row.data.unitId : '',
        }));
      },
      findEntry,
      reverse,
      reversePackageCredit: (scope, saleId) => factory.getPackageBalanceService().reverseCreditFromSale(scope, saleId),
      reportPending,
      reportResolved,
    });

    const returns = await reconcileSaleReturns({
      listReturnedSales: async () => {
        const found = await listSalesByStatus('Returned');
        const out: ReturnedSale[] = [];
        for (const { ownerUserId, row } of found) {
          // INV F-42.1: a venda só de pacote não tem receita — o gate de ordem não se aplica a ela.
          const isAllPackage = (await loadSalePackageInfo(ownerUserId, row.id)).kind === 'Package';
          out.push({
            ownerUserId,
            isAllPackage,
            saleId: row.id,
            unitId: typeof row.data.unitId === 'string' ? row.data.unitId : '',
            amount: typeof row.data.totalAmount === 'number' ? row.data.totalAmount : NaN,
            currency: typeof row.data.currency === 'string' ? row.data.currency : moedaDoRazao(ownerUserId, row.data.unitId),
            occurredAt:
              typeof row.data.returnedAt === 'string'
                ? row.data.returnedAt
                : typeof row.data.date === 'string'
                  ? row.data.date
                  : new Date().toISOString(),
          });
        }
        return out;
      },
      hasExistingEntry,
      sync: doSync,
      reportPending,
      reportResolved,
    });

    const issRetido = await reconcileIssRetido({
      listNotas: async () => {
        const abertas = await prisma.reconcilePendingItem.findMany({
          where: { sourceType: ISS_RETIDO_SOURCE_TYPE, resolvedAt: null },
          select: { sourceId: true, userId: true, unitId: true },
        });
        const notas = await factory.getFiscalDocumentRepository().listIssRetidoForaDoRazao(ISS_RETIDO_SOURCE_TYPE);
        return [...new Map([...abertas.map((a) => ({ id: a.sourceId, userId: a.userId, unitId: a.unitId })), ...notas].map((n) => [n.id, n])).values()];
      },
      sync: (scope, id) => factory.getIssRetidoContabilService().sync(scope, id),
      reportPending,
      reportResolved,
    });

    const settlements = await reconcileSaleSettlements({
      listSettledSales: async () =>
        paidCandidates
          .map(({ ownerUserId, row, isAllPackage }) => ({
            ownerUserId,
            saleId: row.id,
            unitId: typeof row.data.unitId === 'string' ? row.data.unitId : '',
            amount: typeof row.data.totalAmount === 'number' ? row.data.totalAmount : NaN,
            currency: typeof row.data.currency === 'string' ? row.data.currency : moedaDoRazao(ownerUserId, row.data.unitId),
            occurredAt:
              typeof row.data.paidAt === 'string'
                ? row.data.paidAt
                : typeof row.data.date === 'string'
                  ? row.data.date
                  : new Date().toISOString(),
            paymentMethod: typeof row.data.paymentMethod === 'string' ? row.data.paymentMethod : '',
            ...(typeof row.data.paidAt === 'string' ? { paidAt: row.data.paidAt } : {}),
            isAllPackage,
          })),
      hasExistingEntry,
      sync: doSync,
      reportPending,
      reportResolved,
    });

    // Sale CMV (INCR-INVENTORY Body 2) — re-drive the cost-of-goods razão for every Finalized
    // non-package sale with product lines whose 'sale.cogs' entry is missing (Gap 2 recovery).
    const cogs = await reconcileSaleCogs({
      listCogsSales: async () =>
        classifiedFinalized
          .filter(({ isAllPackage, productLines }) => !isAllPackage && productLines.length > 0)
          .map(({ ownerUserId, row, productLines }) => ({
            ownerUserId,
            saleId: row.id,
            unitId: typeof row.data.unitId === 'string' ? row.data.unitId : '',
            currency: typeof row.data.currency === 'string' ? row.data.currency : moedaDoRazao(ownerUserId, row.data.unitId),
            occurredAt: typeof row.data.date === 'string' ? row.data.date : new Date().toISOString(),
            productLines,
          })),
      hasExistingEntry,
      recordSaleCogs: (scope, params) => factory.getInventoryService().recordSaleCogs(scope, params),
      sync: doSync,
      reportPending,
      reportResolved,
    });

    // Fiscal revenue subledger (X14 PR-2 item 15) for every Finalized non-package sale lacking it.
    const receitaFiscal = await reconcileReceitaFiscal({
      listSales: async () =>
        classifiedFinalized
          .filter(({ isAllPackage }) => !isAllPackage)
          .map(({ ownerUserId, row }) => ({
            ownerUserId,
            saleId: row.id,
            unitId: typeof row.data.unitId === 'string' ? row.data.unitId : '',
            amount: typeof row.data.totalAmount === 'number' ? row.data.totalAmount : NaN,
            date: typeof row.data.date === 'string' ? row.data.date : undefined,
          })),
      hasExistingEntry,
      alreadyRecorded: (scope, saleId) => factory.getReceitaFiscalService().vendaRegistrada(scope, saleId),
      record: async (scope, sale, dia) =>
        factory.getReceitaFiscalService().registrarVenda(scope, {
          saleId: sale.saleId,
          amount: sale.amount,
          dia,
          lines: await loadSaleRevenueLines(sale.ownerUserId, sale.saleId),
          tomadorTipo: await loadSaleTomadorTipo(sale.ownerUserId, sale.saleId),
        }),
    });

    // X14 PR-3: negative subledger lines of Cancelled/Returned sales (mirror of the reversal / D 3.2).
    const diaDe = (e: { date: Date } | null) => (e ? e.date.toISOString().slice(0, 10) : null);
    const receitaFiscalEstornos = await reconcileReceitaFiscalEstornos({
      listSales: async () => {
        const out: ReceitaFiscalEstornoSale[] = [];
        for (const [status, tipo] of [['Cancelled', 'CANCELAMENTO'], ['Returned', 'DEVOLUCAO']] as const) {
          for (const { ownerUserId, row } of await listSalesByStatus(status)) {
            out.push({
              ownerUserId,
              saleId: row.id,
              unitId: typeof row.data.unitId === 'string' ? row.data.unitId : '',
              amount: typeof row.data.totalAmount === 'number' ? row.data.totalAmount : NaN,
              tipo,
            });
          }
        }
        return out;
      },
      eventDay: async (scope, sale) => {
        if (sale.tipo === 'DEVOLUCAO') return diaDe(await journalRepo.findBySource(scope, 'sale.returned', sale.saleId));
        const original = await journalRepo.findBySource(scope, 'sale.finalized', sale.saleId);
        return original?.reversedById ? diaDe(await journalRepo.findById(scope, original.reversedById)) : null;
      },
      revenueDay: async (scope, saleId) => diaDe(await journalRepo.findBySource(scope, 'sale.finalized', saleId)),
      alreadyRecorded: (scope, saleId, tipo) => factory.getReceitaFiscalService().vendaRegistrada(scope, saleId, tipo),
      recordVenda: async (scope, sale, dia) =>
        factory.getReceitaFiscalService().registrarVenda(scope, {
          saleId: sale.saleId,
          amount: sale.amount,
          dia,
          lines: await loadSaleRevenueLines(sale.ownerUserId, sale.saleId),
          tomadorTipo: await loadSaleTomadorTipo(sale.ownerUserId, sale.saleId),
        }),
      recordEstorno: (scope, sale, dia) => factory.getReceitaFiscalService().registrarEstorno(scope, sale.saleId, sale.tipo, dia),
    });

    // X14-CAIXA PR-1 (itens 3–5): recebimento de toda venda liquidada (e o estorno dela) — base do DAS no caixa.
    const receitaFiscalRecebimentos = await reconcileReceitaFiscalRecebimentos({
      listSales: async () => {
        const out = paidCandidates.map(({ ownerUserId, row, isAllPackage }) => recebimentoSaleFromRow(ownerUserId, row, isAllPackage));
        for (const { ownerUserId, row } of await listSalesByStatus('Cancelled')) {
          out.push(recebimentoSaleFromRow(ownerUserId, row, (await loadSalePackageInfo(ownerUserId, row.id)).kind === 'Package'));
        }
        return out;
      },
      ...ledgerDays(),
    });

    // Package origin (C 2.1.1 + balance credit) for every all-Package Finalized sale.
    const packageOrigin = await reconcileSalePackageOrigin({
      listPackageSales: async () =>
        classifiedFinalized
          .filter(({ isAllPackage }) => isAllPackage)
          .map(({ ownerUserId, row, packageId }) => ({
            ownerUserId,
            saleId: row.id,
            unitId: typeof row.data.unitId === 'string' ? row.data.unitId : '',
            amount: typeof row.data.totalAmount === 'number' ? row.data.totalAmount : NaN,
            currency: typeof row.data.currency === 'string' ? row.data.currency : moedaDoRazao(ownerUserId, row.data.unitId),
            occurredAt: typeof row.data.date === 'string' ? row.data.date : new Date().toISOString(),
            customerId: typeof row.data.customerId === 'string' ? row.data.customerId : '',
            packageId,
          })),
      hasExistingEntry,
      sync: doSync,
      hasCreditMovement,
      creditBalance,
      loadValidityDays: loadPackageValidityDays,
      reportPending,
      reportResolved,
    });

    // Package consumption (balance debit) for every Finalized+Paid Package-Balance sale.
    const packageConsumption = await reconcileSalePackageConsumption({
      listPackageConsumptions: async () =>
        classifiedFinalized
          .filter(
            ({ row }) => row.data.paymentStatus === 'Paid' && row.data.paymentMethod === 'Package Balance',
          )
          .map(({ ownerUserId, row }) => ({
            ownerUserId,
            saleId: row.id,
            unitId: typeof row.data.unitId === 'string' ? row.data.unitId : '',
            amount: typeof row.data.totalAmount === 'number' ? row.data.totalAmount : NaN,
            customerId: typeof row.data.customerId === 'string' ? row.data.customerId : '',
            paidWithPackageId:
              typeof row.data.paidWithPackageId === 'string' ? row.data.paidWithPackageId : '',
          })),
      hasDebitMovement,
      debitBalance,
      reportPending,
      reportResolved,
    });

    // Warn-only: prepaid balance Σ vs 2.1.1 liability per (tenant, unit). Never autocorrects.
    await reconcilePackageBalanceVsLiability({
      listBalanceSums: async () => {
        const grouped = await prisma.customerPackageBalance.groupBy({
          by: ['userId', 'unitId'],
          where: { deletedAt: null },
          _sum: { balanceCents: true },
        });
        return grouped.map((g) => ({
          ownerUserId: g.userId,
          unitId: g.unitId,
          balanceCents: centsFromDb(g._sum.balanceCents ?? 0n),
        }));
      },
      getLiabilityCents: async (scope: AccountingScope) => {
        const account = await prisma.account.findFirst({
          where: { userId: scope.ownerUserId, unitId: scope.unitId, code: PACOTES_PRE_PAGOS_CODE, deletedAt: null },
          select: { id: true },
        });
        if (!account) return 0;
        const agg = await prisma.posting.aggregate({
          // Same ledger-status class as the reports (see LEDGER_STATUSES JSDoc): including
          // 'Reconciled' keeps the liability balance stable once a package entry is bank-reconciled.
          where: { accountId: account.id, entry: { status: { in: LEDGER_STATUSES } } },
          _sum: { debitCents: true, creditCents: true },
        });
        // 2.1.1 is a liability (credit-normal): balance = Σcredit − Σdebit.
        return centsFromDb(agg._sum.creditCents ?? 0n) - centsFromDb(agg._sum.debitCents ?? 0n);
      },
    });

    // Warn-only: physical stock (DT productUnits) × valued subledger (InventoryItem), per scope.
    // Outside the summary reduce AND wrapped in its own try/catch — a divergence or ANY failure
    // here (including scope enumeration IO) never holds the watermark back (F-W2F-4).
    const readProductUnitRows = async (ownerUserId: string) => {
      const tables = await prisma.dynamicTable.findMany({
        where: { internalName: 'productUnits', userId: ownerUserId },
        select: { id: true },
      });
      if (tables.length === 0) return [];
      const rows = await prisma.dynamicTableData.findMany({
        where: { dynamicTableId: { in: tables.map((t) => t.id) }, deletedAt: null },
        select: { data: true },
      });
      return rows.map((r) => r.data as Record<string, unknown>);
    };
    try {
      await reconcilePhysicalInventory({
      listInventoryScopes: async () => {
        // Union of both sides: subledger scopes (valued rows) ∪ physical scopes (productUnits rows) —
        // the LAC-D signature (physical stock never valued) only exists on the physical side.
        const keys = new Map<string, { ownerUserId: string; unitId: string }>();
        const grouped = await prisma.inventoryItem.groupBy({
          by: ['userId', 'unitId'],
          where: { deletedAt: null },
        });
        for (const g of grouped) keys.set(`${g.userId}::${g.unitId}`, { ownerUserId: g.userId, unitId: g.unitId });
        const tables = await prisma.dynamicTable.findMany({
          where: { internalName: 'productUnits' },
          select: { id: true, userId: true },
        });
        for (const table of tables) {
          const rows = await prisma.dynamicTableData.findMany({
            where: { dynamicTableId: table.id, deletedAt: null },
            select: { data: true },
          });
          for (const row of rows) {
            const data = row.data as Record<string, unknown>;
            const unitId = typeof data.unitId === 'string' ? data.unitId : '';
            if (unitId) keys.set(`${table.userId}::${unitId}`, { ownerUserId: table.userId, unitId });
          }
        }
        return [...keys.values()];
      },
      listSubledgerItems: async (scope) => {
        const items = await prisma.inventoryItem.findMany({
          where: { userId: scope.ownerUserId, unitId: scope.unitId, deletedAt: null },
          select: { productRef: true, qtyOnHand: true },
        });
        return items.map((i) => ({ productRef: i.productRef, qtyOnHand: i.qtyOnHand }));
      },
      sumPhysicalByProduct: async (scope) => {
        const out = new Map<string, number>();
        for (const data of await readProductUnitRows(scope.ownerUserId)) {
          if ((typeof data.unitId === 'string' ? data.unitId : '') !== scope.unitId) continue;
          const productRef = typeof data.productId === 'string' ? data.productId : String(data.productId ?? '');
          if (!productRef) continue;
          const stock = typeof data.stock === 'number' && Number.isFinite(data.stock) ? data.stock : 0;
          out.set(productRef, (out.get(productRef) ?? 0) + stock);
        }
        return out;
      },
      reconcileSubledger: (scope) => factory.getInventoryService().reconcileInventory(scope),
      });
    } catch (error) {
      // Warn-only por contrato: nem a enumeração de escopos pode derrubar runPasses (o watermark
      // e o summary das 8 passadas não pertencem a este check).
      logger.error('Physical × subledger inventory check aborted — continuing', {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    // BE-INCR-PACOTE-VALIDADE (F-PV-7 a): vencimento + re-drive do lançamento/NFS-e do vencido. Fora do reduce
    // do summary e num try/catch próprio — nunca seguram a marca d'água (como o check físico acima). Os itens
    // falhos/bloqueados ficam na tabela de pendências (chave = movimento `expiry`).
    try {
      const expiryDeps = buildPackageExpiryDeps({ reportPending, reportResolved });
      await reconcilePackageExpiry(expiryDeps);
      await reconcileSalePackageExpiryPosting(expiryDeps);
    } catch (error) {
      logger.error('Package expiry passes aborted — continuing', {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    // BE-INCR-ESTOQUE-COM-VALOR EV-13: depois da passada do CMV (a pendência de venda sem custo já está escrita) e, como as de cima,
    // fora do reduce do summary: um ajuste parado não segura a marca d'água das passadas por janela.
    try {
      const adjustments = factory.getStockAdjustmentService();
      await reconcileStockAdjustments({
        listStalled: () => adjustments.listStalled(),
        resume: (scope, adjustmentId) => adjustments.resume(scope, adjustmentId),
        reportPending,
      });
    } catch (error) {
      logger.error('Stock adjustment pass aborted — continuing', { error: error instanceof Error ? error.message : String(error) });
    }
    // EV-16: depois dela, com os ajustes já terminados, e pela mesma razão fora do reduce.
    try {
      await reconcileOpeningOverlaps(factory.getOpeningOverlapService());
    } catch (error) {
      logger.error('Opening overlap pass aborted — continuing', { error: error instanceof Error ? error.message : String(error) });
    }

    return [crm, sale, cancellations, returns, issRetido, settlements, cogs, receitaFiscal, receitaFiscalEstornos, receitaFiscalRecebimentos, packageOrigin, packageConsumption].reduce(
      mergeSummaries,
    );
  };

  return withReconcileWatermark(
    {
      getWatermark: () => watermarkRepo.get(RECONCILE_WATERMARK_JOB),
      setWatermark: (watermarkAt) => watermarkRepo.set(RECONCILE_WATERMARK_JOB, watermarkAt),
      now: () => new Date(),
    },
    runPasses,
  );
}

// ───────────────────────────────────────────────────────────────────────────
// BE-INCR-RECONCILE-PENDING (nó C7) — single-item rescan (Fork 3/checklist item 6).
// ───────────────────────────────────────────────────────────────────────────

export interface ReconcileRetryOutcome {
  outcome: 'resolved' | 'still_pending';
  /** What stopped it this time, when known: a sale that waited for the value may now be waiting for its month to reopen. */
  reason?: Pick<ReconcilePendingCaptureItem, 'reasonCode' | 'reasonDetail'>;
}

const doRedrive = (result: CancelRedriveResult): ReconcileRetryOutcome => ({ outcome: result.outcome === 'completed' ? 'resolved' : 'still_pending' });

/**
 * Re-drive ONE previously captured pending item (rescan command/route, Fork 3-b). Reuses the
 * SAME pure `reconcile*` core and production `book`/`sync`/`reverse`/`recordSaleCogs`
 * collaborators the bulk tick uses — NOT a parallel reimplementation of the classification
 * logic (Fork 2-c named that risk explicitly and it was rejected). Only the per-sourceType row
 * lookup below is new: fetching ONE row instead of listing every eligible row is unavoidable
 * data-access glue, not error classification, so it does not reintroduce the "two places decide
 * the same thing" risk Fork 2-c warned about (`classifyBlockedSyncError` runs exactly once,
 * inside the reused pass).
 */
export async function retryOneReconcilePendingItem(
  scope: AccountingScope,
  pending: { sourceType: string; sourceId: string },
): Promise<ReconcileRetryOutcome> {
  const factory = getFactory();
  const sync = factory.getAccountingSyncService();
  const posting = factory.getPostingService();
  const journalRepo = new JournalEntryRepository();
  const pkgRepo = new PackageBalanceRepository();
  const pkgService = factory.getPackageBalanceService();

  const hasExistingEntry = (s: AccountingScope, sourceType: string, sourceId: string) =>
    journalRepo.findBySource(s, sourceType, sourceId).then((entry) => entry != null);
  const doSync = (s: AccountingScope, event: AccountingEvent) => sync.sync(s, event);
  const findEntry = (s: AccountingScope, sourceType: string, sourceId: string) =>
    journalRepo
      .findBySource(s, sourceType, sourceId)
      .then((entry) => (entry ? { id: entry.id, status: entry.status } : null));
  const reverse = async (s: AccountingScope, unitId: string, entryId: string) => {
    await posting.reverseEntry(s, {
      unitId,
      lancamentoId: entryId,
      reversalPostingDate: scopeToday(s),
      reason: 'Cancelamento da venda — estorno refeito pela reconciliação contábil',
      automaticWriter: true,
    });
  };

  // A retry NEVER writes a new pending row on failure and NEVER resolves one on success itself —
  // the CALLER (ReconcilePendingService.rescan) owns that write, inside its own audited tx
  // (Fork 4). Passing no reporter here is deliberate, not an omission; `sale.cogs` only listens to the reason, to hand it back.
  const resolvedIfAny = (summary: ReconcileSummary): ReconcileRetryOutcome =>
    summary.synced > 0 || summary.idempotentHits > 0
      ? { outcome: 'resolved' }
      : { outcome: 'still_pending' };

  /** Loads the ONE DynamicTable row for `pending.sourceId`, scoped to `scope.ownerUserId`. */
  const loadRow = async (
    internalName: string,
  ): Promise<{ id: string; data: Record<string, unknown> } | null> => {
    const row = await prisma.dynamicTableData.findFirst({
      where: {
        id: pending.sourceId,
        deletedAt: null,
        dynamicTable: { internalName, userId: scope.ownerUserId },
      },
      select: { id: true, data: true },
    });
    return row ? { id: row.id, data: row.data as Record<string, unknown> } : null;
  };

  switch (pending.sourceType) {
    case 'crm.opportunity.won': {
      const row = await loadRow('crmOpportunities');
      if (!row) return { outcome: 'still_pending' };
      const data = row.data;
      const summary = await reconcileCrmReceivables({
        listWonOpportunities: async () => [
          {
            ownerUserId: scope.ownerUserId,
            opportunityId: row.id,
            unitId: typeof data.unitId === 'string' ? data.unitId : '',
            amount: typeof data.amount === 'number' ? data.amount : NaN,
            occurredAt: typeof data.closedAt === 'string' ? data.closedAt : new Date().toISOString(),
            label: typeof data.name === 'string' ? data.name : `Oportunidade ${row.id}`,
            accountRef: typeof data.accountId === 'string' ? data.accountId : undefined,
          },
        ],
        book: (s, fact) => factory.getCrmReceivableBridge().bookWonOpportunity(s, fact),
      });
      return resolvedIfAny(summary);
    }
    case 'sale.finalized': {
      const row = await loadRow('sales');
      if (!row) return { outcome: 'still_pending' };
      const info = await loadSalePackageInfo(scope.ownerUserId, row.id);
      const data = row.data;
      const summary = await reconcileSaleSales({
        listFinalizedSales: async () => [
          {
            ownerUserId: scope.ownerUserId,
            saleId: row.id,
            unitId: typeof data.unitId === 'string' ? data.unitId : '',
            amount: typeof data.totalAmount === 'number' ? data.totalAmount : NaN,
            currency: typeof data.currency === 'string' ? data.currency : scope.baseCurrencyCode,
            occurredAt: typeof data.date === 'string' ? data.date : new Date().toISOString(),
            isAllPackage: info.kind === 'Package',
            revenueByNature: info.revenueByNature,
          },
        ],
        hasExistingEntry,
        sync: doSync,
      });
      return resolvedIfAny(summary);
    }
    case 'sale.cancelled': {
      const row = await loadRow('sales');
      if (!row) return { outcome: 'still_pending' };
      const data = row.data;
      const summary = await reconcileSaleCancellations({
        listCancelledSales: async () => [
          {
            ownerUserId: scope.ownerUserId,
            saleId: row.id,
            unitId: typeof data.unitId === 'string' ? data.unitId : '',
          },
        ],
        findEntry,
        reverse,
        reversePackageCredit: (s, saleId) => pkgService.reverseCreditFromSale(s, saleId),
      });
      return resolvedIfAny(summary);
    }
    case 'sale.returned': {
      const row = await loadRow('sales');
      if (!row) return { outcome: 'still_pending' };
      const data = row.data;
      // INV F-42.1: a venda só de pacote não tem receita — o gate de ordem não se aplica a ela.
      const isAllPackage = (await loadSalePackageInfo(scope.ownerUserId, row.id)).kind === 'Package';
      const summary = await reconcileSaleReturns({
        listReturnedSales: async () => [
          {
            ownerUserId: scope.ownerUserId,
            isAllPackage,
            saleId: row.id,
            unitId: typeof data.unitId === 'string' ? data.unitId : '',
            amount: typeof data.totalAmount === 'number' ? data.totalAmount : NaN,
            currency: typeof data.currency === 'string' ? data.currency : scope.baseCurrencyCode,
            occurredAt:
              typeof data.returnedAt === 'string'
                ? data.returnedAt
                : typeof data.date === 'string'
                  ? data.date
                  : new Date().toISOString(),
          },
        ],
        hasExistingEntry,
        sync: doSync,
      });
      return resolvedIfAny(summary);
    }
    case ISS_RETIDO_SOURCE_TYPE:
      return resolvedIfAny(
        await reconcileIssRetido({
          listNotas: async () => [{ id: pending.sourceId, userId: scope.ownerUserId, unitId: scope.unitId }],
          sync: (s, id) => factory.getIssRetidoContabilService().sync(s, id),
        }),
      );
    case 'sale.settled': {
      const row = await loadRow('sales');
      if (!row) return { outcome: 'still_pending' };
      const info = await loadSalePackageInfo(scope.ownerUserId, row.id);
      const data = row.data;
      const summary = await reconcileSaleSettlements({
        listSettledSales: async () => [
          {
            ownerUserId: scope.ownerUserId,
            saleId: row.id,
            unitId: typeof data.unitId === 'string' ? data.unitId : '',
            amount: typeof data.totalAmount === 'number' ? data.totalAmount : NaN,
            currency: typeof data.currency === 'string' ? data.currency : scope.baseCurrencyCode,
            occurredAt:
              typeof data.paidAt === 'string'
                ? data.paidAt
                : typeof data.date === 'string'
                  ? data.date
                  : new Date().toISOString(),
            paymentMethod: typeof data.paymentMethod === 'string' ? data.paymentMethod : '',
            ...(typeof data.paidAt === 'string' ? { paidAt: data.paidAt } : {}),
            isAllPackage: info.kind === 'Package',
          },
        ],
        hasExistingEntry,
        sync: doSync,
      });
      return resolvedIfAny(summary);
    }
    case 'sale.cogs': {
      let reason: ReconcileRetryOutcome['reason'];
      const row = await loadRow('sales');
      if (!row) return { outcome: 'still_pending' };
      const info = await loadSalePackageInfo(scope.ownerUserId, row.id);
      const data = row.data;
      const summary = await reconcileSaleCogs({
        listCogsSales: async () => [
          {
            ownerUserId: scope.ownerUserId,
            saleId: row.id,
            unitId: typeof data.unitId === 'string' ? data.unitId : '',
            currency: typeof data.currency === 'string' ? data.currency : scope.baseCurrencyCode,
            occurredAt: typeof data.date === 'string' ? data.date : new Date().toISOString(),
            productLines: info.productLines,
          },
        ],
        hasExistingEntry,
        recordSaleCogs: (s, params) => factory.getInventoryService().recordSaleCogs(s, params),
        sync: doSync,
        reportPending: async ({ reasonCode, reasonDetail }) => {
          reason = { reasonCode, reasonDetail };
        },
      });
      return { ...resolvedIfAny(summary), reason };
    }
    case 'sale.package.sold': {
      const row = await loadRow('sales');
      if (!row) return { outcome: 'still_pending' };
      const info = await loadSalePackageInfo(scope.ownerUserId, row.id);
      const data = row.data;
      const hasCreditMovement = (s: AccountingScope, saleId: string) =>
        pkgRepo.findMovement(s, saleId, 'credit').then((m) => m != null);
      const creditBalance = (s: AccountingScope, cmd: PackageCreditCommand) => pkgService.creditFromSale(s, cmd);
      const summary = await reconcileSalePackageOrigin({
        listPackageSales: async () => [
          {
            ownerUserId: scope.ownerUserId,
            saleId: row.id,
            unitId: typeof data.unitId === 'string' ? data.unitId : '',
            amount: typeof data.totalAmount === 'number' ? data.totalAmount : NaN,
            currency: typeof data.currency === 'string' ? data.currency : scope.baseCurrencyCode,
            occurredAt: typeof data.date === 'string' ? data.date : new Date().toISOString(),
            customerId: typeof data.customerId === 'string' ? data.customerId : '',
            packageId: info.packageIds.length === 1 ? info.packageIds[0] : '',
          },
        ],
        hasExistingEntry,
        sync: doSync,
        hasCreditMovement,
        creditBalance,
        loadValidityDays: loadPackageValidityDays,
      });
      return resolvedIfAny(summary);
    }
    case 'sale.package.consumption': {
      const row = await loadRow('sales');
      if (!row) return { outcome: 'still_pending' };
      const data = row.data;
      const hasDebitMovement = (s: AccountingScope, saleId: string) =>
        pkgRepo.findMovement(s, saleId, 'debit').then((m) => m != null);
      const debitBalance = (
        s: AccountingScope,
        cmd: { customerId: string; packageId: string; saleId: string; amountCents: number },
      ) => pkgService.debitForConsumption(s, cmd);
      const summary = await reconcileSalePackageConsumption({
        listPackageConsumptions: async () => [
          {
            ownerUserId: scope.ownerUserId,
            saleId: row.id,
            unitId: typeof data.unitId === 'string' ? data.unitId : '',
            amount: typeof data.totalAmount === 'number' ? data.totalAmount : NaN,
            customerId: typeof data.customerId === 'string' ? data.customerId : '',
            paidWithPackageId: typeof data.paidWithPackageId === 'string' ? data.paidWithPackageId : '',
          },
        ],
        hasDebitMovement,
        debitBalance,
      });
      return resolvedIfAny(summary);
    }
    case 'sale.package.expired': {
      // BE-INCR-PACOTE-VALIDADE (item 15): sourceId = movement key. Movement already there → finish its effects
      // (posting + NFS-e); otherwise the balance is still pending its guards → re-run the expiry pass on it.
      const parsed = parseExpiryMovementKey(pending.sourceId);
      if (!parsed) return { outcome: 'still_pending' };
      const deps = buildPackageExpiryDeps();
      const movement = await pkgRepo.findMovement(scope, pending.sourceId, 'expiry');
      if (movement) {
        const summary = await reconcileSalePackageExpiryPosting({
          ...deps,
          listExpiryMovements: async () => [
            { ownerUserId: scope.ownerUserId, unitId: scope.unitId, movementKey: movement.saleId, amountCents: centsFromDb(movement.deltaCents) },
          ],
        });
        return resolvedIfAny(summary);
      }
      const balance = await pkgRepo.findBalanceById(scope, parsed.balanceId);
      // Esse vencimento deixou de existir (a recompra com saldo > 0 moveu o prazo, F-PV-2 a, ou o saldo sumiu):
      // a pendência não tem mais objeto. Se o NOVO prazo bloquear, o passe captura sob a nova chave.
      if (!balance || expiresOnFromDb(balance.expiresAt) !== parsed.expiresOn) return { outcome: 'resolved' };
      const summary = await reconcilePackageExpiry({
        ...deps,
        listCandidates: async () => [
          {
            ownerUserId: scope.ownerUserId,
            unitId: scope.unitId,
            balanceId: balance.id,
            customerId: balance.customerId,
            packageId: balance.packageId,
            expiresOn: parsed.expiresOn,
          },
        ],
      });
      return resolvedIfAny(summary);
    }
    // BE-INCR-CANCELAMENTO-CANCELLING PR-0 (0.10, F-AR-1 a): pendências do cancelamento/estorno do subrazão. O `rescan` (manual) e, no PR-2, o job de
    // re-drive passam por aqui; quem classifica e grava a falha é o serviço de cada um.
    case 'payable.cancel':
      return doRedrive(await factory.getPayableService().redriveCancelling(scope, pending.sourceId));
    case 'payment.cancel':
      return doRedrive(await factory.getPayableService().redrivePaymentCancellation(scope, pending.sourceId));
    case 'receipt.cancel':
      return doRedrive(await factory.getReceivableService().redriveReceiptCancellation(scope, pending.sourceId));
    // PR-1 (item 1.8, c4d3): JCP e distribuição de lucros presos em CANCELLING.
    case JCP_CANCEL_PENDING_SOURCE_TYPE:
      return doRedrive(await factory.getInterestOnEquityService().redriveCancelling(scope, pending.sourceId));
    case PROFIT_DISTRIBUTION_CANCEL_PENDING_SOURCE_TYPE:
      return doRedrive(await factory.getProfitDistributionService().redriveCancelling(scope, pending.sourceId));
    // PR-2: título em trânsito (o id é de um título do AP ou do AR; o serviço que não o tem responde `completed`) e lançamento por fazer.
    case SUBLEDGER_SETTLEMENT_PENDING_SOURCE_TYPE: {
      const ap = await factory.getPayableService().redriveSettlement(scope, pending.sourceId);
      return doRedrive(ap.outcome === 'completed' ? await factory.getReceivableService().redriveSettlement(scope, pending.sourceId) : ap);
    }
<<<<<<< ddb39f9a9d37a9c7a501d1847f499652232a6fa4
    case INVENTORY_ADJUSTMENT_SOURCE_TYPE: {
      const { status, blockedReason } = await factory.getStockAdjustmentService().resume(scope, pending.sourceId);
      if (!isStockAdjustmentOpen(status)) return { outcome: 'resolved' };
      return { outcome: 'still_pending', reason: blockedReason ? blockedPending(blockedReason) : undefined };
    }
    // EV-16: sem data, repete com a da regra; a data nova só entra pelo "tentar de novo" do ajuste.
    case INVENTORY_OPENING_OVERLAP_SOURCE_TYPE: {
      const blockedReason = await factory.getOpeningOverlapService().settleOne(scope, pending.sourceId);
      return blockedReason ? { outcome: 'still_pending', reason: blockedPending(blockedReason) } : { outcome: 'resolved' };
    }
=======
    case JCP_LANCAMENTO_PENDING_SOURCE_TYPE:
      return doRedrive(await factory.getInterestOnEquityService().redriveLancamento(scope, pending.sourceId));
    case PROFIT_DISTRIBUTION_LANCAMENTO_PENDING_SOURCE_TYPE:
      return doRedrive(await factory.getProfitDistributionService().redriveLancamento(scope, pending.sourceId));
>>>>>>> dev/recorte-retomada
    default:
      // Defensive — every capture site in the 8 passes above uses exactly one of the sourceTypes
      // handled above. An unrecognized sourceType (e.g. a row hand-inserted by a future caller)
      // cannot be retried without a mapper, so it stays pending rather than throwing.
      return { outcome: 'still_pending' };
  }
}
