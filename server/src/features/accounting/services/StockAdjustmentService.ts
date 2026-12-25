/**
 * StockAdjustmentService — stock adjustment document (BE-INCR-ESTOQUE-COM-VALOR; ADR-INCR-INVENTORY-AJUSTE). PRISMA FIRST-CLASS.
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: postEntry(sourceType='inventory.adjustment', sourceId=<id>) of `postCents`; the period gate is inside its
 *              tx, and a closed period leaves the intent in `APPLYING` with the reason
 *              teste: StockAdjustmentService.passos.integration.test.ts › "período fecha entre a transação e o lançamento: APPLYING com ACCOUNTING_PERIOD_NOT_OPEN; reaberto, termina"
 *   commit 2 — fecho: CAS APPLYING → APPLIED + entryId, only by the lease holder, with the audit event
 *              teste: StockAdjustmentService.passos.integration.test.ts › "queda entre o razão e o fecho: a retomada acha o lançamento que já existe e grava o entryId dele"
 *   reconcile — resume(): reruns the steps left, each idempotent by its own key; `create` with the same key goes through it, and so
 *              does the reconcile pass over every intent older than 5 minutes that nobody holds (`reconcileStockAdjustments`). A new
 *              date is taken together with the lease, and only while the entry does not exist
 *              teste: StockAdjustmentService.passos.integration.test.ts › "queda entre o físico e o razão: repetir o pedido com a mesma chave retoma, sem segunda linha física"
 *              teste: StockAdjustmentService.retomada.integration.test.ts › "lançamento que já existe: data nova é 409 e não muda nada; sem data, ou com a mesma, termina"
 *              teste: StockAdjustmentService.retomada.integration.test.ts › "termina o que parou há mais de 5 minutos, indo ou voltando; não toca no recente nem no que alguém está fazendo"
 *   fora da tx — the intent, its lines and the subledger movements commit BEFORE, in one transaction of their own; then the
 *              physical rows, one commit per batch, read by `detailKey` before the write; the on-demand accounts are ensured
 *              before `postEntry`, create-if-missing
 *              teste: StockAdjustmentService.passos.integration.test.ts › "critério 12: queda depois da transação e antes do físico deixa a intenção; a retomada termina com uma linha e um lançamento"
 *   vendas — between the two commits, applying only: the cost of each sale that waited for the value, by `rescan`, in the sale's own
 *              transactions. Idempotent by the sale: it has its entry and its pending item is resolved, whatever happens to the close
 *              teste: StockAdjustmentService.retomada.integration.test.ts › "queda antes das vendas ou antes do fecho: tentar de novo custeia cada venda uma vez só"
 *              teste: StockAdjustmentService.retomada.integration.test.ts › "quem perde a posse entre duas vendas para ali: nem a outra venda, nem o fecho"
 *   estorno — reverse()/abort(): one transaction of their own takes the state to `REVERSING` with the subledger `REVERSAL` of every
 *              line (refused = nothing changes); then the physical counter-rows, `reverseEntry` of the entry found by the source and
 *              the close `REVERSING` → `REVERSED`. Same lease, same resume(); nothing is redone, whatever the interval it stopped in
 *              teste: StockAdjustmentService.estorno.integration.test.ts › "queda em cada intervalo do estorno: a retomada termina sem repetir nada"
 *              teste: StockAdjustmentService.estorno.integration.test.ts › "período fecha depois da intenção: REVERSING com ACCOUNTING_PERIOD_NOT_OPEN; reaberto, o mesmo pedido termina"
 *              The live entries of the opening-balance guard (EV-16) are reversed first, one by one, and the entry itself last
 *              teste: OpeningOverlapService.integration.test.ts › "o mês fecha no meio do estorno da carga: a guarda já foi desfeita, e com data nova o resto termina sem repetir"
 */
import { createHash, randomUUID } from 'crypto';
import { Prisma, type StockAdjustment } from 'generated/prisma';
import { AdjustmentReversalRefusedError, AppError, ConflictError, ForbiddenError, NotFoundError, StockShortageError, ValidationError, type StockShortage } from '../../../lib/errors';
import logger from '../../../lib/logger';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { centsFromDb } from '../../platform/public/money';
import { StockAdjustmentMapper } from '../domain/mappers/StockAdjustmentMapper';
import { guardEntriesToUndo, OPENING_GUARD_SOURCE_TYPES } from '../domain/openingOverlapPlan';
import {
  ADJUSTMENT_INTENT_STATUSES,
  ADJUSTMENT_LEASE_MS,
  ADJUSTMENT_LEASE_SLACK_MS,
  ADJUSTMENT_STALLED_MS,
  OPENING_REFUSAL_ALREADY_VALUED,
  OPENING_REFUSAL_REASONS,
  REVERSAL_REFUSALS,
  type AdjustmentBlockedReason,
  type OpeningProductRefusal,
  type OpeningRefusalReason,
  type ReversalRefusal,
  type StalledStockAdjustment,
  type StockAdjustmentKind,
  type StockAdjustmentStatus,
} from '../models/StockAdjustment.model';
import { INVENTORY_ADJUSTMENT_SOURCE_TYPE, INVENTORY_COGS_SOURCE_TYPE, INVENTORY_OPENING_OVERLAP_SOURCE_TYPE } from '../models/Inventory.model';
import { OPENING_BALANCE_IMPORT_SOURCE_TYPE } from '../models/DataExchange.model';
import { ESTOQUES_CODE } from '../fixtures/ChartOfAccountsFixture';
import type {
  AbortStockAdjustmentInput,
  CreateStockAdjustmentInput,
  ListStockAdjustmentsQueryInput,
  RetryStockAdjustmentInput,
  ReverseStockAdjustmentInput,
  StockAdjustmentHeader,
  StockAdjustmentListView,
  StockAdjustmentResponse,
  UnvaluedItem,
} from '../dtos/StockAdjustmentDto';
import type { IInventoryRepository } from '../repositories/IInventoryRepository';
import type { IJournalEntryRepository } from '../repositories/IJournalEntryRepository';
import type { IPostingRepository } from '../repositories/IPostingRepository';
import type { IReconcilePendingRepository } from '../repositories/IReconcilePendingRepository';
import type { AdjustmentLease, IStockAdjustmentRepository, StockAdjustmentWithLines } from '../repositories/IStockAdjustmentRepository';
import type { AuditService } from '../../platform/public/audit';
import type { IInventoryAdjustmentService } from './IInventoryService';
import type { OpeningOverlapService } from './OpeningOverlapService';
import type { IPhysicalStockAdjustmentSync } from './PhysicalStockSync';
import type { PostingService } from './PostingService';
import type { ReconcilePendingService } from './ReconcilePendingService';
import type { OriginProduct, SoldProductLine, StockOriginReader } from './StockOriginReader';

/** What the pre-checks read from the origin before the transaction. */
interface OriginFacts {
  products: Map<string, OriginProduct>;
  physical: Map<string, number>;
  /** Product lines of the finalized sales with an open `sale.cogs` pending item, costed or not. */
  pendingSaleLines: SoldProductLine[];
}

/** What `reverse` and `abort` ask for; they differ only in the state they start from. */
interface UndoRequest {
  from: 'APPLIED' | 'APPLYING';
  reversalDate: string;
  reason: string | null;
}

/** The possession was lost or never won: the steps stop here and the row is not ours to touch. */
class AdjustmentBusyError extends ConflictError {
  constructor() {
    super('Este ajuste de estoque já está em andamento. Tente de novo em alguns instantes.', 'ADJUSTMENT_BUSY');
    Object.setPrototypeOf(this, AdjustmentBusyError.prototype);
  }
}

/**
 * `create` runs read-only pre-checks and then ONE transaction with the intent (`APPLYING`), its lines and the subledger
 * movement of every line: any refusal undoes all of it. The `(owner, unit, clientKey)` unique index is what stops two
 * simultaneous calls; the read before it only saves the work of a plain repetition. The steps that follow (physical → ledger →
 * close) run under an exclusive lease and are all resumable by `resume`. `reverse` and `abort` are the same shape backwards.
 */
export class StockAdjustmentService {
  private readonly mapper = new StockAdjustmentMapper();

  constructor(
    private readonly adjustmentRepo: IStockAdjustmentRepository,
    private readonly inventoryRepo: Pick<IInventoryRepository, 'findAllActive' | 'findProductRefsWithLiveInbound' | 'findSaleProductsWithCogs'>,
    private readonly pendingRepo: Pick<IReconcilePendingRepository, 'findUnresolved' | 'resolvePending'>,
    private readonly pendingService: Pick<ReconcilePendingService, 'rescan'>,
    private readonly postingRepo: Pick<IPostingRepository, 'sumLiveBalanceBySource'>,
    private readonly journalEntryRepo: Pick<IJournalEntryRepository, 'findAccountEffectBySource' | 'findBySource'>,
    private readonly inventoryService: IInventoryAdjustmentService,
    private readonly origin: StockOriginReader,
    private readonly physicalSync: IPhysicalStockAdjustmentSync,
    private readonly postingService: Pick<PostingService, 'assertOnDemandAccountsFree' | 'assertPeriodOpenFor' | 'ensureOnDemandAccounts' | 'postEntry' | 'reverseEntry'>,
    private readonly openingOverlap: Pick<OpeningOverlapService, 'settleOne'>,
    private readonly auditService: Pick<AuditService, 'append'>,
    private readonly policy: IAccountingPolicy,
  ) {}

  /** One page of the unit's adjustments, the newest first. */
  async list(scope: AccountingScope, { page, limit }: Pick<ListStockAdjustmentsQueryInput, 'page' | 'limit'>): Promise<StockAdjustmentListView> {
    this.assertCanRead(scope);
    const { items, total } = await this.adjustmentRepo.findManyByUnit(scope, { skip: (page - 1) * limit, limit });
    return { items: items.map(({ _count, ...a }) => ({ ...this.toHeader(a), lineCount: _count.lines })), total };
  }

  async getById(scope: AccountingScope, id: string): Promise<StockAdjustmentResponse> {
    this.assertCanRead(scope);
    return this.toResponse(await this.get(scope, id));
  }

  /** The adjustments created with these keys, by key: who created one finds out whether it exists, whatever its own record says. */
  async findByClientKeys(scope: AccountingScope, clientKeys: string[]): Promise<Map<string, StockAdjustmentHeader>> {
    this.assertCanRead(scope);
    return new Map((await this.adjustmentRepo.findManyByClientKeys(scope, clientKeys)).map((a) => [a.clientKey, this.toHeader(a)]));
  }

  /** Who may load stock, and the open month: what refuses an opening load before any product is known. */
  async assertOpeningAllowed(scope: AccountingScope, occurredOn: string): Promise<void> {
    this.assertCanManage(scope);
    await this.postingService.assertPeriodOpenFor(scope, occurredOn);
  }

  /**
   * The rule of `create` that stops each product of an opening load, the first one of each, writing nothing. A preview: `create`
   * reads everything again.
   */
  async findOpeningRefusals(scope: AccountingScope, productRefs: string[]): Promise<OpeningProductRefusal[]> {
    this.assertCanManage(scope);
    const facts = await this.readOrigin(scope, productRefs);
    const unvalued = new Set((await this.computeUnvalued(scope, facts)).map((i) => i.productRef));
    const physical = this.withPhysicalStock(productRefs, facts);
    const ledger = await this.openingStopsInLedger(scope, productRefs, facts);
    const rules: Array<[OpeningProductRefusal['code'], string[], string]> = [
      ['PRODUCT_UNIT_MISSING', this.withoutUnitRow(productRefs, facts), 'não tem linha de estoque nesta unidade'],
      ['NOT_A_SALE_PRODUCT', this.notForSale(productRefs, facts), 'é de uso interno: só produto de venda entra no estoque com valor'],
      ['HAS_PHYSICAL_STOCK', physical.filter((ref) => unvalued.has(ref)), OPENING_REFUSAL_REASONS.HAS_PHYSICAL_STOCK],
      ['HAS_PHYSICAL_STOCK', physical, OPENING_REFUSAL_ALREADY_VALUED],
      ['HAS_STOCK_MOVEMENT', ledger.HAS_STOCK_MOVEMENT, OPENING_REFUSAL_REASONS.HAS_STOCK_MOVEMENT],
      ['HAS_SALES_WITHOUT_COST', ledger.HAS_SALES_WITHOUT_COST, OPENING_REFUSAL_REASONS.HAS_SALES_WITHOUT_COST],
    ];
    const first = new Map<string, OpeningProductRefusal>();
    for (const [code, refs, text] of rules) {
      for (const productRef of refs) if (!first.has(productRef)) first.set(productRef, { productRef, code, text });
    }
    return [...first.values()];
  }

  /**
   * Applies a stock adjustment. Repeating the call with the same key and body returns the same adjustment, resuming its steps if
   * they stopped; `created` tells the two apart. A rule that stops a step (period closed meanwhile) is not an error: the answer is
   * the intent with its reason.
   */
  async create(scope: AccountingScope, input: CreateStockAdjustmentInput): Promise<{ adjustment: StockAdjustmentResponse; created: boolean }> {
    this.assertCanManage(scope);
    const bodyHash = this.hashBody(input);
    const known = await this.adjustmentRepo.findByClientKey(scope, input.clientKey);
    if (known) return { adjustment: await this.replay(scope, known, bodyHash), created: false };

    const leaseOwner = randomUUID();
    let adjustment: StockAdjustmentWithLines;
    try {
      await this.postingService.assertPeriodOpenFor(scope, input.occurredOn);
      await this.assertOrigin(scope, input);
      const valueCents = this.valueOf(input);
      await this.assertCounterpartAccount(scope, valueCents - (await this.coverage(scope, valueCents)));
      adjustment = await this.writeIntent(scope, input, { bodyHash, leaseOwner });
    } catch (error) {
      // Lost the race for the key, at the index or in a rule that already sees the winner's units: the winner's row is the answer.
      const winner = error instanceof AppError || this.isUniqueViolation(error) ? await this.adjustmentRepo.findByClientKey(scope, input.clientKey) : null;
      if (winner) return { adjustment: await this.replay(scope, winner, bodyHash), created: false };
      throw error;
    }
    return { adjustment: await this.runSteps(scope, adjustment, leaseOwner), created: true };
  }

  /**
   * Undoes a finished adjustment at the original value of its lines (EV-10). Refused by the stock: 409 and it stays `APPLIED`.
   * Repeating the call resumes the reversal under way or returns the finished one.
   */
  async reverse(scope: AccountingScope, id: string, input: ReverseStockAdjustmentInput): Promise<StockAdjustmentResponse> {
    return this.undo(scope, id, { from: 'APPLIED', reversalDate: input.reversalDate, reason: input.reason?.trim() || null });
  }

  /** Gives up on an adjustment that stopped halfway, undoing only what it had already done (EV-11). Refused: it stays `APPLYING`. */
  async abort(scope: AccountingScope, id: string, input: AbortStockAdjustmentInput): Promise<StockAdjustmentResponse> {
    return this.undo(scope, id, { from: 'APPLYING', reversalDate: input.reversalDate, reason: null });
  }

  /**
   * Runs the steps an intent (`APPLYING` or `REVERSING`) still has: the "try again" of EV-12, also what the reconcile calls. Held by
   * somebody else: 409 `ADJUSTMENT_BUSY`. `date` moves the entry still to be posted to an open month, together with the possession:
   * refused, neither happens. Applied: tries again the entry the opening-balance guard could not post (EV-16), on `date` if there is
   * one; with nothing stopped, and once reversed, returns it as it is.
   */
  async resume(scope: AccountingScope, id: string, { date }: Pick<RetryStockAdjustmentInput, 'date'> = {}): Promise<StockAdjustmentResponse> {
    this.assertCanManage(scope);
    const before = await this.get(scope, id);
    if (before.status === 'APPLIED') {
      await this.openingOverlap.settleOne(scope, id, date);
      return this.toResponse(await this.get(scope, id));
    }
    if (date && this.isIntent(before)) await this.postingService.assertPeriodOpenFor(scope, date);
    const lease = this.newLease();
    const won = await this.adjustmentRepo.runTransaction(async (tx) => {
      const claimed = await this.adjustmentRepo.claimLease(scope, id, lease, tx);
      if (claimed && date) await this.changeDate(scope, tx, id, date);
      return claimed;
    });
    const adjustment = await this.get(scope, id);
    if (won) return this.runSteps(scope, adjustment, lease.owner);
    if (this.isIntent(adjustment)) throw new AdjustmentBusyError();
    return this.toResponse(adjustment);
  }

  /** Every tenant's intents that stopped (EV-13). Only the reconcile calls it: no person asks, so there is no policy to check. */
  async listStalled(now = new Date()): Promise<StalledStockAdjustment[]> {
    const rows = await this.adjustmentRepo.findStalled(now, new Date(now.getTime() - ADJUSTMENT_STALLED_MS));
    return rows.map(({ id, userId, unitId }) => ({ ownerUserId: userId, unitId, adjustmentId: id }));
  }

  /** Once the entry exists its day is settled: the document and the ledger say the same one. The stock keeps the day it moved. */
  private async changeDate(scope: AccountingScope, tx: Prisma.TransactionClient, id: string, date: string): Promise<void> {
    const adjustment = await this.get(scope, id, tx);
    const reversing = adjustment.status === 'REVERSING';
    const current = reversing ? adjustment.reversalDate : adjustment.occurredOn;
    if (current === date) return;
    const entry = await this.journalEntryRepo.findBySource(scope, INVENTORY_ADJUSTMENT_SOURCE_TYPE, id, tx);
    const settled = reversing && entry ? await this.journalEntryRepo.findBySource(scope, 'reversal', entry.id, tx) : entry;
    if (settled) {
      throw new ConflictError(`O lançamento já foi feito com a data ${current}, que não muda mais. Tente de novo sem informar outra data.`, 'INVALID_STATE');
    }
    await this.adjustmentRepo.changeDate(scope, id, reversing ? { reversalDate: date } : { occurredOn: date }, tx);
  }

  // ---------------------------------------------------------------------------
  // Steps after the transaction: physical → ledger → sales waiting for the value → close
  // ---------------------------------------------------------------------------

  private async runSteps(scope: AccountingScope, adjustment: StockAdjustmentWithLines, owner: string): Promise<StockAdjustmentResponse> {
    const reversing = adjustment.status === 'REVERSING';
    // The step being run, to name the reason when a rule stops it.
    let blocked: AdjustmentBlockedReason = 'PHYSICAL_BLOCKED';
    try {
      await (reversing ? this.physicalReversalStep(scope, adjustment, owner) : this.physicalStep(scope, adjustment, owner));
      blocked = 'LEDGER_BLOCKED';
      const entryId = await (reversing ? this.ledgerReversalStep(scope, adjustment, owner) : this.ledgerStep(scope, adjustment, owner));
      if (!reversing) await this.salesStep(scope, adjustment, owner);
      await this.close(scope, adjustment, owner, entryId);
    } catch (error) {
      if (error instanceof AdjustmentBusyError) throw error;
      const isRule = error instanceof AppError && error.statusCode < 500;
      if (isRule && error.errorCode === 'ACCOUNTING_PERIOD_NOT_OPEN') blocked = 'ACCOUNTING_PERIOD_NOT_OPEN';
      logger.warn('StockAdjustment: steps stopped, the intent stays resumable', {
        adjustmentId: adjustment.id,
        reason: isRule ? blocked : 'FAILED',
        error: error instanceof Error ? error.message : String(error),
      });
      // Best effort: without it the lease just expires, and the resume waits for that.
      await this.adjustmentRepo
        .releaseLease(scope, adjustment.id, owner, isRule ? blocked : undefined)
        .catch((e) => logger.error('StockAdjustment: could not release the lease', { adjustmentId: adjustment.id, error: String(e) }));
      if (!isRule) throw error;
    }
    return this.toResponse(await this.get(scope, adjustment.id));
  }

  /**
   * Books the cost of the sales that were waiting for these products to have value (EV-14): the reconcile only sees what changed
   * lately, so an old one would wait forever. `Finalized` is read again right before each sale. A sale that fails keeps its pending
   * item and holds neither the others nor the close; the lease is renewed before each one, so whoever lost it stops here.
   */
  private async salesStep(scope: AccountingScope, adjustment: StockAdjustmentWithLines, owner: string): Promise<void> {
    const adjusted = new Set(adjustment.lines.map((l) => l.productRef));
    const waits = (lines: SoldProductLine[]) => lines.filter((l) => adjusted.has(l.productRef)).map((l) => l.saleId);
    const pending = await this.findPendingCogs(scope);
    const waiting = new Set(waits(await this.origin.finalizedProductLines(scope, pending.map((p) => p.sourceId))));
    for (const { id: pendingId, sourceId: saleId } of pending.filter((p) => waiting.has(p.sourceId))) {
      await this.renewLease(scope, adjustment.id, owner);
      try {
        const stillWaits = waits(await this.origin.finalizedProductLines(scope, [saleId])).length > 0;
        if (stillWaits) await this.pendingService.rescan(scope, { unitId: scope.unitId, ids: [pendingId] });
      } catch (error) {
        logger.warn('StockAdjustment: a sale waiting for the value was not booked, its pending item stays', {
          adjustmentId: adjustment.id,
          saleId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  /** The last commit: the final state and, for an applied adjustment, its audit event (the reversal was audited when it was asked for). */
  private async close(scope: AccountingScope, adjustment: StockAdjustmentWithLines, owner: string, entryId: string | null): Promise<void> {
    const { id } = adjustment;
    await this.adjustmentRepo.runTransaction(async (tx) => {
      const closed = adjustment.status === 'REVERSING'
        ? await this.adjustmentRepo.markReversed(scope, id, owner, entryId, tx)
        : await this.adjustmentRepo.markApplied(scope, id, owner, entryId, tx);
      if (!closed) throw new AdjustmentBusyError();
      await this.pendingRepo.resolvePending(scope, INVENTORY_ADJUSTMENT_SOURCE_TYPE, id, tx);
      if (adjustment.status === 'REVERSING') {
        await this.pendingRepo.resolvePending(scope, INVENTORY_OPENING_OVERLAP_SOURCE_TYPE, id, tx);
        return;
      }
      await this.audit(scope, tx, 'inventory.adjustment_applied', adjustment, {
        occurredOn: adjustment.occurredOn,
        coveredCents: String(adjustment.coveredCents),
        postCents: String(adjustment.postCents),
        entryId,
      });
    });
  }

  /**
   * `VALUATION` never moves the physical stock: the units are already there. The lease is renewed in the transaction of each batch, as
   * its first write, so a holder that stalled past its lease cannot write after somebody else took over.
   */
  private async physicalStep(scope: AccountingScope, adjustment: StockAdjustmentWithLines, owner: string): Promise<void> {
    if (adjustment.kind !== 'OPENING') return;
    await this.physicalSync.recordAdjustmentInbounds(
      scope,
      {
        adjustmentId: adjustment.id,
        occurredAt: this.dayStart(adjustment.occurredOn),
        lines: adjustment.lines.map((l) => ({ productRef: l.productRef, qty: l.qtyDelta, valueCents: centsFromDb(l.valueCents) })),
      },
      (tx) => this.renewLease(scope, adjustment.id, owner, tx),
    );
  }

  /**
   * Nothing to post when the imported opening balance covers the whole value. `postEntry` is idempotent by the source, but checks
   * the period first: the entry already made is read here, so a month closed after it does not hold the adjustment. The lease is
   * renewed inside the entry's transaction: a holder that stalled cannot post after somebody else took over (or gave up on the load).
   */
  private async ledgerStep(scope: AccountingScope, adjustment: StockAdjustmentWithLines, owner: string): Promise<string | null> {
    const postCents = centsFromDb(adjustment.postCents);
    if (postCents === 0) return null;
    const { id, unitId, occurredOn } = adjustment;
    const posted = await this.journalEntryRepo.findBySource(scope, INVENTORY_ADJUSTMENT_SOURCE_TYPE, id);
    if (posted) return posted.id;
    // The unit only gets the account when the entry is going in: a closed period stops here, before creating it.
    await this.postingService.assertPeriodOpenFor(scope, occurredOn);
    await this.postingService.ensureOnDemandAccounts(scope);
    const guardInTx = (tx: Prisma.TransactionClient) => this.renewLease(scope, id, owner, tx);
    return (await this.postingService.postEntry(scope, this.mapper.map({ id, unitId, occurredOn, postCents }), { guardInTx })).id;
  }

  /** Takes back only what the adjustment wrote: nothing for a `VALUATION`, and only the rows that exist for a load given up halfway. */
  private async physicalReversalStep(scope: AccountingScope, adjustment: StockAdjustmentWithLines, owner: string): Promise<void> {
    if (adjustment.kind !== 'OPENING') return;
    await this.physicalSync.recordAdjustmentReversals(
      scope,
      { adjustmentId: adjustment.id, occurredAt: this.dayStart(this.reversalDateOf(adjustment)), productRefs: adjustment.lines.map((l) => l.productRef) },
      (tx) => this.renewLease(scope, adjustment.id, owner, tx),
    );
  }

  /**
   * The entry is found by its source, not by `entryId`: a load that stopped between the ledger and the close has one and does not
   * know it. No entry (covered by the opening balance, or stopped before the ledger): nothing to reverse. `reverseEntry` is
   * idempotent. The typed reason goes to the entry (ITG 2000, item 32) and stays out of the audit trail. The entries of the
   * opening-balance guard go first: the day of the reversal can still change while the entry of the adjustment stands.
   */
  private async ledgerReversalStep(scope: AccountingScope, adjustment: StockAdjustmentWithLines, owner: string): Promise<string | null> {
    const { id, unitId, reversalReason } = adjustment;
    const auditReason = `Estorno do ajuste de estoque ${id}`;
    const reverse = async (lancamentoId: string): Promise<string> => {
      const { reversal } = await this.postingService.reverseEntry(
        scope,
        {
          automaticWriter: true,
          unitId,
          lancamentoId,
          reversalPostingDate: this.reversalDateOf(adjustment),
          reason: reversalReason ?? auditReason,
          auditReason,
        },
        { guardInTx: (tx) => this.renewLease(scope, id, owner, tx) },
      );
      return reversal.id;
    };
    const guards = await this.journalEntryRepo.findAccountEffectBySource(scope, OPENING_GUARD_SOURCE_TYPES, ESTOQUES_CODE);
    for (const guard of guardEntriesToUndo(guards, id)) await reverse(guard.id);
    const entry = await this.journalEntryRepo.findBySource(scope, INVENTORY_ADJUSTMENT_SOURCE_TYPE, id);
    return entry && reverse(entry.id);
  }

  private newLease(): AdjustmentLease {
    const now = new Date();
    return { owner: randomUUID(), now, until: new Date(now.getTime() + ADJUSTMENT_LEASE_MS) };
  }

  private async renewLease(scope: AccountingScope, id: string, owner: string, tx?: Prisma.TransactionClient): Promise<void> {
    const now = Date.now();
    const lease = { owner, validPast: new Date(now + ADJUSTMENT_LEASE_SLACK_MS), until: new Date(now + ADJUSTMENT_LEASE_MS) };
    const renewed = await this.adjustmentRepo.renewLease(scope, id, lease, tx);
    if (!renewed) throw new AdjustmentBusyError();
  }

  // ---------------------------------------------------------------------------
  // Reversal and withdrawal
  // ---------------------------------------------------------------------------

  /**
   * One transaction takes the state to `REVERSING` and writes the subledger `REVERSAL` of every line. Any refusal undoes all of it,
   * so the adjustment never enters `REVERSING` without the stock to finish.
   */
  private async undo(scope: AccountingScope, id: string, request: UndoRequest): Promise<StockAdjustmentResponse> {
    this.assertCanManage(scope);
    const adjustment = await this.get(scope, id);
    if (adjustment.status !== request.from) return this.repeatUndo(scope, adjustment, request);
    await this.postingService.assertPeriodOpenFor(scope, request.reversalDate);

    const lease = this.newLease();
    const reversing = await this.adjustmentRepo.runTransaction(async (tx) => {
      const { from, reversalDate, reason } = request;
      // First statement: it takes the write lock, so the stock read below is the one that counts.
      if (!(await this.adjustmentRepo.startReversal(scope, id, from, { reversalDate, reversalReason: reason, lease }, tx))) return null;
      await this.reverseLines(scope, tx, adjustment, request);
      const reversed = from === 'APPLIED';
      await this.audit(scope, tx, reversed ? 'inventory.adjustment_reversed' : 'inventory.adjustment_aborted', adjustment, {
        reversalDate,
        ...(reversed && { reasonPresent: reason !== null }),
      });
      return this.adjustmentRepo.findById(scope, id, tx);
    });
    if (reversing) return this.runSteps(scope, reversing, lease.owner);

    // Somebody else holds the adjustment or moved it first.
    const now = await this.get(scope, id);
    if (now.status === request.from) throw new AdjustmentBusyError();
    return this.repeatUndo(scope, now, request);
  }

  /** The adjustment is not in the state the request starts from: finished, under way with the same date, or the wrong request. */
  private async repeatUndo(scope: AccountingScope, adjustment: StockAdjustmentWithLines, { from, reversalDate }: UndoRequest): Promise<StockAdjustmentResponse> {
    if (adjustment.status === 'REVERSED') return this.toResponse(adjustment);
    if (adjustment.status === 'REVERSING') {
      if (adjustment.reversalDate === reversalDate) return this.resume(scope, adjustment.id);
      throw new ConflictError(`O estorno deste ajuste já começou, com a data ${adjustment.reversalDate}.`, 'INVALID_STATE');
    }
    throw new ConflictError(
      from === 'APPLIED'
        ? 'Só dá para estornar um ajuste de estoque já aplicado. Este ainda não terminou: tente de novo ou desista dele.'
        : 'Só dá para desistir de um ajuste de estoque que ainda não terminou. Este já foi aplicado: estorne-o.',
      'INVALID_STATE',
    );
  }

  /** Every line is tried, so the refusal lists all the products that stop the reversal, not just the first. */
  private async reverseLines(scope: AccountingScope, tx: Prisma.TransactionClient, adjustment: StockAdjustmentWithLines, { from, reversalDate }: UndoRequest): Promise<void> {
    const productRefs = adjustment.lines.map((l) => l.productRef);
    const missingPhysical = adjustment.kind === 'OPENING' ? await this.origin.adjustmentShortage(scope, adjustment.id, productRefs, tx) : new Map<string, number>();
    const refused: Array<StockShortage & { code: ReversalRefusal }> = [];
    for (const { productRef, qtyDelta, valueCents } of adjustment.lines) {
      const physicalQty = missingPhysical.get(productRef) ?? 0;
      try {
        await this.inventoryService.applyAdjustmentInTx(scope, tx, {
          productRef,
          qtyDelta: -qtyDelta,
          valueCents: centsFromDb(valueCents),
          kind: 'REVERSAL',
          sourceId: `${adjustment.id}:reversal`,
          occurredAt: this.dayStart(reversalDate),
        });
        if (physicalQty > 0) refused.push({ code: 'REVERSAL_NEEDS_STOCK', productRef, missingQty: physicalQty, missingValueCents: 0 });
      } catch (error) {
        if (!(error instanceof StockShortageError)) throw error;
        const missingQty = Math.max(error.shortage.missingQty, physicalQty);
        refused.push({ ...error.shortage, missingQty, code: missingQty > 0 ? 'REVERSAL_NEEDS_STOCK' : (error.errorCode as ReversalRefusal) });
      }
    }
    if (refused.length === 0) return;
    const code = (Object.keys(REVERSAL_REFUSALS) as ReversalRefusal[]).find((c) => refused.some((r) => r.code === c))!;
    const names = await this.origin.findProducts(scope, refused.map((r) => r.productRef), tx);
    const products = refused.map(({ code: reason, ...r }) => ({ ...r, reason, name: names.get(r.productRef)?.name ?? r.productRef }));
    const stopping = products.filter((p) => p.reason === code).map((p) => (p.missingQty > 0 ? `${p.name} (faltam ${p.missingQty} un.)` : p.name));
    throw new AdjustmentReversalRefusedError(
      `Não dá para ${from === 'APPLIED' ? 'estornar' : 'desistir'}: ${REVERSAL_REFUSALS[code]}: ${this.shortList(stopping)}.`,
      from === 'APPLYING' && code === 'REVERSAL_NEEDS_STOCK' ? 'ABORT_NEEDS_STOCK' : code,
      { products },
    );
  }

  /** Sale products with units the subledger does not value: `physical + sold without cost − valued`, when positive. */
  async listUnvalued(scope: AccountingScope): Promise<UnvaluedItem[]> {
    this.assertCanRead(scope);
    const [physical, pendingSaleLines] = await Promise.all([this.origin.physicalByProduct(scope), this.readPendingSaleLines(scope)]);
    const items = await this.computeUnvalued(scope, { physical, pendingSaleLines });
    const products = await this.origin.findProducts(scope, items.map((i) => i.productRef));
    const nameOf = (i: UnvaluedItem) => products.get(i.productRef)?.name ?? '';
    return items.filter((i) => products.get(i.productRef)?.isForSale).sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'pt-BR'));
  }

  /**
   * The one place that computes "unvalued". `VALUATION` runs it again inside its transaction (`tx`): the subledger side is
   * re-read there, so two simultaneous valuations cannot value the same units.
   */
  private async computeUnvalued(
    scope: AccountingScope,
    facts: Pick<OriginFacts, 'physical' | 'pendingSaleLines'>,
    tx?: Prisma.TransactionClient,
  ): Promise<UnvaluedItem[]> {
    const sold = await this.soldWithoutCost(scope, facts.pendingSaleLines, tx);
    const valued = new Map((await this.inventoryRepo.findAllActive(scope, tx)).map((i) => [i.productRef, i.qtyOnHand]));
    return [...new Set([...facts.physical.keys(), ...sold.keys()])].flatMap((productRef) => {
      const physicalQty = Math.floor(facts.physical.get(productRef) ?? 0);
      const soldWithoutCostQty = Math.floor(sold.get(productRef) ?? 0);
      const valuedQty = valued.get(productRef) ?? 0;
      const unvaluedQty = physicalQty + soldWithoutCostQty - valuedQty;
      return unvaluedQty > 0 ? [{ productRef, physicalQty, soldWithoutCostQty, valuedQty, unvaluedQty }] : [];
    });
  }

  /** Units per product in the pending sales whose COGS baixa is NOT in the subledger (posted or not does not matter). */
  private async soldWithoutCost(scope: AccountingScope, lines: SoldProductLine[], tx?: Prisma.TransactionClient): Promise<Map<string, number>> {
    const key = (l: { saleId: string; productRef: string }) => `${l.saleId}\n${l.productRef}`;
    const saleIds = [...new Set(lines.map((l) => l.saleId))];
    const costed = new Set(saleIds.length > 0 ? (await this.inventoryRepo.findSaleProductsWithCogs(scope, saleIds, tx)).map(key) : []);
    const out = new Map<string, number>();
    for (const line of lines) {
      if (!costed.has(key(line))) out.set(line.productRef, (out.get(line.productRef) ?? 0) + line.qty);
    }
    return out;
  }

  private async readPendingSaleLines(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<SoldProductLine[]> {
    return this.origin.finalizedProductLines(scope, (await this.findPendingCogs(scope, tx)).map((p) => p.sourceId), tx);
  }

  /** The open "cost not booked" items of the unit's sales; their `sourceId` is the sale. */
  private async findPendingCogs(scope: AccountingScope, tx?: Prisma.TransactionClient) {
    return (await this.pendingRepo.findUnresolved(scope, undefined, tx)).filter((p) => p.sourceType === INVENTORY_COGS_SOURCE_TYPE);
  }

  // ---------------------------------------------------------------------------
  // Pre-checks (reads only)
  // ---------------------------------------------------------------------------

  /**
   * The rules on the catalog and the physical stock. Run twice: before the transaction, to refuse early, and inside it, where the
   * answer counts (a sale or a manual movement may land in between).
   */
  private async assertOrigin(scope: AccountingScope, input: CreateStockAdjustmentInput, tx?: Prisma.TransactionClient): Promise<OriginFacts> {
    const facts = await this.readOrigin(scope, input.lines.map((l) => l.productRef), tx);
    this.assertProducts(input, facts);
    if (input.kind === 'OPENING') await this.assertNoPhysicalStock(scope, input, facts, tx);
    return facts;
  }

  private async readOrigin(scope: AccountingScope, productRefs: string[], tx?: Prisma.TransactionClient): Promise<OriginFacts> {
    const [products, physical, pendingSaleLines] = await Promise.all([
      this.origin.findProducts(scope, productRefs, tx),
      this.origin.physicalByProduct(scope, tx),
      this.readPendingSaleLines(scope, tx),
    ]);
    return { products, physical, pendingSaleLines };
  }

  // The rules an opening load is refused by, each as the products it stops: `create` and the preview read the same ones.
  private withoutUnitRow(productRefs: string[], facts: OriginFacts): string[] {
    return productRefs.filter((ref) => !facts.physical.has(ref));
  }

  private notForSale(productRefs: string[], facts: OriginFacts): string[] {
    return productRefs.filter((ref) => !facts.products.get(ref)?.isForSale);
  }

  private withPhysicalStock(productRefs: string[], facts: OriginFacts): string[] {
    return productRefs.filter((ref) => facts.physical.get(ref) !== 0);
  }

  private async openingStopsInLedger(scope: AccountingScope, productRefs: string[], facts: OriginFacts, tx?: Prisma.TransactionClient) {
    const sold = await this.soldWithoutCost(scope, facts.pendingSaleLines, tx);
    return {
      HAS_STOCK_MOVEMENT: await this.inventoryRepo.findProductRefsWithLiveInbound(scope, productRefs, tx),
      HAS_SALES_WITHOUT_COST: productRefs.filter((ref) => (sold.get(ref) ?? 0) > 0),
    };
  }

  private assertProducts(input: CreateStockAdjustmentInput, facts: OriginFacts): void {
    const productRefs = input.lines.map((l) => l.productRef);
    const missing = this.withoutUnitRow(productRefs, facts).map((productRef) => ({ productRef }));
    if (missing.length > 0) {
      throw this.refusal('PRODUCT_UNIT_MISSING', 'Produto sem linha de estoque nesta unidade', missing, facts);
    }
    const notForSale = this.notForSale(productRefs, facts).map((productRef) => ({ productRef }));
    if (notForSale.length > 0) {
      throw this.refusal('NOT_A_SALE_PRODUCT', 'Só produto de venda entra no estoque valorado', notForSale, facts);
    }
  }

  /**
   * The opening load adds to the physical stock: over an existing balance it would count the same units twice. The message only
   * offers the valuation to a product that has units to value; the others have to undo the entry that holds them.
   */
  private async assertNoPhysicalStock(scope: AccountingScope, input: CreateStockAdjustmentInput, facts: OriginFacts, tx?: Prisma.TransactionClient): Promise<void> {
    const refused = this.withPhysicalStock(input.lines.map((l) => l.productRef), facts);
    if (refused.length === 0) return;
    const unvalued = new Set((await this.computeUnvalued(scope, facts, tx)).map((i) => i.productRef));
    const namesOf = (refs: string[]) => this.shortList(refs.map((ref) => facts.products.get(ref)?.name ?? ref));
    const ways = [
      { text: OPENING_REFUSAL_REASONS.HAS_PHYSICAL_STOCK, refs: refused.filter((ref) => unvalued.has(ref)) },
      { text: OPENING_REFUSAL_ALREADY_VALUED, refs: refused.filter((ref) => !unvalued.has(ref)) },
    ].filter((way) => way.refs.length > 0);
    throw new ValidationError(
      `Carga inicial recusada: ${ways.map((way) => `o produto ${way.text} (${namesOf(way.refs)})`).join('; ')}.`,
      { products: refused.map((productRef) => ({ productRef, reason: 'HAS_PHYSICAL_STOCK', name: facts.products.get(productRef)?.name ?? productRef })) },
      'OPENING_NOT_ALLOWED',
    );
  }

  private refuseOpening(productRefs: string[], reason: OpeningRefusalReason, facts: OriginFacts): void {
    if (productRefs.length === 0) return;
    throw this.refusal(
      'OPENING_NOT_ALLOWED',
      `Carga inicial recusada, o produto ${OPENING_REFUSAL_REASONS[reason]}`,
      productRefs.map((productRef) => ({ productRef, reason })),
      facts,
    );
  }

  /** 400 with the whole list in `details` and the first names in the message. */
  private refusal(
    errorCode: string,
    message: string,
    offenders: Array<{ productRef: string; reason?: string; unvaluedQty?: number }>,
    facts: OriginFacts,
  ): ValidationError {
    const products = offenders.map((o) => ({ ...o, name: facts.products.get(o.productRef)?.name ?? o.productRef }));
    return new ValidationError(`${message}: ${this.shortList(products.map((p) => p.name))}.`, { products }, errorCode);
  }

  private shortList(names: string[]): string {
    return `${names.slice(0, 5).join(', ')}${names.length > 5 ? ` e mais ${names.length - 5}` : ''}`;
  }

  // ---------------------------------------------------------------------------
  // The transaction: intent + lines + subledger
  // ---------------------------------------------------------------------------

  private async writeIntent(
    scope: AccountingScope,
    input: CreateStockAdjustmentInput,
    { bodyHash, leaseOwner }: { bodyHash: string; leaseOwner: string },
  ): Promise<StockAdjustmentWithLines> {
    const lines = input.lines.map((l) => ({
      productRef: l.productRef,
      qtyDelta: l.qty,
      valueCents: l.qty * l.unitCostCents,
      unitCostCents: l.unitCostCents,
    }));
    const valueCents = this.valueOf(input);
    const occurredAt = this.dayStart(input.occurredOn);

    return this.adjustmentRepo.runTransaction(async (tx) => {
      // First statement on purpose: it takes SQLite's write lock, so every read below sees what concurrent calls committed.
      const adjustment = await this.adjustmentRepo.create(
        scope,
        {
          clientKey: input.clientKey,
          bodyHash,
          kind: input.kind,
          status: 'APPLYING',
          occurredOn: input.occurredOn,
          note: input.note ?? null,
          valueCents,
          postCents: valueCents,
          leaseOwner,
          leaseUntil: new Date(Date.now() + ADJUSTMENT_LEASE_MS),
          lines,
        },
        tx,
      );
      const facts = await this.assertOrigin(scope, input, tx);
      await this.assertKindInTx(scope, tx, input, facts);
      for (const line of lines) {
        await this.inventoryService.applyAdjustmentInTx(scope, tx, {
          productRef: line.productRef,
          qtyDelta: line.qtyDelta,
          valueCents: line.valueCents,
          kind: 'INBOUND',
          sourceId: adjustment.id,
          occurredAt,
          description: facts.products.get(line.productRef)?.name,
        });
      }
      const coveredCents = await this.coverage(scope, valueCents, tx);
      const postCents = valueCents - coveredCents;
      await this.assertCounterpartAccount(scope, postCents, tx);
      return this.adjustmentRepo.setCoverage(scope, adjustment.id, { coveredCents, postCents }, tx);
    });
  }

  /**
   * Double-counting guard, direction 1 (ADR D4): the imported opening balance (`I`) already debited stock in the ledger, so the
   * adjustment posts only what goes past it. Imported minus the coverage (`C`) live adjustments already hold (this one still
   * holds 0), read under the write lock (`tx`): two simultaneous loads cannot take the same cents. The coverage of an adjustment is
   * its `coveredCents` and what the guard for a balance that came or went later (EV-16) added to it: that one credits the stock
   * account by what it covers, so its debit balance comes in with the opposite sign.
   */
  private async coverage(scope: AccountingScope, valueCents: number, tx?: Prisma.TransactionClient): Promise<number> {
    const importedCents = await this.postingRepo.sumLiveBalanceBySource(scope, ESTOQUES_CODE, OPENING_BALANCE_IMPORT_SOURCE_TYPE, tx);
    let takenCents = await this.adjustmentRepo.sumCoveredCents(scope, tx);
    for (const guard of OPENING_GUARD_SOURCE_TYPES) takenCents -= await this.postingRepo.sumLiveBalanceBySource(scope, ESTOQUES_CODE, guard, tx);
    return Math.min(valueCents, Math.max(0, importedCents - takenCents));
  }

  /**
   * The account the ledger step will credit must be the system's, not a user account that took the code. Read twice, like
   * `assertOrigin`. Fully covered by the opening balance, nothing is posted and the account does not matter.
   */
  private async assertCounterpartAccount(scope: AccountingScope, postCents: number, tx?: Prisma.TransactionClient): Promise<void> {
    if (postCents > 0) await this.postingService.assertOnDemandAccountsFree(scope, tx);
  }

  /** The rules that depend on the subledger, read under the write lock: concurrent adjustments are already visible. */
  private async assertKindInTx(scope: AccountingScope, tx: Prisma.TransactionClient, input: CreateStockAdjustmentInput, facts: OriginFacts): Promise<void> {
    const productRefs = input.lines.map((l) => l.productRef);
    if (input.kind === 'OPENING') {
      const stops = await this.openingStopsInLedger(scope, productRefs, facts, tx);
      this.refuseOpening(stops.HAS_STOCK_MOVEMENT, 'HAS_STOCK_MOVEMENT', facts);
      this.refuseOpening(stops.HAS_SALES_WITHOUT_COST, 'HAS_SALES_WITHOUT_COST', facts);
      return;
    }
    const unvalued = new Map((await this.computeUnvalued(scope, facts, tx)).map((i) => [i.productRef, i.unvaluedQty]));
    const over = input.lines
      .filter((l) => l.qty > (unvalued.get(l.productRef) ?? 0))
      .map((l) => ({ productRef: l.productRef, unvaluedQty: unvalued.get(l.productRef) ?? 0 }));
    if (over.length > 0) {
      throw this.refusal('NOTHING_TO_VALUE', 'A quantidade passa do que está sem valor', over, facts);
    }
  }

  // ---------------------------------------------------------------------------
  // Repetition
  // ---------------------------------------------------------------------------

  private async replay(scope: AccountingScope, adjustment: StockAdjustmentWithLines, bodyHash: string): Promise<StockAdjustmentResponse> {
    if (adjustment.bodyHash !== bodyHash) {
      throw new ConflictError('Esta chave já foi usada por outro ajuste de estoque nesta unidade.', 'ADJUSTMENT_KEY_REUSED');
    }
    return adjustment.status === 'APPLYING' ? this.resume(scope, adjustment.id) : this.toResponse(adjustment);
  }

  /** The order of the lines does not change the request. */
  private hashBody(input: CreateStockAdjustmentInput): string {
    const lines = input.lines
      .map((l): [string, number, number] => [l.productRef, l.qty, l.unitCostCents])
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return createHash('sha256').update(JSON.stringify([input.kind, input.occurredOn, input.note ?? null, lines])).digest('hex');
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private valueOf(input: CreateStockAdjustmentInput): number {
    return input.lines.reduce((sum, l) => sum + l.qty * l.unitCostCents, 0);
  }

  private isIntent({ status }: { status: string }): boolean {
    return (ADJUSTMENT_INTENT_STATUSES as readonly string[]).includes(status);
  }

  private async get(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<StockAdjustmentWithLines> {
    const adjustment = await this.adjustmentRepo.findById(scope, id, tx);
    if (!adjustment) throw new NotFoundError('Ajuste de estoque não encontrado.');
    return adjustment;
  }

  /** The day the undo was asked for: written together with `REVERSING`, so an adjustment being undone always has it. */
  private reversalDateOf({ id, reversalDate }: StockAdjustmentWithLines): string {
    if (!reversalDate) throw new Error(`Stock adjustment ${id} is being reversed without a reversal date.`);
    return reversalDate;
  }

  private async audit(
    scope: AccountingScope,
    tx: Prisma.TransactionClient,
    eventType: 'inventory.adjustment_applied' | 'inventory.adjustment_reversed' | 'inventory.adjustment_aborted',
    { id, kind, lines, valueCents }: StockAdjustmentWithLines,
    extra: Record<string, string | boolean | null>,
  ): Promise<void> {
    await this.auditService.append(tx, scope, {
      actorUserId: scope.actorUserId,
      eventType,
      targetType: 'stock_adjustment',
      targetId: id,
      payload: { kind, lineCount: lines.length, valueCents: String(valueCents), ...extra },
    });
  }

  private assertCanRead(scope: AccountingScope): void {
    if (!this.policy.canReadInventory(scope)) throw new ForbiddenError('Você não tem permissão para ver o estoque.');
  }

  private assertCanManage(scope: AccountingScope): void {
    if (!this.policy.canManageInventory(scope)) throw new ForbiddenError('Você não tem permissão para ajustar estoque.');
  }

  /** Date-only fields are stored at UTC midnight. */
  private dayStart(day: string): Date {
    return new Date(`${day}T00:00:00.000Z`);
  }

  private isUniqueViolation(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private toResponse(a: StockAdjustmentWithLines): StockAdjustmentResponse {
    return {
      ...this.toHeader(a),
      lines: a.lines.map((l) => ({ productRef: l.productRef, qtyDelta: l.qtyDelta, valueCents: centsFromDb(l.valueCents) })),
    };
  }

  private toHeader(a: StockAdjustment): StockAdjustmentHeader {
    return {
      id: a.id,
      kind: a.kind as StockAdjustmentKind,
      status: a.status as StockAdjustmentStatus,
      occurredOn: a.occurredOn,
      valueCents: centsFromDb(a.valueCents),
      coveredCents: centsFromDb(a.coveredCents),
      postCents: centsFromDb(a.postCents),
      entryId: a.entryId,
      reversalEntryId: a.reversalEntryId,
      blockedReason: a.blockedReason,
    };
  }
}
