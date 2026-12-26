import type { InventoryItem, StockMovement, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

/** Data to create an `InventoryItem` valuation row. Scalars only (no relation objects). */
export interface CreateInventoryItemData {
  userId: string;
  unitId: string;
  productRef: string;
  description: string | null;
  qtyOnHand: number;
  totalValueCents: number;
  status: string;
}

/** Data to append a `StockMovement` (append-only ledger row). */
export interface CreateStockMovementData {
  inventoryItemId: string;
  kind: string;
  qtyDelta: number;
  valueCentsDelta: number;
  occurredAt: Date;
  sourceType: string;
  sourceId: string;
  entryId: string | null;
}

/** Criteria for the read-first idempotency lookup of a single movement (Gap 3, D-b). */
export interface MovementSourceKey {
  inventoryItemId: string;
  kind: string;
  sourceType: string;
  sourceId: string;
}

/** Criteria for enumerating every movement that shares an origin (reverse D8; scoped via parent). */
export interface MovementSourceQuery {
  kind: string;
  sourceType: string;
  sourceId: string;
}

/**
 * Repository contract for the perpetual inventory subledger (`inventory_items` + `stock_movements`).
 * The ONLY place with `prisma.inventoryItem.*` / `prisma.stockMovement.*` access. Two-level tenancy
 * via AccountingScope (ownerUserId + unitId). Every method takes an optional `tx` so the service can
 * propagate the transaction (ACC-012).
 *
 * Two atomic conditional writes carry the load-bearing invariants (SQLite serializes writers, so an
 * `updateMany … where` is the correct CAS, mirroring PayableRepository.claimForPayment):
 *   - `decrementForCogs` — `updateMany where qtyOnHand >= qty` → count; count===1 wins the TOCTOU on
 *     a concurrent SKU sale, `qtyOnHand` can never go negative (D4).
 *   - `decrementCoveringValue` — same baixa, guarded by qty AND value: neither can go negative.
 *   - `incrementForInbound` — the atomic +qty/+value applied by a receipt or a reversal re-credit.
 *
 * `InventoryItem` soft-deletes (reads filter `deletedAt: null`); `StockMovement` is append-only (no
 * update/delete path).
 */
export interface IInventoryRepository {
  create(data: CreateInventoryItemData, tx?: Prisma.TransactionClient): Promise<InventoryItem>;

  /** The single live valuation row for a product×unit (the @@unique anchor of the upsert/CAS, D-a). */
  findByProductRef(
    scope: AccountingScope,
    productRef: string,
    tx?: Prisma.TransactionClient,
  ): Promise<InventoryItem | null>;

  findById(
    scope: AccountingScope,
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<InventoryItem | null>;

  findManyByUnit(
    scope: AccountingScope,
    params: { status?: string; skip: number; limit: number },
  ): Promise<{ items: InventoryItem[]; total: number }>;

  /** Some live item with `qtyOnHand > 0` for any of these products, in ANY unit of the owner
   *  (ADR-PB §5.2 — guarda de delete de `products` no controller). */
  hasOpenStockForProducts(ownerUserId: string, productRefs: string[]): Promise<boolean>;

  /** Every non-deleted item in scope (reconcile tie-out re-drive input). */
  findAllActive(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<InventoryItem[]>;

  /** Σ `totalValueCents` of the live items in scope, summed by the database (the subledger side of the tie-out). */
  sumTotalValueCents(scope: AccountingScope): Promise<number>;

  updateItem(
    scope: AccountingScope,
    id: string,
    data: Prisma.InventoryItemUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<InventoryItem>;

  createMovement(
    data: CreateStockMovementData,
    tx?: Prisma.TransactionClient,
  ): Promise<StockMovement>;

  /**
   * Read-first idempotency lookup (Gap 3): the movement for an (item, kind, sourceType, sourceId)
   * if it already exists, else null. Lets `receiveStock`/`recordSaleCogs`/`reverseStockForSale`
   * return the existing cents WITHOUT mutating on replay — the `@@unique` is only the backstop.
   */
  findMovementBySource(
    scope: AccountingScope,
    key: MovementSourceKey,
    tx?: Prisma.TransactionClient,
  ): Promise<StockMovement | null>;

  /** Every movement that shares an origin (kind+sourceType+sourceId) across items, scope-guarded
   *  through the parent item — drives the estorno of a multi-item sale (D8). */
  findMovementsBySource(
    scope: AccountingScope,
    query: MovementSourceQuery,
    tx?: Prisma.TransactionClient,
  ): Promise<StockMovement[]>;

  /** Every movement of one item, oldest-first — the reconcile tie-out recompute (D6/Gate 2). */
  findMovementsByItem(
    scope: AccountingScope,
    inventoryItemId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<StockMovement[]>;

  /**
   * Which of these products still have a live entry in the unit (guard of the opening load, EV-6): quantity or value on hand,
   * or some entry `sourceType` whose `INBOUND` is not fully undone by its own `REVERSAL`. Bought and sold out is live: zero on
   * hand is not enough. A load that was reversed is not.
   */
  findProductRefsWithLiveInbound(scope: AccountingScope, productRefs: string[], tx?: Prisma.TransactionClient): Promise<string[]>;

  /** Every (sale, product) of these sales whose COGS baixa is already in the subledger, posted to the ledger or not. */
  findSaleProductsWithCogs(scope: AccountingScope, saleIds: string[], tx?: Prisma.TransactionClient): Promise<Array<{ saleId: string; productRef: string }>>;

  /**
   * Atomic CAS baixa (D4): `updateMany where qtyOnHand >= qty` decrements qty and value in ONE
   * write. Returns the row count (1 = won the race and had enough stock, 0 = insufficient / lost).
   * The ONLY correct place to serialize concurrent baixas of the same SKU — `qtyOnHand` never goes
   * negative because the `where` gates it.
   */
  decrementForCogs(
    scope: AccountingScope,
    inventoryItemId: string,
    qty: number,
    valueCentsDelta: number,
    tx?: Prisma.TransactionClient,
  ): Promise<number>;

  /**
   * Atomic CAS baixa by qty AND value (ADR-INCR-INVENTORY-AJUSTE D2): decrements only when
   * `qtyOnHand >= qty` and `totalValueCents >= valueCentsDelta`, in ONE write. Returns the row count.
   * For a baixa whose value is not the current average (the estorno of an adjustment).
   */
  decrementCoveringValue(
    scope: AccountingScope,
    inventoryItemId: string,
    qty: number,
    valueCentsDelta: number,
    tx?: Prisma.TransactionClient,
  ): Promise<number>;

  /** Atomic +qty/+value applied by an INBOUND or a REVERSAL re-credit. Returns the row count. */
  incrementForInbound(
    scope: AccountingScope,
    inventoryItemId: string,
    qty: number,
    valueCentsDelta: number,
    tx?: Prisma.TransactionClient,
  ): Promise<number>;

  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
