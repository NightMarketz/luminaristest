/**
 * Inventory domain constants (Estoque — INCR-INVENTORY / ADR-INCR-INVENTORY). Small const file in
 * the style of `Payable.model.ts` / `ledgerStatus.ts`: the Prisma row types (`InventoryItem`,
 * `StockMovement`) come from `generated/prisma`; this file owns the enum-like unions and the
 * source-type discriminators that key `StockMovement` idempotency.
 */

/**
 * StockMovement kinds (the perpetual-inventory ledger, D1). `StockMovement` is APPEND-ONLY — every
 * valuation change is a new signed row, never an edit:
 *   - INBOUND    (+qty / +value) — a receipt: seed load or AP purchase (D3).
 *   - COGS       (−qty / −value) — a sale's cost-of-goods baixa at moving-average cost (D4).
 *   - ADJUSTMENT (±) — a count/loss/consumption correction (`InventoryService.applyAdjustmentInTx`).
 *   - REVERSAL   (+qty / +value) — a sale cancel/return, re-credited at the ORIGINAL baixa cost (D8).
 */
export const STOCK_MOVEMENT_KINDS = ['INBOUND', 'COGS', 'ADJUSTMENT', 'REVERSAL'] as const;
export type StockMovementKind = (typeof STOCK_MOVEMENT_KINDS)[number];
/** Kinds a stock adjustment may write; COGS belongs to the sale. */
export type AdjustmentMovementKind = Exclude<StockMovementKind, 'COGS'>;

/** Lifecycle of an `InventoryItem` valuation row (soft-delete stays orthogonal via `deletedAt`). */
export const INVENTORY_ITEM_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type InventoryItemStatus = (typeof INVENTORY_ITEM_STATUSES)[number];

/**
 * Source-type discriminators for `StockMovement.sourceType` (idempotency key part, D-b). A COGS
 * baixa driven by a sale keys on the sale; an INBOUND keys on the receipt (payableId for an
 * AP purchase, a seed id for a manual load). These pair with `sourceId` to form the read-first
 * idempotency lookup (`findMovementBySource`) and the `@@unique([inventoryItemId,kind,sourceType,
 * sourceId])` backstop.
 */
export const INVENTORY_COGS_SOURCE_TYPE = 'sale.cogs';
export const INVENTORY_INBOUND_SOURCE_TYPE = 'inventory.inbound';
/** Stock adjustment document (ADR-INCR-INVENTORY-AJUSTE D8): `sourceId` = the adjustment id (`<id>:reversal` on its estorno). */
export const INVENTORY_ADJUSTMENT_SOURCE_TYPE = 'inventory.adjustment';
/** Compensation entries of an adjustment, in both directions of the imported opening balance (EV-16, PR-3b). */
export const INVENTORY_OPENING_OVERLAP_SOURCE_TYPE = 'inventory.opening_overlap';
export const INVENTORY_OPENING_UNCOVERED_SOURCE_TYPE = 'inventory.opening_uncovered';
/** Ledger entries that belong to the stock adjustment document: only its own reversal undoes them (EV-10). */
export const ADJUSTMENT_OWNED_ENTRY_SOURCE_TYPES: readonly string[] = [
  INVENTORY_ADJUSTMENT_SOURCE_TYPE,
  INVENTORY_OPENING_OVERLAP_SOURCE_TYPE,
  INVENTORY_OPENING_UNCOVERED_SOURCE_TYPE,
];

/** One received SKU of a multi-item purchase (the shape `PayableService` drives `receiveStock` with). */
export interface InventoryReceiptLine {
  productRef: string;
  qty: number;
  valueCents: number;
  description?: string;
}

/**
 * Fold receipt lines per `productRef` (qty and cents summed), preserving first-appearance order.
 *
 * SAME technique as `InventoryService.aggregateLines` on the sale side, and for the SAME reason: the
 * whole document shares ONE idempotency `sourceId`, and `receiveStock`/`recordSaleCogs` are READ-FIRST
 * idempotent on `(inventoryItemId, kind, sourceType, sourceId)` — so a second line for a SKU already
 * moved under that key reads as a REPLAY and returns WITHOUT moving stock. Two document lines resolving
 * to the same SKU (a NF-e may repeat a `cProd` across `<det>`) must therefore become ONE call carrying
 * the summed qty/value, else the subledger silently receives less than the ledger booked.
 */
export function aggregateInventoryItems(lines: InventoryReceiptLine[]): InventoryReceiptLine[] {
  const byProduct = new Map<string, InventoryReceiptLine>();
  for (const line of lines) {
    const current = byProduct.get(line.productRef);
    if (!current) {
      byProduct.set(line.productRef, { ...line });
      continue;
    }
    current.qty += line.qty;
    current.valueCents += line.valueCents;
  }
  return [...byProduct.values()];
}
