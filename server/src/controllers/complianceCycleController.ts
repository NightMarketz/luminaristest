import type { Request, Response } from 'express';
import { getFactory } from '../lib/factory';
import { handleApiError } from '../lib/apiUtils';
import { getUserContextFromRequest } from '../lib/authUtils';
import { TaxObligationInputSchema, TaxObligationListQuerySchema, TaxObligationMarkSchema, TaxObligationScopeSchema } from '../features/accounting/dtos/ComplianceCycleDto';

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

/** POST /api/accounting/tax-obligations/run — a passada da rotina só para a empresa, agora (AGENDA-FISCAL, PR-1). */
export const runTaxObligations = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const body = TaxObligationScopeSchema.safeParse(req.body);
    if (!body.success) return res.status(400).json({ success: false, error: body.error.flatten() });
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, body.data.unitId, { access: 'write' });
    return res.json({ success: true, data: await getFactory().getComplianceCycleService().processNow(scope) });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** POST /api/accounting/tax-obligations/:id/reprocess — roda só aquela ocorrência agora (CICLO-FISCAL, BRIEF item 13). */
export const reprocessTaxObligation = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const body = TaxObligationScopeSchema.safeParse(req.body);
    if (!body.success) return res.status(400).json({ success: false, error: body.error.flatten() });
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, body.data.unitId, { access: 'write' });
    return res.json({ success: true, data: await getFactory().getComplianceCycleService().processOne(scope, req.params.id) });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** PATCH /api/accounting/tax-obligations/:id — marca o que se cumpre fora do sistema (CICLO-FISCAL, BRIEF item 14). */
export const markTaxObligation = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const body = TaxObligationMarkSchema.safeParse(req.body);
    if (!body.success) return res.status(400).json({ success: false, error: body.error.flatten() });
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, body.data.unitId, { access: 'write' });
    return res.json({ success: true, data: await getFactory().getComplianceCycleService().mark(scope, req.params.id, body.data) });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** POST /api/accounting/tax-obligations/:id/unmark — desfaz a marcação da pessoa (CICLO-FISCAL; dono, 23/12/2026). */
export const unmarkTaxObligation = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const body = TaxObligationScopeSchema.safeParse(req.body);
    if (!body.success) return res.status(400).json({ success: false, error: body.error.flatten() });
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, body.data.unitId, { access: 'write' });
    return res.json({ success: true, data: await getFactory().getComplianceCycleService().unmark(scope, req.params.id) });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** PUT /api/accounting/tax-obligations/:id/input — a entrada da ocorrência (CICLO-FISCAL, BRIEF item 15). */
export const setTaxObligationInput = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const body = TaxObligationInputSchema.safeParse(req.body);
    if (!body.success) return res.status(400).json({ success: false, error: body.error.flatten() });
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, body.data.unitId, { access: 'write' });
    return res.json({ success: true, data: await getFactory().getComplianceCycleService().setInput(scope, req.params.id, body.data.input) });
  } catch (error) {
    return handleApiError(error, res);
  }
};
