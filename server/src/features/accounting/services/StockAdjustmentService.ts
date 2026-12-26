/**
 * StockAdjustmentService — stock adjustment document (BE-INCR-ESTOQUE-COM-VALOR; ADR-INCR-INVENTORY-AJUSTE). PRISMA FIRST-CLASS.
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: postEntry(sourceType='inventory.adjustment', sourceId=<id>) of `postCents`; the period gate is inside its
 *              tx, and a closed period leaves the intent in `APPLYING` with the reason
 *              teste: StockAdjustmentService.passos.integration.test.ts › "período fecha entre a transação e o lançamento: APPLYING com ACCOUNTING_PERIOD_NOT_OPEN; reaberto, termina"
 *   commit 2 — fecho: CAS APPLYING → APPLIED + entryId, only by the lease holder
 *              teste: StockAdjustmentService.passos.integration.test.ts › "queda entre o razão e o fecho: a retomada acha o lançamento que já existe e grava o entryId dele"
 *   reconcile — resume(): reruns the steps left, each idempotent by its own key; `create` with the same key goes through it
 *              teste: StockAdjustmentService.passos.integration.test.ts › "queda entre o físico e o razão: repetir o pedido com a mesma chave retoma, sem segunda linha física"
 *   fora da tx — the intent, its lines and the subledger movements commit BEFORE, in one transaction of their own; then the
 *              physical rows, one commit per batch, read by `detailKey` before the write; the on-demand accounts are ensured
 *              before `postEntry`, create-if-missing
 *              teste: StockAdjustmentService.passos.integration.test.ts › "critério 12: queda depois da transação e antes do físico deixa a intenção; a retomada termina com uma linha e um lançamento"
 */
import { createHash, randomUUID } from 'crypto';
import { Prisma } from 'generated/prisma';
import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { centsFromDb } from '../../platform/public/money';
import { StockAdjustmentMapper } from '../domain/mappers/StockAdjustmentMapper';
import {
  ADJUSTMENT_LEASE_MS,
  ADJUSTMENT_LEASE_SLACK_MS,
  OPENING_REFUSAL_REASONS,
  type AdjustmentBlockedReason,
  type OpeningRefusalReason,
  type StockAdjustmentKind,
  type StockAdjustmentStatus,
} from '../models/StockAdjustment.model';
import { INVENTORY_ADJUSTMENT_SOURCE_TYPE, INVENTORY_COGS_SOURCE_TYPE } from '../models/Inventory.model';
import { OPENING_BALANCE_IMPORT_SOURCE_TYPE } from '../models/DataExchange.model';
import { ESTOQUES_CODE } from '../fixtures/ChartOfAccountsFixture';
import type { CreateStockAdjustmentInput, StockAdjustmentResponse, UnvaluedItem } from '../dtos/StockAdjustmentDto';
import type { IInventoryRepository } from '../repositories/IInventoryRepository';
import type { IJournalEntryRepository } from '../repositories/IJournalEntryRepository';
import type { IPostingRepository } from '../repositories/IPostingRepository';
import type { IReconcilePendingRepository } from '../repositories/IReconcilePendingRepository';
import type { IStockAdjustmentRepository, StockAdjustmentWithLines } from '../repositories/IStockAdjustmentRepository';
import type { IInventoryAdjustmentService } from './IInventoryService';
import type { IPhysicalStockAdjustmentSync } from './PhysicalStockSync';
import type { PostingService } from './PostingService';
import type { OriginProduct, SoldProductLine, StockOriginReader } from './StockOriginReader';

/** What the pre-checks read from the origin before the transaction. */
interface OriginFacts {
  products: Map<string, OriginProduct>;
  physical: Map<string, number>;
  /** Product lines of the finalized sales with an open `sale.cogs` pending item, costed or not. */
  pendingSaleLines: SoldProductLine[];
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
 * close) run under an exclusive lease and are all resumable by `resume`.
 */
export class StockAdjustmentService {
  private readonly mapper = new StockAdjustmentMapper();

  constructor(
    private readonly adjustmentRepo: IStockAdjustmentRepository,
    private readonly inventoryRepo: Pick<IInventoryRepository, 'findAllActive' | 'findProductRefsWithLiveInbound' | 'findSaleProductsWithCogs'>,
    private readonly pendingRepo: Pick<IReconcilePendingRepository, 'findUnresolved'>,
    private readonly postingRepo: Pick<IPostingRepository, 'sumLiveBalanceBySource'>,
    private readonly journalEntryRepo: Pick<IJournalEntryRepository, 'findBySource'>,
    private readonly inventoryService: IInventoryAdjustmentService,
    private readonly origin: StockOriginReader,
    private readonly physicalSync: IPhysicalStockAdjustmentSync,
    private readonly postingService: Pick<PostingService, 'assertOnDemandAccountsFree' | 'assertPeriodOpenFor' | 'ensureOnDemandAccounts' | 'postEntry'>,
    private readonly policy: IAccountingPolicy,
  ) {}

  /**
   * Applies a stock adjustment. Repeating the call with the same key and body returns the same adjustment, resuming its steps if
   * they stopped. A rule that stops a step (period closed meanwhile) is not an error: the answer is the intent with its reason.
   */
  async create(scope: AccountingScope, input: CreateStockAdjustmentInput): Promise<StockAdjustmentResponse> {
    this.assertCanManage(scope);
    const bodyHash = this.hashBody(input);
    const known = await this.adjustmentRepo.findByClientKey(scope, input.clientKey);
    if (known) return this.replay(scope, known, bodyHash);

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
      if (winner) return this.replay(scope, winner, bodyHash);
      throw error;
    }
    return this.runSteps(scope, adjustment, leaseOwner);
  }

  /** Runs the steps an `APPLYING` adjustment still has. Finished: returns it. Held by somebody else: 409 `ADJUSTMENT_BUSY`. */
  async resume(scope: AccountingScope, id: string): Promise<StockAdjustmentResponse> {
    this.assertCanManage(scope);
    const owner = randomUUID();
    const now = new Date();
    const won = await this.adjustmentRepo.claimLease(scope, id, { owner, now, until: new Date(now.getTime() + ADJUSTMENT_LEASE_MS) });
    const adjustment = await this.adjustmentRepo.findById(scope, id);
    if (!adjustment) throw new NotFoundError('Ajuste de estoque não encontrado.');
    if (won) return this.runSteps(scope, adjustment, owner);
    if (adjustment.status === 'APPLYING') throw new AdjustmentBusyError();
    return this.toResponse(adjustment);
  }

  // ---------------------------------------------------------------------------
  // Steps after the transaction: physical → ledger → close
  // ---------------------------------------------------------------------------

  private async runSteps(scope: AccountingScope, adjustment: StockAdjustmentWithLines, owner: string): Promise<StockAdjustmentResponse> {
    // The step being run, to name the reason when a rule stops it.
    let blocked: AdjustmentBlockedReason = 'PHYSICAL_BLOCKED';
    try {
      await this.physicalStep(scope, adjustment, owner);
      blocked = 'LEDGER_BLOCKED';
      const entryId = await this.ledgerStep(scope, adjustment, owner);
      if (!(await this.adjustmentRepo.markApplied(scope, adjustment.id, owner, entryId))) throw new AdjustmentBusyError();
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
    const now = await this.adjustmentRepo.findById(scope, adjustment.id);
    if (!now) throw new NotFoundError('Ajuste de estoque não encontrado.');
    return this.toResponse(now);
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

  private async renewLease(scope: AccountingScope, id: string, owner: string, tx?: Prisma.TransactionClient): Promise<void> {
    const now = Date.now();
    const lease = { owner, validPast: new Date(now + ADJUSTMENT_LEASE_SLACK_MS), until: new Date(now + ADJUSTMENT_LEASE_MS) };
    const renewed = await this.adjustmentRepo.renewLease(scope, id, lease, tx);
    if (!renewed) throw new AdjustmentBusyError();
  }

  /** Sale products with units the subledger does not value: `physical + sold without cost − valued`, when positive. */
  async listUnvalued(scope: AccountingScope): Promise<UnvaluedItem[]> {
    if (!this.policy.canReadInventory(scope)) throw new ForbiddenError('Você não tem permissão para ver o estoque.');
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
    const pending = (await this.pendingRepo.findUnresolved(scope, undefined, tx)).filter((p) => p.sourceType === INVENTORY_COGS_SOURCE_TYPE);
    return this.origin.finalizedProductLines(scope, pending.map((p) => p.sourceId), tx);
  }

  // ---------------------------------------------------------------------------
  // Pre-checks (reads only)
  // ---------------------------------------------------------------------------

  /**
   * The rules on the catalog and the physical stock. Run twice: before the transaction, to refuse early, and inside it, where the
   * answer counts (a sale or a manual movement may land in between).
   */
  private async assertOrigin(scope: AccountingScope, input: CreateStockAdjustmentInput, tx?: Prisma.TransactionClient): Promise<OriginFacts> {
    const facts = await this.readOrigin(scope, input, tx);
    this.assertProducts(input, facts);
    if (input.kind === 'OPENING') this.assertNoPhysicalStock(input, facts);
    return facts;
  }

  private async readOrigin(scope: AccountingScope, input: CreateStockAdjustmentInput, tx?: Prisma.TransactionClient): Promise<OriginFacts> {
    const [products, physical, pendingSaleLines] = await Promise.all([
      this.origin.findProducts(scope, input.lines.map((l) => l.productRef), tx),
      this.origin.physicalByProduct(scope, tx),
      this.readPendingSaleLines(scope, tx),
    ]);
    return { products, physical, pendingSaleLines };
  }

  private assertProducts(input: CreateStockAdjustmentInput, facts: OriginFacts): void {
    const missing = input.lines.filter((l) => !facts.physical.has(l.productRef)).map((l) => ({ productRef: l.productRef }));
    if (missing.length > 0) {
      throw this.refusal('PRODUCT_UNIT_MISSING', 'Produto sem linha de estoque nesta unidade', missing, facts);
    }
    const notForSale = input.lines.filter((l) => !facts.products.get(l.productRef)?.isForSale).map((l) => ({ productRef: l.productRef }));
    if (notForSale.length > 0) {
      throw this.refusal('NOT_A_SALE_PRODUCT', 'Só produto de venda entra no estoque valorado', notForSale, facts);
    }
  }

  /** The opening load adds to the physical stock: over an existing balance it would count the same units twice. */
  private assertNoPhysicalStock(input: CreateStockAdjustmentInput, facts: OriginFacts): void {
    this.refuseOpening(input.lines.filter((l) => facts.physical.get(l.productRef) !== 0).map((l) => l.productRef), 'HAS_PHYSICAL_STOCK', facts);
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
    const shown = products.slice(0, 5).map((p) => p.name).join(', ');
    const more = products.length > 5 ? ` e mais ${products.length - 5}` : '';
    return new ValidationError(`${message}: ${shown}${more}.`, { products }, errorCode);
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
   * holds 0), read under the write lock (`tx`): two simultaneous loads cannot take the same cents. Until PR-3b (EV-16) the
   * coverage of an adjustment is its `coveredCents`.
   */
  private async coverage(scope: AccountingScope, valueCents: number, tx?: Prisma.TransactionClient): Promise<number> {
    const importedCents = await this.postingRepo.sumLiveBalanceBySource(scope, ESTOQUES_CODE, OPENING_BALANCE_IMPORT_SOURCE_TYPE, tx);
    const takenCents = await this.adjustmentRepo.sumCoveredCents(scope, tx);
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
      this.refuseOpening(await this.inventoryRepo.findProductRefsWithLiveInbound(scope, productRefs, tx), 'HAS_STOCK_MOVEMENT', facts);
      const sold = await this.soldWithoutCost(scope, facts.pendingSaleLines, tx);
      this.refuseOpening(productRefs.filter((ref) => (sold.get(ref) ?? 0) > 0), 'HAS_SALES_WITHOUT_COST', facts);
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
      lines: a.lines.map((l) => ({ productRef: l.productRef, qtyDelta: l.qtyDelta, valueCents: centsFromDb(l.valueCents) })),
    };
  }
}
