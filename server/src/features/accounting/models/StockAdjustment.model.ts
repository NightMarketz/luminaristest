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
export const ADJUSTMENT_INTENT_STATUSES = ['APPLYING', 'REVERSING'] as const satisfies readonly StockAdjustmentStatus[];

/**
 * Exclusive possession of the steps after the transaction (ADR D3). The executor renews before each physical batch and stops
 * when less than the slack is left: a step must never still be writing when somebody else may take over.
 */
export const ADJUSTMENT_LEASE_MS = 120_000;
export const ADJUSTMENT_LEASE_SLACK_MS = 30_000;

/** Physical rows per transaction: one commit for the batch. */
export const ADJUSTMENT_PHYSICAL_BATCH = 25;
/**
 * A batch takes about 0.2 s, but a disk pause of a few seconds crosses Prisma's 5 s default whatever the batch size, and the load
 * stopped halfway. Below the lease slack: a batch still ends before somebody else may take over.
 */
export const ADJUSTMENT_PHYSICAL_TIMEOUT_MS = 20_000;

/** Why the steps of an intent stopped on a rule (not on a crash). `ACCOUNTING_PERIOD_NOT_OPEN` is the ledger's own code. */
export const ADJUSTMENT_BLOCKED_REASONS = ['PHYSICAL_BLOCKED', 'ACCOUNTING_PERIOD_NOT_OPEN', 'LEDGER_BLOCKED'] as const;
export type AdjustmentBlockedReason = (typeof ADJUSTMENT_BLOCKED_REASONS)[number];
/** The detail of the pending item: what stopped and what to do about it. No product name: the item is not the document. */
export const ADJUSTMENT_BLOCKED_DETAILS: Record<AdjustmentBlockedReason, string> = {
  PHYSICAL_BLOCKED: 'O estoque físico recusou o movimento do ajuste: confira o saldo e as reservas dos produtos e tente de novo.',
  ACCOUNTING_PERIOD_NOT_OPEN: 'O mês do lançamento está fechado: reabra o mês ou tente de novo com outra data.',
  LEDGER_BLOCKED: 'O lançamento do ajuste foi recusado: confira o plano de contas da unidade e tente de novo.',
};

/** An intent this old, with nobody holding it, stopped: the reconcile takes it (EV-13). A blocked one is tried again at the same pace. */
export const ADJUSTMENT_STALLED_MS = 5 * 60_000;

/** An intent whose steps stopped, with its owning tenant. */
export interface StalledStockAdjustment {
  ownerUserId: string;
  unitId: string;
  adjustmentId: string;
}

/** Statuses whose `coveredCents` still occupies the imported opening balance; a reversed adjustment gives it back. */
export const COVERING_ADJUSTMENT_STATUSES = ['APPLYING', 'APPLIED', 'REVERSING'] as const satisfies readonly StockAdjustmentStatus[];

/** Why a product cannot take an opening load (`OPENING_NOT_ALLOWED`), with the text the person reads. */
export const OPENING_REFUSAL_REASONS = {
  HAS_PHYSICAL_STOCK: 'já tem estoque físico: use "dar valor ao que já existe"',
  HAS_STOCK_MOVEMENT: 'já tem entrada de estoque com valor nesta unidade',
  HAS_SALES_WITHOUT_COST: 'tem venda sem custo: use "dar valor ao que já existe"',
} as const;
export type OpeningRefusalReason = keyof typeof OPENING_REFUSAL_REASONS;

/**
 * `HAS_PHYSICAL_STOCK` when every unit already has value: there is nothing to value, so the way out is to undo the entry that
 * holds the units (EV-6: a load reversed with a purchase alive).
 */
export const OPENING_REFUSAL_ALREADY_VALUED =
  'já tem estoque com valor: estorne a carga ou cancele a compra que o trouxe, faça a carga certa e lance a compra de novo';

/** What stops one product of an opening load, told one product at a time (the spreadsheet preview of EV-25). */
export interface OpeningProductRefusal {
  productRef: string;
  code: 'PRODUCT_UNIT_MISSING' | 'NOT_A_SALE_PRODUCT' | OpeningRefusalReason;
  /** Completes "O produto ...". */
  text: string;
}

/**
 * Why a line stops the reversal (EV-10) or the withdrawal (EV-11), worst first: the first one found names the refusal. The text
 * says the way out, because the adjustment stays as it was.
 */
export const REVERSAL_REFUSALS = {
  REVERSAL_NEEDS_STOCK: 'parte das unidades já saiu do estoque ou está reservada. Desfaça antes a venda ou a saída que as levou',
  REVERSAL_NEEDS_VALUE: 'o valor em estoque não cobre o valor lançado. Desfaça antes a venda ou a entrada que mudou o custo médio',
  REVERSAL_LEAVES_VALUE: 'sobraria valor em estoque sem nenhuma unidade. Desfaça antes a venda ou a outra entrada do produto',
} as const;
export type ReversalRefusal = keyof typeof REVERSAL_REFUSALS;
