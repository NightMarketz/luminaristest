import type { Request, Response } from 'express';
import { getFactory } from '../lib/factory';
import { handleApiError } from '../lib/apiUtils';
import { getUserContextFromRequest } from '../lib/authUtils';
import { ListInventoryQuerySchema } from '../features/accounting/dtos/InventoryDto';

/** BE-INCR-ESTOQUE-COM-VALOR EV-2 — GET /api/accounting/inventory. */
export const listInventory = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const query = ListInventoryQuerySchema.safeParse(req.query);
    if (!query.success) return res.status(400).json({ success: false, error: query.error.flatten() });
    const { unitId, ...params } = query.data;
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, unitId, { access: 'read' });
    const data = await getFactory().getInventoryService().listInventoryView(scope, params);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};
