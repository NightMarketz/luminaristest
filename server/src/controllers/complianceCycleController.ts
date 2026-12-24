import type { Request, Response } from 'express';
import { getFactory } from '../lib/factory';
import { handleApiError } from '../lib/apiUtils';
import { getUserContextFromRequest } from '../lib/authUtils';
import { TaxObligationListQuerySchema } from '../features/accounting/dtos/ComplianceCycleDto';

/** GET /api/accounting/tax-obligations?unitId=&year=&state=&until= — o calendário de obrigações da PJ (CICLO-FISCAL, BRIEF item 11). */
export const listTaxObligations = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const q = TaxObligationListQuerySchema.safeParse(req.query);
    if (!q.success) return res.status(400).json({ success: false, error: q.error.flatten() });
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, q.data.unitId, { access: 'read' });
    return res.json({ success: true, data: await getFactory().getComplianceCycleService().list(scope, q.data) });
  } catch (error) {
    return handleApiError(error, res);
  }
};
