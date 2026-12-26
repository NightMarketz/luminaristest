import { ConflictError, ForbiddenError, NotFoundError, StockNotValuedError, StockShortageError, ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import { Prisma } from 'generated/prisma';
import type { InventoryItem } from 'generated/prisma';
import { MAX_CENTS, centsFromDb } from '../../platform/public/money';
import { divHalfUp } from '../models/retencaoParams';
import { LEDGER_STATUSES } from '../models/ledgerStatus';
import { ESTOQUES_CODE, SALDOS_ABERTURA_A_CLASSIFICAR_CODE } from '../fixtures/ChartOfAccountsFixture';
import {
  INVENTORY_ADJUSTMENT_SOURCE_TYPE,
  INVENTORY_COGS_SOURCE_TYPE,
  INVENTORY_INBOUND_SOURCE_TYPE,
  type AdjustmentMovementKind,
} from '../models/Inventory.model';
import type { IInventoryRepository } from '../repositories/IInventoryRepository';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IPostingRepository } from '../repositories/IPostingRepository';
import type { InventoryListView } from '../dtos/InventoryDto';
import type { IInventoryAdjustmentService, IInventoryService } from './IInventoryService';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { AuditService } from '../../platform/public/audit';
import type { PostingService } from './PostingService';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../platform/public/accountingScope';

/** A receipt of stock (INBOUND). `totalValueCents` is the TOTAL cost of `qty` units (not per-unit)
 *  so the moving average never crosses a float boundary (D5/D6). */
export interface ReceiveStockParams {
  productRef: string;
  qty: number;
  totalValueCents: number;
  occurredAt: Date;
  sourceType: string;
  sourceId: string;
  description?: string | null;
}

/** One line of a sale to book cost-of-goods for. */
export interface SaleCostLine {
  productRef: string;
  qty: number;
}

export interface RecordSaleCogsParams {
  saleId: string;
  unitId: string;
  occurredAt: Date;
  lines: SaleCostLine[];
}

export interface ReverseStockForSaleParams {
  saleId: string;
  reversalEventId: string;
  reversalDate: Date;
}

/** Reverse a receipt (INBOUND) — the cancel side of the AP→estoque purchase bridge (D3(b)). Re-removes
 *  the stock a purchase had received, at the ORIGINAL receipt cost read off each INBOUND movement. */
export interface ReverseStockForReceiptParams {
  /** The INBOUND `sourceType` to reverse (e.g. `inventory.inbound`). */
  sourceType: string;
  /** The INBOUND `sourceId` — the payableId of the cancelled purchase. */
  sourceId: string;
  /** Idempotency key of THIS reversal (the cancel event id) — distinct from the receipt key. */
  reversalEventId: string;
  reversalDate: Date;
}

/** One product line of a stock adjustment (ADR-INCR-INVENTORY-AJUSTE D2/D8). */
export interface ApplyAdjustmentParams {
  productRef: string;
  /** Signed and never zero: + entry, − exit. */
  qtyDelta: number;
  /**
   * Total cost of the line in cents, unsigned. Required on an entry and on a REVERSAL (the ORIGINAL value of the line);
   * any other exit is valued at the moving average here, so passing it is refused.
   */
  valueCents?: number;
  kind: AdjustmentMovementKind;
  /** The adjustment id, or `<id>:reversal` on its estorno. */
  sourceId: string;
  occurredAt: Date;
  /** Label snapshot, kept only when this line creates the item. */
  description?: string | null;
}

/**
 * InventoryService — perpetual inventory subledger (INCR-INVENTORY / ADR-INCR-INVENTORY). FIRST-CLASS
 * PRISMA, SUBLEDGER-ONLY.
 *
 * This service owns ONLY the subledger (`InventoryItem` valuation + append-only `StockMovement`); it
 * NEVER posts to the ledger. The CMV/razão leg is booked by the `SaleCogsMapper` at the
 * post-commit seam (Body 2, O-2 reconciliation) — `recordSaleCogs` runs tx1 (the CAS baixa, returns
 * the cents) and the mapper runs tx2 (the `D 4.2 / C 1.1.6` post). Because postEntry opens its OWN
 * root tx (SQLite has no nesting), the subledger baixa and the ledger post are DIFFERENT commits —
 * the same crash window as AP; convergence is the read-first idempotency below + `reconcileInventory`
 * / the reconcile job re-drive.
 *
 * Load-bearing invariants:
 * - Moving average is DERIVED `totalValueCents ÷ qtyOnHand` in-tx, never a persisted per-unit float
 *   (D6). Every baixa's `valueDelta = round(totalValueCents × qty / qtyOnHand)` with the residue
 *   absorbed, and the snapshot decrement equals the movement's `valueCentsDelta` in the SAME tx — so
 *   the tie-out Σ`StockMovement.valueCentsDelta` == `InventoryItem.totalValueCents` holds by
 *   construction (Gate 2/D6).
 * - Concurrent baixas of one SKU serialize on the atomic `decrementForCogs` CAS (`where qtyOnHand ≥
 *   qty`, count===1 wins); `qtyOnHand` never goes negative (D4/Gate 1).
 * - An adjustment line decrements by qty AND value (`decrementCoveringValue`): neither goes negative.
 * - READ-FIRST idempotency (Gap 3): a replay of the same `sourceId` finds the existing movement and
 *   returns its cents WITHOUT a second decrement/increment; the `@@unique` is only the backstop.
 * - Estorno re-credits at the ORIGINAL baixa cost read off the original COGS movement, never the
 *   current average (D8/Gate 6); `sourceId` = the reversal event id, distinct from the baixa key.
 *
 * `accountRepo`/`postingRepo` only READ the ledger, for the list view's balances. `posting` is injected for parity
 * with the AP/AR services (plan A1-5) and unused here.
 */
export class InventoryService implements IInventoryService, IInventoryAdjustmentService {
  constructor(
    private readonly inventoryRepo: IInventoryRepository,
    private readonly accountRepo: IAccountRepository,
    private readonly posting: PostingService,
    private readonly auditService: AuditService,
    private readonly policy: IAccountingPolicy,
    private readonly postingRepo: IPostingRepository,
  ) {}

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  async listInventory(
    scope: AccountingScope,
    params: { status?: string; page: number; limit: number },
  ): Promise<{ items: InventoryItem[]; total: number }> {
    if (!this.policy.canReadInventory(scope)) {
      throw new ForbiddenError('Você não tem permissão para listar o estoque.');
    }
    const skip = (params.page - 1) * params.limit;
    return this.inventoryRepo.findManyByUnit(scope, { status: params.status, skip, limit: params.limit });
  }

  /**
   * The valued stock screen (BE-INCR-ESTOQUE-COM-VALOR EV-2): one page of items with the derived average cost, plus two
   * balances of the whole unit. `ledgerDifferenceCents` is the `inventory` check of `TieOutDiagnosticService`.
   */
  async listInventoryView(
    scope: AccountingScope,
    params: { status?: string; page: number; limit: number },
  ): Promise<InventoryListView> {
    const { items, total } = await this.listInventory(scope, params);
    const [subledgerCents, totals, stockAccount, openingAccount] = await Promise.all([
      this.inventoryRepo.sumTotalValueCents(scope),
      this.postingRepo.groupByAccount(scope, LEDGER_STATUSES),
      this.accountRepo.findByCode(scope, ESTOQUES_CODE),
      this.accountRepo.findByCode(scope, SALDOS_ABERTURA_A_CLASSIFICAR_CODE),
    ]);
    const debitBalance = (accountId: string | undefined): number => {
      const row = totals.find((t) => t.accountId === accountId);
      return row ? row.debitCents - row.creditCents : 0;
    };
    return {
      items: items.map((item) => {
        const totalValueCents = centsFromDb(item.totalValueCents);
        // A purchase cancellation can leave a negative total (lacuna d3b8); `divHalfUp` only takes n ≥ 0.
        const average = item.qtyOnHand > 0 ? Number(divHalfUp(BigInt(Math.abs(totalValueCents)), BigInt(item.qtyOnHand))) : null;
        return {
          id: item.id,
          productRef: item.productRef,
          description: item.description,
          qtyOnHand: item.qtyOnHand,
          totalValueCents,
          averageCostCents: average !== null && totalValueCents < 0 ? -average : average,
        };
      }),
      total,
      ledgerDifferenceCents: debitBalance(stockAccount?.id) - subledgerCents,
      openingToClassifyCents: openingAccount ? 0 - debitBalance(openingAccount.id) : null,
    };
  }

  async getInventoryItem(scope: AccountingScope, id: string): Promise<InventoryItem> {
    if (!this.policy.canReadInventory(scope)) {
      throw new ForbiddenError('Você não tem permissão para ler o estoque.');
    }
    const item = await this.inventoryRepo.findById(scope, id);
    if (!item) throw new NotFoundError(`Item de estoque '${id}' não foi encontrado.`);
    return item;
  }

  /** ADR-PB §5.2: algum dos produtos tem estoque em aberto (qtyOnHand > 0) em qualquer unidade do dono? */
  async hasOpenStockForProducts(ownerUserId: string, productRefs: string[]): Promise<boolean> {
    return this.inventoryRepo.hasOpenStockForProducts(ownerUserId, productRefs);
  }

  // ---------------------------------------------------------------------------
  // Receive stock (INBOUND) — seed manual or AP purchase bridge (D3)
  // ---------------------------------------------------------------------------

  /**
   * Receive stock at cost: recompute the moving average in-tx (`totalValueCents += totalValueCents;
   * qtyOnHand += qty`) and append an INBOUND movement. READ-FIRST idempotent (Gap 3): if a movement
   * for this (item, INBOUND, sourceType, sourceId) already exists, return its existing cents WITHOUT
   * mutating — so the same purchase entering via the AP bridge and a seed of the same lot values the
   * SKU exactly once (Gate 4). Returns the valued cents actually booked (existing on replay).
   */
  async receiveStock(scope: AccountingScope, params: ReceiveStockParams): Promise<{ valueCents: number }> {
    if (!this.policy.canManageInventory(scope)) {
      throw new ForbiddenError('Você não tem permissão para movimentar estoque.');
    }
    this.assertQty(params.qty);
    this.assertCents(params.totalValueCents);

    // Ensure the valuation row exists (its OWN tx — a P2002 from a concurrent first-receipt of the
    // same product cannot abort the idempotency+increment tx below). @@unique(userId,unitId,
    // productRef) is the anchor (D-a).
    const item = await this.ensureItem(scope, params.productRef, params.description ?? null);

    return this.inventoryRepo.runTransaction(async (tx) => {
      const existing = await this.inventoryRepo.findMovementBySource(
        scope,
        { inventoryItemId: item.id, kind: 'INBOUND', sourceType: params.sourceType, sourceId: params.sourceId },
        tx,
      );
      if (existing) {
        // Replay — do NOT mutate; return the cents already booked (Gap 3).
        return { valueCents: centsFromDb(existing.valueCentsDelta) };
      }

      const applied = await this.inventoryRepo.incrementForInbound(
        scope,
        item.id,
        params.qty,
        params.totalValueCents,
        tx,
      );
      if (applied !== 1) {
        throw new ValidationError('Item de estoque não está disponível para recebimento.');
      }

      await this.inventoryRepo.createMovement(
        {
          inventoryItemId: item.id,
          kind: 'INBOUND',
          qtyDelta: params.qty,
          valueCentsDelta: params.totalValueCents,
          occurredAt: params.occurredAt,
          sourceType: params.sourceType,
          sourceId: params.sourceId,
          entryId: null,
        },
        tx,
      );

      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: 'inventory.received',
        targetType: 'inventory_item',
        targetId: item.id,
        payload: {
          inventoryItemId: item.id,
          productRef: params.productRef,
          qty: params.qty,
          valueCents: String(params.totalValueCents),
          sourceType: params.sourceType,
          sourceId: params.sourceId,
        },
      });

      return { valueCents: params.totalValueCents };
    });
  }

  // ---------------------------------------------------------------------------
  // Record CMV baixa on a sale (tx1 — subledger only; the razão is the mapper's, O-2)
  // ---------------------------------------------------------------------------

  /**
   * Book cost-of-goods for a finalized sale: per product, baixa the stock at the current moving
   * average via the atomic CAS and append a COGS movement. Does NOT post the ledger — returns the
   * total CMV cents for the `SaleCogsMapper` to book `D 4.2 / C 1.1.6` (Body 2).
   *
   * Per-line READ-FIRST idempotency (Gap 3 / Gate 5): a replay of the same `saleId` finds each COGS
   * movement and reuses its cents WITHOUT a second decrement — even a PARTIAL replay (some lines
   * applied before a crash) completes cleanly. Lines are aggregated by productRef first so a
   * multi-line same-product sale yields ONE movement per item (the @@unique is per item×sale).
   *
   * Every product without enough valued stock is named in one `StockNotValuedError`, thrown before the first write (EV-3).
   */
  async recordSaleCogs(
    scope: AccountingScope,
    params: RecordSaleCogsParams,
  ): Promise<{ totalCogsCents: number }> {
    if (!this.policy.canManageInventory(scope)) {
      throw new ForbiddenError('Você não tem permissão para baixar estoque.');
    }

    const perProduct = this.aggregateLines(params.lines);
    if (perProduct.size === 0) return { totalCogsCents: 0 };

    return this.inventoryRepo.runTransaction(async (tx) => {
      let totalCogsCents = 0;
      const toBook: Array<{ item: InventoryItem; qty: number }> = [];
      const notValued: Array<{ productRef: string; description?: string | null; missingQty: number }> = [];
      for (const [productRef, qty] of perProduct) {
        const item = await this.inventoryRepo.findByProductRef(scope, productRef, tx);
        if (!item) {
          notValued.push({ productRef, missingQty: qty });
          continue;
        }

        const existing = await this.inventoryRepo.findMovementBySource(
          scope,
          { inventoryItemId: item.id, kind: 'COGS', sourceType: INVENTORY_COGS_SOURCE_TYPE, sourceId: params.saleId },
          tx,
        );
        if (existing) {
          // Replay of this line — reuse the cents already booked, no second decrement (Gap 3).
          totalCogsCents += -centsFromDb(existing.valueCentsDelta);
          continue;
        }

        if (item.qtyOnHand < qty) {
          notValued.push({ productRef, description: item.description, missingQty: qty - item.qtyOnHand });
          continue;
        }
        toBook.push({ item, qty });
      }
      if (notValued.length > 0) throw new StockNotValuedError(notValued);

      for (const { item, qty } of toBook) {
        // Moving average derived in-tx; residue absorbed (D6). Never a persisted per-unit float.
        // Onda 2.3: em BigInt (HALF_UP), não `Math.round(float)` — total × qty passa de 2^53 com totais e saldos altos.
        // `qtyOnHand`/`qty` são Int (fração fora do MVP; `assertQty`), então não há fração a converter aqui.
        const valueDelta = this.valueAtAverageCost(item, qty);

        // Atomic CAS (D4): decrement qty+value ONLY if enough stock. count===1 wins; a loser (or a
        // concurrent baixa that drained the SKU) gets 0 and is rejected — qtyOnHand never negative.
        const won = await this.inventoryRepo.decrementForCogs(scope, item.id, qty, valueDelta, tx);
        if (won !== 1) {
          throw new ValidationError(`Estoque insuficiente para o produto '${item.description || item.productRef}'.`);
        }

        await this.inventoryRepo.createMovement(
          {
            inventoryItemId: item.id,
            kind: 'COGS',
            qtyDelta: -qty,
            valueCentsDelta: -valueDelta,
            occurredAt: params.occurredAt,
            sourceType: INVENTORY_COGS_SOURCE_TYPE,
            sourceId: params.saleId,
            entryId: null,
          },
          tx,
        );
        totalCogsCents += valueDelta;
      }
      return { totalCogsCents };
    });
  }

  // ---------------------------------------------------------------------------
  // Reverse stock for a cancelled/returned sale (D8) — re-credit at ORIGINAL cost
  // ---------------------------------------------------------------------------

  /**
   * Re-credit the stock a sale had baixa'd, at the ORIGINAL baixa cost read off each original COGS
   * movement (NOT the current average, which may have moved, D8/Gate 6). Idempotent by
   * `reversalEventId` (distinct from the baixa's `saleId` key — class of APURACAO D5). Returns the
   * total cents re-credited.
   */
  async reverseStockForSale(
    scope: AccountingScope,
    params: ReverseStockForSaleParams,
  ): Promise<{ totalReversedCents: number }> {
    if (!this.policy.canManageInventory(scope)) {
      throw new ForbiddenError('Você não tem permissão para estornar estoque.');
    }

    return this.inventoryRepo.runTransaction(async (tx) => {
      const originals = await this.inventoryRepo.findMovementsBySource(
        scope,
        { kind: 'COGS', sourceType: INVENTORY_COGS_SOURCE_TYPE, sourceId: params.saleId },
        tx,
      );

      let totalReversedCents = 0;
      let mutated = false;
      for (const original of originals) {
        const existing = await this.inventoryRepo.findMovementBySource(
          scope,
          {
            inventoryItemId: original.inventoryItemId,
            kind: 'REVERSAL',
            sourceType: INVENTORY_COGS_SOURCE_TYPE,
            sourceId: params.reversalEventId,
          },
          tx,
        );
        if (existing) {
          totalReversedCents += centsFromDb(existing.valueCentsDelta);
          continue;
        }

        // Invert the ORIGINAL deltas (original COGS is −qty / −value).
        const qtyBack = -original.qtyDelta;
        const valueBack = -centsFromDb(original.valueCentsDelta);

        const applied = await this.inventoryRepo.incrementForInbound(
          scope,
          original.inventoryItemId,
          qtyBack,
          valueBack,
          tx,
        );
        if (applied !== 1) {
          throw new ValidationError('Item de estoque não está disponível para estorno.');
        }

        await this.inventoryRepo.createMovement(
          {
            inventoryItemId: original.inventoryItemId,
            kind: 'REVERSAL',
            qtyDelta: qtyBack,
            valueCentsDelta: valueBack,
            occurredAt: params.reversalDate,
            sourceType: INVENTORY_COGS_SOURCE_TYPE,
            sourceId: params.reversalEventId,
            entryId: null,
          },
          tx,
        );
        totalReversedCents += valueBack;
        mutated = true;
      }

      if (mutated) {
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: 'inventory.reversed',
          targetType: 'inventory_sale',
          targetId: params.saleId,
          payload: {
            saleId: params.saleId,
            reversalEventId: params.reversalEventId,
            valueCents: String(totalReversedCents),
          },
        });
      }

      return { totalReversedCents };
    });
  }

  // ---------------------------------------------------------------------------
  // Reverse a receipt (INBOUND) — cancel side of the AP→estoque purchase bridge (D3(b))
  // ---------------------------------------------------------------------------

  /**
   * CANCELLING PR-0 (item 0.4 i, F-CX-2 a) — pré-cheque de LEITURA do `reverseStockForReceipt`: diz se o desfazer passaria agora, sem mutar.
   * Mesma régua do `decrementForCogs` (`qtyOnHand >= qty`, por item, somando as entradas do mesmo item); movimento com REVERSAL já gravado
   * (replay) não conta. NÃO é atômico com o desfazer (estoque vendido entre os dois ainda lança no CAS autoritativo, dentro da tx do
   * `reverseStockForReceipt`) — serve para o cancelamento quase nunca ficar em CANCELLING por causa evitável.
   */
  async canReverseStockForReceipt(
    scope: AccountingScope,
    params: Pick<ReverseStockForReceiptParams, 'sourceType' | 'sourceId' | 'reversalEventId'>,
  ): Promise<boolean> {
    if (!this.policy.canManageInventory(scope)) {
      throw new ForbiddenError('Você não tem permissão para estornar estoque.');
    }
    const originals = await this.inventoryRepo.findMovementsBySource(scope, {
      kind: 'INBOUND',
      sourceType: params.sourceType,
      sourceId: params.sourceId,
    });
    const needed = new Map<string, number>();
    for (const original of originals) {
      const existing = await this.inventoryRepo.findMovementBySource(scope, {
        inventoryItemId: original.inventoryItemId,
        kind: 'REVERSAL',
        sourceType: params.sourceType,
        sourceId: params.reversalEventId,
      });
      if (existing) continue;
      needed.set(original.inventoryItemId, (needed.get(original.inventoryItemId) ?? 0) + original.qtyDelta);
    }
    for (const [inventoryItemId, qty] of needed) {
      const item = await this.inventoryRepo.findById(scope, inventoryItemId);
      if (!item || item.deletedAt != null || item.qtyOnHand < qty) return false;
    }
    return true;
  }

  /**
   * Re-remove the stock a purchase had received when that purchase is cancelled (INCR-INVENTORY
   * D3(b), driven by `PayableService.cancelPayable`). Reads each ORIGINAL INBOUND movement for the
   * receipt (`sourceType`+`sourceId=payableId`) and decrements the snapshot by its exact qty/value
   * via the atomic CAS — so the reversal is at the ORIGINAL receipt cost, never the current average
   * (mirror of `reverseStockForSale`/D8). Idempotent by `reversalEventId` (distinct from the receipt
   * key): a replay finds the existing REVERSAL and reuses its cents without a second decrement.
   *
   * The CAS refuses to drive `qtyOnHand` negative: if the received goods were already sold, the
   * decrement matches 0 rows and this throws — a purchase whose stock is gone cannot be un-received
   * without first reversing the sale. Keeps the tie-out Σ`valueCentsDelta` == `totalValueCents` ==
   * saldo(1.1.6) intact when a purchase is cancelled (ADR §7).
   */
  async reverseStockForReceipt(
    scope: AccountingScope,
    params: ReverseStockForReceiptParams,
  ): Promise<{ totalReversedCents: number }> {
    if (!this.policy.canManageInventory(scope)) {
      throw new ForbiddenError('Você não tem permissão para estornar estoque.');
    }

    return this.inventoryRepo.runTransaction(async (tx) => {
      const originals = await this.inventoryRepo.findMovementsBySource(
        scope,
        { kind: 'INBOUND', sourceType: params.sourceType, sourceId: params.sourceId },
        tx,
      );

      let totalReversedCents = 0;
      let mutated = false;
      for (const original of originals) {
        const existing = await this.inventoryRepo.findMovementBySource(
          scope,
          {
            inventoryItemId: original.inventoryItemId,
            kind: 'REVERSAL',
            sourceType: params.sourceType,
            sourceId: params.reversalEventId,
          },
          tx,
        );
        if (existing) {
          // Replay — the REVERSAL is negative; report the (positive) cents removed.
          totalReversedCents += -centsFromDb(existing.valueCentsDelta);
          continue;
        }

        // Original INBOUND is +qty / +value; undo exactly that amount (original cost).
        const originalValueCents = centsFromDb(original.valueCentsDelta);
        const won = await this.inventoryRepo.decrementForCogs(
          scope,
          original.inventoryItemId,
          original.qtyDelta,
          originalValueCents,
          tx,
        );
        if (won !== 1) {
          throw new ValidationError(
            'Não é possível estornar a compra: a mercadoria recebida já foi baixada (estoque insuficiente).',
          );
        }

        await this.inventoryRepo.createMovement(
          {
            inventoryItemId: original.inventoryItemId,
            kind: 'REVERSAL',
            qtyDelta: -original.qtyDelta,
            valueCentsDelta: -originalValueCents,
            occurredAt: params.reversalDate,
            sourceType: params.sourceType,
            sourceId: params.reversalEventId,
            entryId: null,
          },
          tx,
        );
        totalReversedCents += originalValueCents;
        mutated = true;
      }

      if (mutated) {
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: 'inventory.reversed',
          targetType: 'inventory_receipt',
          targetId: params.sourceId,
          payload: {
            sourceType: params.sourceType,
            sourceId: params.sourceId,
            reversalEventId: params.reversalEventId,
            valueCents: String(totalReversedCents),
          },
        });
      }

      return { totalReversedCents };
    });
  }

  // ---------------------------------------------------------------------------
  // Stock adjustment line (ADR-INCR-INVENTORY-AJUSTE D2)
  // ---------------------------------------------------------------------------

  /**
   * Books ONE line of a stock adjustment in the subledger, inside the CALLER's transaction: the document intent and every
   * line commit or roll back together, so this never opens a transaction and never writes outside `tx`. Any throw must
   * reach the caller's `$transaction`.
   *
   * READ-FIRST idempotent by (item, kind, `inventory.adjustment`, sourceId); the same key with another quantity or value is
   * not a replay and is refused. No audit event here: the document owns it.
   */
  async applyAdjustmentInTx(
    scope: AccountingScope,
    tx: Prisma.TransactionClient,
    params: ApplyAdjustmentParams,
  ): Promise<{ valueCents: number }> {
    if (!this.policy.canManageInventory(scope)) {
      throw new ForbiddenError('Você não tem permissão para ajustar estoque.');
    }
    const { productRef, qtyDelta, kind, sourceId } = params;
    const isEntry = qtyDelta > 0;
    const qty = Math.abs(qtyDelta);
    this.assertQty(qty);
    if (kind === 'INBOUND' && !isEntry) throw new ValidationError('A entrada de estoque exige quantidade positiva.');
    if (isEntry || kind === 'REVERSAL') {
      if (params.valueCents === undefined) throw new ValidationError('Informe o valor da linha do ajuste de estoque.');
      this.assertCents(params.valueCents);
    } else if (params.valueCents !== undefined) {
      throw new ValidationError('A saída de estoque é valorada pelo custo médio: não informe o valor.');
    }

    const item = isEntry
      ? await this.ensureItem(scope, productRef, params.description ?? null, tx)
      : await this.inventoryRepo.findByProductRef(scope, productRef, tx);
    if (!item) throw this.shortageError(params, null, params.valueCents);

    const existing = await this.inventoryRepo.findMovementBySource(
      scope,
      { inventoryItemId: item.id, kind, sourceType: INVENTORY_ADJUSTMENT_SOURCE_TYPE, sourceId },
      tx,
    );
    if (existing) {
      const bookedCents = Math.abs(centsFromDb(existing.valueCentsDelta));
      if (existing.qtyDelta !== qtyDelta || (params.valueCents !== undefined && params.valueCents !== bookedCents)) {
        throw new ConflictError('Este ajuste já movimentou o produto com outra quantidade ou valor.', 'ADJUSTMENT_KEY_REUSED');
      }
      return { valueCents: bookedCents };
    }

    if (!isEntry && item.qtyOnHand < qty) throw this.shortageError(params, item, params.valueCents);
    const valueCents = params.valueCents ?? this.valueAtAverageCost(item, qty);
    if (kind === 'REVERSAL' && !isEntry) this.assertNoValueLeft(params, item, valueCents);

    if (isEntry) {
      const applied = await this.inventoryRepo.incrementForInbound(scope, item.id, qty, valueCents, tx);
      if (applied !== 1) throw new ValidationError('Item de estoque não está disponível para ajuste.');
    } else {
      const won = await this.inventoryRepo.decrementCoveringValue(scope, item.id, qty, valueCents, tx);
      if (won !== 1) {
        throw this.shortageError(params, await this.inventoryRepo.findById(scope, item.id, tx), valueCents);
      }
    }

    await this.inventoryRepo.createMovement(
      {
        inventoryItemId: item.id,
        kind,
        qtyDelta,
        valueCentsDelta: isEntry ? valueCents : -valueCents,
        occurredAt: params.occurredAt,
        sourceType: INVENTORY_ADJUSTMENT_SOURCE_TYPE,
        sourceId,
        entryId: null,
      },
      tx,
    );
    return { valueCents };
  }

  // ---------------------------------------------------------------------------
  // Reconcile (tie-out safety net — D6/Gate 2)
  // ---------------------------------------------------------------------------

  /**
   * Re-drive the item snapshot from its append-only movement log: recompute `qtyOnHand` /
   * `totalValueCents` as Σ of the movements and repair any drift. In normal operation the snapshot
   * update and the movement append share a tx, so drift is impossible and this is a no-op — it is the
   * belt-and-suspenders that PROVES the tie-out Σ`valueCentsDelta` == `totalValueCents` (D6). Best
   * effort per item: one failing item does not abort the pass.
   */
  async reconcileInventory(
    scope: AccountingScope,
  ): Promise<{ itemsChecked: number; itemsRepaired: number }> {
    if (!this.policy.canManageInventory(scope)) {
      throw new ForbiddenError('Você não tem permissão para reconciliar o estoque.');
    }
    let itemsChecked = 0;
    let itemsRepaired = 0;

    const items = await this.inventoryRepo.findAllActive(scope);
    for (const item of items) {
      itemsChecked += 1;
      try {
        const movements = await this.inventoryRepo.findMovementsByItem(scope, item.id);
        const sumQty = movements.reduce((acc, m) => acc + m.qtyDelta, 0);
        const sumValue = movements.reduce((acc, m) => acc + centsFromDb(m.valueCentsDelta), 0);
        if (sumQty !== item.qtyOnHand || sumValue !== centsFromDb(item.totalValueCents)) {
          await this.inventoryRepo.updateItem(scope, item.id, {
            qtyOnHand: sumQty,
            totalValueCents: sumValue,
          });
          itemsRepaired += 1;
          logger.warn('Inventory reconcile: snapshot drift repaired from movement log', {
            inventoryItemId: item.id,
            sumQty,
            sumValue,
          });
        }
      } catch (error) {
        logger.warn('Inventory reconcile: item re-drive failed', { inventoryItemId: item.id, error });
      }
    }

    logger.info('Inventory reconcile pass complete', { itemsChecked, itemsRepaired });
    return { itemsChecked, itemsRepaired };
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /** Sum qty per productRef so a multi-line same-product sale books ONE COGS movement per item. */
  private aggregateLines(lines: SaleCostLine[]): Map<string, number> {
    const perProduct = new Map<string, number>();
    for (const line of lines) {
      this.assertQty(line.qty);
      perProduct.set(line.productRef, (perProduct.get(line.productRef) ?? 0) + line.qty);
    }
    return perProduct;
  }

  /** Moving-average cost of `qty` units (HALF_UP, BigInt). Callers guarantee `qtyOnHand >= qty > 0`. */
  private valueAtAverageCost(item: InventoryItem, qty: number): number {
    return Number(divHalfUp(BigInt(centsFromDb(item.totalValueCents)) * BigInt(qty), BigInt(item.qtyOnHand)));
  }

  /**
   * EV-10: a reversal at the original value can take the last units and leave part of the money behind, when another entry at
   * another cost went into the average. Zero units with value would cost the next entry wrong, so it is refused.
   */
  private assertNoValueLeft(params: ApplyAdjustmentParams, item: InventoryItem, valueCents: number): void {
    const leftValueCents = centsFromDb(item.totalValueCents) - valueCents;
    if (item.qtyOnHand !== Math.abs(params.qtyDelta) || leftValueCents <= 0) return;
    throw new StockShortageError(
      `O estorno deixaria o produto '${item.description || params.productRef}' com valor em estoque e nenhuma unidade.`,
      'REVERSAL_LEAVES_VALUE',
      { productRef: params.productRef, missingQty: 0, missingValueCents: 0, leftValueCents },
    );
  }

  /** What the valued stock (`item`, or null when the product has none) lacks to cover an exit of `valueCents`. */
  private shortageError(params: ApplyAdjustmentParams, item: InventoryItem | null, valueCents = 0): StockShortageError {
    const shortage = {
      productRef: params.productRef,
      missingQty: Math.max(0, Math.abs(params.qtyDelta) - (item?.qtyOnHand ?? 0)),
      missingValueCents: Math.max(0, valueCents - centsFromDb(item?.totalValueCents ?? 0n)),
    };
    const label = item?.description || params.productRef;
    const [prefix, what] = params.kind === 'REVERSAL' ? (['REVERSAL', 'o estorno'] as const) : (['ADJUSTMENT', 'a saída'] as const);
    return shortage.missingQty > 0
      ? new StockShortageError(`Falta estoque para ${what} do produto '${label}': ${shortage.missingQty} un.`, `${prefix}_NEEDS_STOCK`, shortage)
      : new StockShortageError(`O valor em estoque do produto '${label}' não cobre ${what}.`, `${prefix}_NEEDS_VALUE`, shortage);
  }

  /**
   * Return the live valuation row for a product, creating an empty one (qty 0 / value 0) if none
   * exists. Without `tx` it runs in its OWN write, so a P2002 from a concurrent first-receipt does not
   * abort the caller's idempotency tx: on the race the loser re-reads the row the winner created.
   * With `tx` the new row belongs to the caller's transaction and disappears if it rolls back.
   */
  private async ensureItem(
    scope: AccountingScope,
    productRef: string,
    description: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<InventoryItem> {
    const existing = await this.inventoryRepo.findByProductRef(scope, productRef, tx);
    if (existing) return existing;

    const { userId, unitId } = accountingScopeWhere(scope);
    try {
      return await this.inventoryRepo.create({
        userId,
        unitId,
        productRef,
        description,
        qtyOnHand: 0,
        totalValueCents: 0,
        status: 'ACTIVE',
      }, tx);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const now = await this.inventoryRepo.findByProductRef(scope, productRef, tx);
        if (now) return now;
      }
      throw error;
    }
  }

  private assertQty(qty: number): void {
    if (!Number.isSafeInteger(qty) || qty <= 0) {
      throw new ValidationError('A quantidade deve ser um inteiro positivo.');
    }
  }

  private assertCents(cents: number): void {
    if (!Number.isSafeInteger(cents) || cents < 0 || cents > MAX_CENTS) {
      throw new ValidationError(`O valor em centavos deve ser um inteiro entre 0 e ${MAX_CENTS}.`);
    }
  }
}
