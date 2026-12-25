import { z } from 'zod';
import { MAX_CENTS } from '../../platform/public/money';
import { isValidDateOnly } from '../../platform/public/dates';
import { INVENTORY_ITEM_STATUSES } from '../models/Inventory.model';

/**
 * InventoryDto — Estoque (INCR-INVENTORY) request schemas. Mirror of `PayableDto.ts`. Money is
 * INTEGER CENTS guarded by `MAX_CENTS` (the policy ceiling shared with the ledger — persistence is
 * BigInt since BE-INCR-MONEY-BIGINT, F-W2B-1/2a; D5/ACC-014); dates are date-only validated by
 * `isValidDateOnly` (regex + round-trip). Every
 * schema is `.strict()` so a typo'd field fails loud instead of being silently dropped.
 *
 * Valuation is booked in cents (`totalValueCents` = the TOTAL valued cost of the receipt — the
 * moving average is derived `totalValueCents ÷ qtyOnHand` in-tx, never a per-unit float, D6). HTTP
 * surface: GET /api/accounting/inventory (BE-INCR-ESTOQUE-COM-VALOR, EV-2).
 */

const cents = z
  .number()
  .int()
  .nonnegative()
  .max(MAX_CENTS, { message: `totalValueCents excede o limite suportado (máx ${MAX_CENTS}).` });

const qty = z.number().int().positive();

const dateOnly = (field: string) =>
  z.string().refine(isValidDateOnly, `${field} deve ser uma data real YYYY-MM-DD`);

/**
 * Manual/seed receipt of stock (INBOUND). `totalValueCents` is the TOTAL cost of `qty` units (not
 * per-unit) so the moving average never crosses a float boundary. The service defaults `sourceType`
 * to `inventory.inbound`; the AP purchase bridge (Body 3) calls the service directly with its own
 * `sourceType`/`sourceId`, never through this schema.
 */
export const ReceiveStockSchema = z
  .object({
    unitId: z.string().min(1),
    productRef: z.string().min(1),
    description: z.string().min(1).optional(),
    qty,
    totalValueCents: cents,
    occurredAt: dateOnly('occurredAt'),
    sourceId: z.string().min(1).optional(),
  })
  .strict();

/** Query of GET /api/accounting/inventory. */
export const ListInventoryQuerySchema = z
  .object({
    unitId: z.string().min(1),
    status: z.enum(INVENTORY_ITEM_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

export const InventoryListItemSchema = z
  .object({
    id: z.string(),
    productRef: z.string(),
    description: z.string().nullable(),
    qtyOnHand: z.number().int(),
    totalValueCents: z.number().int(),
    /** Derived (HALF_UP), never stored; null with nothing on hand. */
    averageCostCents: z.number().int().nullable(),
  })
  .strict();

/**
 * What the double-counting guard (EV-16) has standing in the unit: the entries that took stock out of the account because the
 * opening balance had already brought it (or put it back), and the adjustments whose entry a rule stopped.
 */
export const OpeningGuardSummarySchema = z
  .object({
    compensatedCents: z.number().int().nonnegative(),
    uncoveredCents: z.number().int().nonnegative(),
    entries: z.array(
      z.object({ entryId: z.string(), kind: z.enum(['compensation', 'uncovered']), date: z.string(), cents: z.number().int() }).strict(),
    ),
    stopped: z.array(z.object({ adjustmentId: z.string(), reason: z.string() }).strict()),
  })
  .strict();

/** Response of GET /api/accounting/inventory. The two balances are of the whole unit, not of the page. */
export const InventoryListViewSchema = z
  .object({
    items: z.array(InventoryListItemSchema),
    total: z.number().int().nonnegative(),
    /** Ledger − subledger, the `inventory` check of the tie-out. */
    ledgerDifferenceCents: z.number().int(),
    /** Credit balance of the provisional opening account; null while the unit does not have it. */
    openingToClassifyCents: z.number().int().nullable(),
    /** Absent when the guard has nothing standing. */
    openingGuard: OpeningGuardSummarySchema.optional(),
  })
  .strict();

/** Query DTO for a single inventory item — unitId required (scope key). */
export const InventoryScopeQuerySchema = z.object({
  unitId: z.string().min(1),
});

export type ReceiveStockInput = z.infer<typeof ReceiveStockSchema>;
export type ListInventoryQueryInput = z.infer<typeof ListInventoryQuerySchema>;
export type InventoryListItem = z.infer<typeof InventoryListItemSchema>;
export type InventoryListView = z.infer<typeof InventoryListViewSchema>;
export type OpeningGuardSummary = z.infer<typeof OpeningGuardSummarySchema>;
export type InventoryScopeQueryInput = z.infer<typeof InventoryScopeQuerySchema>;
