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
export type StockAdjustmentResponse = z.infer<typeof StockAdjustmentResponseSchema>;
export type UnvaluedItem = z.infer<typeof UnvaluedItemSchema>;
