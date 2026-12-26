import type { Request, Response } from 'express';
import { getFactory } from '../lib/factory';
import { handleApiError } from '../lib/apiUtils';
import { getUserContextFromRequest } from '../lib/authUtils';
import { ProductFiscalProfileParamsSchema, ProductFiscalProfileScopeQuerySchema } from '../features/accounting/paises/br/dtos/ProductFiscalProfileDto';
import { UpsertBrProductFiscalProfileSchema } from '../features/accounting/paises/br/dtos/BrProductFiscalProfileDto';

/** EMISSAO-NATIVA EN-21 (F-PBA-4 a) — GET/PUT /api/accounting/product-fiscal-profiles/:productRef/br. */
export const getBrProductFiscalProfile = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const params = ProductFiscalProfileParamsSchema.safeParse(req.params);
    const query = ProductFiscalProfileScopeQuerySchema.safeParse(req.query);
    if (!params.success) return res.status(400).json({ success: false, error: params.error.flatten() });
    if (!query.success) return res.status(400).json({ success: false, error: query.error.flatten() });
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, query.data.unitId, { access: 'read' });
    const data = await getFactory().getBrProductFiscalProfileService().get(scope, params.data.productRef);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const upsertBrProductFiscalProfile = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const params = ProductFiscalProfileParamsSchema.safeParse(req.params);
    const body = UpsertBrProductFiscalProfileSchema.safeParse(req.body);
    if (!params.success) return res.status(400).json({ success: false, error: params.error.flatten() });
    if (!body.success) return res.status(400).json({ success: false, error: body.error.flatten() });
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, body.data.unitId, { access: 'write' });
    const data = await getFactory().getBrProductFiscalProfileService().upsert(scope, params.data.productRef, body.data);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};
