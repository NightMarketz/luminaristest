import { z } from 'zod';
import { MAX_CENTS } from '../../platform/public/money';
import { isValidDateOnly } from '../../platform/public/dates';
import { STOCK_ADJUSTMENT_KINDS, STOCK_ADJUSTMENT_STATUSES } from '../models/StockAdjustment.model';

/**
 * StockAdjustmentDto — stock adjustment document (BE-INCR-ESTOQUE-COM-VALOR §3). Money is INTEGER CENTS; the ceiling
 * holds per line and for the whole document, because the ledger entry carries the sum: a total the ledger refuses must
 * be refused here, not after the intent is written.
 */

/** `StockAdjustmentLine.qtyDelta` is a 32-bit Prisma `Int`. */
const MAX_QTY = 2 ** 31 - 1;
export const MAX_ADJUSTMENT_LINES = 500;

const dateOnly = (field: string) => z.string().refine(isValidDateOnly, `${field} deve ser uma data real YYYY-MM-DD`);

export const StockAdjustmentLineSchema = z
  .object({
    productRef: z.string().min(1),
    qty: z.number().int().positive().max(MAX_QTY),
    unitCostCents: z.number().int().positive().max(MAX_CENTS),
  })
  .strict();

export const CreateStockAdjustmentSchema = z
  .object({
    unitId: z.string().min(1),
    /** Idempotency key minted by the client, one per unit. */
    clientKey: z.string().uuid(),
    kind: z.enum(STOCK_ADJUSTMENT_KINDS),
    occurredOn: dateOnly('occurredOn'),
    note: z.string().max(280).optional(),
    lines: z.array(StockAdjustmentLineSchema).min(1).max(MAX_ADJUSTMENT_LINES),
  })
  .strict()
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    let total = 0;
    v.lines.forEach((line, i) => {
      if (seen.has(line.productRef)) {
        ctx.addIssue({
          code: 'custom',
          path: ['lines', i, 'productRef'],
          params: { errorCode: 'DUPLICATE_PRODUCT_LINE' },
          message: `DUPLICATE_PRODUCT_LINE: o produto ${line.productRef} aparece em mais de uma linha.`,
        });
      }
      seen.add(line.productRef);
      total += line.qty * line.unitCostCents;
    });
    // Exact where it matters: below the ceiling (2^43) every product and partial sum is a safe integer.
    if (total > MAX_CENTS) {
      ctx.addIssue({ code: 'custom', path: ['lines'], message: `O valor total do ajuste excede o limite suportado (máx ${MAX_CENTS}).` });
    }
  });

/** Undoes a finished adjustment (EV-10). `reason` goes to the ledger entry of the reversal. */
export const ReverseStockAdjustmentSchema = z
  .object({ unitId: z.string().min(1), reversalDate: dateOnly('reversalDate'), reason: z.string().trim().max(280).optional() })
  .strict();

/** Gives up on an adjustment that stopped halfway, undoing what it had already done (EV-11). */
export const AbortStockAdjustmentSchema = z.object({ unitId: z.string().min(1), reversalDate: dateOnly('reversalDate') }).strict();

/** Tries again (EV-12). `date` moves the entry still to be posted, or reversed, to another day: also the one of the opening-balance guard (EV-16). */
export const RetryStockAdjustmentSchema = z.object({ unitId: z.string().min(1), date: dateOnly('date').optional() }).strict();

/** Query of the reads that take only the unit: one adjustment, and the unvalued products. */
export const StockAdjustmentUnitQuerySchema = z.object({ unitId: z.string().min(1) }).strict();

export const ListStockAdjustmentsQuerySchema = z
  .object({
    unitId: z.string().min(1),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

export const StockAdjustmentResponseSchema = z
  .object({
    id: z.string(),
    kind: z.enum(STOCK_ADJUSTMENT_KINDS),
    status: z.enum(STOCK_ADJUSTMENT_STATUSES),
    occurredOn: dateOnly('occurredOn'),
    valueCents: z.number().int(),
    /** Part the imported opening balance already carries in the ledger; `coveredCents + postCents = valueCents`. */
    coveredCents: z.number().int(),
    postCents: z.number().int(),
    entryId: z.string().nullable(),
    reversalEntryId: z.string().nullable(),
    /** Why the steps stopped, while the adjustment is an intent. */
    blockedReason: z.string().nullable(),
    lines: z.array(z.object({ productRef: z.string(), qtyDelta: z.number().int(), valueCents: z.number().int() }).strict()),
  })
  .strict();

/** One row of the list: the document without its lines (up to 500 each), only how many they are. */
export const StockAdjustmentListItemSchema = StockAdjustmentResponseSchema.omit({ lines: true }).extend({ lineCount: z.number().int() }).strict();
export const StockAdjustmentListViewSchema = z.object({ items: z.array(StockAdjustmentListItemSchema), total: z.number().int() }).strict();

/** A sale product with units the subledger does not value: `physical + sold without cost − valued`. */
export const UnvaluedItemSchema = z
  .object({
    productRef: z.string(),
    physicalQty: z.number().int(),
    soldWithoutCostQty: z.number().int(),
    valuedQty: z.number().int(),
    unvaluedQty: z.number().int().positive(),
  })
  .strict();

export type StockAdjustmentLineInput = z.infer<typeof StockAdjustmentLineSchema>;
export type CreateStockAdjustmentInput = z.infer<typeof CreateStockAdjustmentSchema>;
export type ReverseStockAdjustmentInput = z.infer<typeof ReverseStockAdjustmentSchema>;
export type AbortStockAdjustmentInput = z.infer<typeof AbortStockAdjustmentSchema>;
export type RetryStockAdjustmentInput = z.infer<typeof RetryStockAdjustmentSchema>;
export type ListStockAdjustmentsQueryInput = z.infer<typeof ListStockAdjustmentsQuerySchema>;
export type StockAdjustmentResponse = z.infer<typeof StockAdjustmentResponseSchema>;
/** The document without its lines. */
export type StockAdjustmentHeader = Omit<StockAdjustmentResponse, 'lines'>;
export type StockAdjustmentListItem = z.infer<typeof StockAdjustmentListItemSchema>;
export type StockAdjustmentListView = z.infer<typeof StockAdjustmentListViewSchema>;
export type UnvaluedItem = z.infer<typeof UnvaluedItemSchema>;
