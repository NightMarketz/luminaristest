/**
 * Stock adjustment domain constants (BE-INCR-ESTOQUE-COM-VALOR / ADR-INCR-INVENTORY-AJUSTE). Row types come from
 * `generated/prisma`; this file owns the enum-like unions, the lease times and the blocked reasons.
 */

/**
 *   - OPENING   — opening load: enters the subledger, the physical stock and the ledger.
 *   - VALUATION — gives value to what the physical stock (and the uncosted sales) already have; never moves the physical.
 */
export const STOCK_ADJUSTMENT_KINDS = ['OPENING', 'VALUATION'] as const;
export type StockAdjustmentKind = (typeof STOCK_ADJUSTMENT_KINDS)[number];

/** `APPLYING`/`REVERSING` are intents with steps left: resumable, never final. */
export const STOCK_ADJUSTMENT_STATUSES = ['DRAFT', 'APPLYING', 'APPLIED', 'REVERSING', 'REVERSED'] as const;
export type StockAdjustmentStatus = (typeof STOCK_ADJUSTMENT_STATUSES)[number];
