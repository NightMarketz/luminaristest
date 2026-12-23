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

/** Statuses whose `coveredCents` still occupies the imported opening balance; a reversed adjustment gives it back. */
export const COVERING_ADJUSTMENT_STATUSES = ['APPLYING', 'APPLIED', 'REVERSING'] as const satisfies readonly StockAdjustmentStatus[];

/** Why a product cannot take an opening load (`OPENING_NOT_ALLOWED`), with the text the person reads. */
export const OPENING_REFUSAL_REASONS = {
  HAS_PHYSICAL_STOCK: 'já tem estoque físico: use "dar valor ao que já existe"',
  HAS_STOCK_MOVEMENT: 'já tem entrada de estoque com valor nesta unidade',
  HAS_SALES_WITHOUT_COST: 'tem venda sem custo: use "dar valor ao que já existe"',
} as const;
export type OpeningRefusalReason = keyof typeof OPENING_REFUSAL_REASONS;
