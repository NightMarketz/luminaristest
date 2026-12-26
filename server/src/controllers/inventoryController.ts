import type { Request, Response } from 'express';
import type { ZodError, ZodType } from 'zod';
import { getFactory } from '../lib/factory';
import { handleApiError } from '../lib/apiUtils';
import { getUserContextFromRequest } from '../lib/authUtils';
import { ValidationError } from '../lib/errors';
import type { AccountingScope } from '../features/platform/public/accountingScope.types';
import { ListInventoryQuerySchema } from '../features/accounting/dtos/InventoryDto';
import {
  AbortStockAdjustmentSchema,
  CreateStockAdjustmentSchema,
  ListStockAdjustmentsQuerySchema,
  RetryStockAdjustmentSchema,
  ReverseStockAdjustmentSchema,
  StockAdjustmentUnitQuerySchema,
} from '../features/accounting/dtos/StockAdjustmentDto';

/** A rule of the schema with its own code (`DUPLICATE_PRODUCT_LINE`) answers with it; a malformed field answers with the field. */
const assertNoCodedIssue = (error: ZodError) => {
  for (const issue of error.issues) {
    if (issue.code === 'custom' && issue.params?.errorCode) throw new ValidationError(issue.message, error.flatten(), String(issue.params.errorCode));
  }
};

/** What every route here does before its service: user, input by the schema, scope of the unit the input names. */
const inUnit =
  <T extends { unitId: string }>(from: 'body' | 'query', schema: ZodType<T>, run: (scope: AccountingScope, input: T, id: string) => Promise<{ status?: number; data: unknown }>) =>
  async (req: Request, res: Response) => {
    try {
      const user = getUserContextFromRequest(req);
      if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
      const input = schema.safeParse(req[from]);
      if (!input.success) {
        assertNoCodedIssue(input.error);
        return res.status(400).json({ success: false, error: input.error.flatten() });
      }
      const scope = await getFactory().getAccountingScopeResolver().resolve(user, input.data.unitId, { access: from === 'query' ? 'read' : 'write' });
      const { status = 200, data } = await run(scope, input.data, req.params.id);
      return res.status(status).json({ success: true, data });
    } catch (error) {
      return handleApiError(error, res);
    }
  };

const adjustments = () => getFactory().getStockAdjustmentService();

/** BE-INCR-ESTOQUE-COM-VALOR EV-2 — GET /api/accounting/inventory. */
export const listInventory = inUnit('query', ListInventoryQuerySchema, async (scope, { unitId: _unitId, ...params }) => {
  // The view refuses who cannot read; the guard summary has no policy of its own and is read only after it.
  const view = await getFactory().getInventoryService().listInventoryView(scope, params);
  const openingGuard = await getFactory().getOpeningOverlapService().summary(scope);
  return { data: { ...view, ...(openingGuard && { openingGuard }) } };
});

/** EV-15 — GET /api/accounting/inventory/unvalued. */
export const listUnvaluedInventory = inUnit('query', StockAdjustmentUnitQuerySchema, async (scope) => ({ data: await adjustments().listUnvalued(scope) }));

/** EV-15 — GET /api/accounting/inventory/adjustments. */
export const listStockAdjustments = inUnit('query', ListStockAdjustmentsQuerySchema, async (scope, page) => ({ data: await adjustments().list(scope, page) }));

/** EV-15 — GET /api/accounting/inventory/adjustments/:id. */
export const getStockAdjustment = inUnit('query', StockAdjustmentUnitQuerySchema, async (scope, _input, id) => ({ data: await adjustments().getById(scope, id) }));

/** EV-15 — POST /api/accounting/inventory/adjustments: 201 creates and applies, 200 is the repetition of the same request. */
export const createStockAdjustment = inUnit('body', CreateStockAdjustmentSchema, async (scope, input) => {
  const { adjustment, created } = await adjustments().create(scope, input);
  return { status: created ? 201 : 200, data: adjustment };
});

/** EV-12 — POST /api/accounting/inventory/adjustments/:id/retry. */
export const retryStockAdjustment = inUnit('body', RetryStockAdjustmentSchema, async (scope, { date }, id) => ({ data: await adjustments().resume(scope, id, { date }) }));

/** EV-11 — POST /api/accounting/inventory/adjustments/:id/abort. */
export const abortStockAdjustment = inUnit('body', AbortStockAdjustmentSchema, async (scope, input, id) => ({ data: await adjustments().abort(scope, id, input) }));

/** EV-10 — POST /api/accounting/inventory/adjustments/:id/reverse. */
export const reverseStockAdjustment = inUnit('body', ReverseStockAdjustmentSchema, async (scope, input, id) => ({ data: await adjustments().reverse(scope, id, input) }));
