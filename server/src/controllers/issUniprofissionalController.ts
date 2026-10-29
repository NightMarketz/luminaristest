import type { Request, Response } from 'express';
import { getFactory } from '../lib/factory';
import { handleApiError } from '../lib/apiUtils';
import { getUserContextFromRequest } from '../lib/authUtils';
import {
  IssUniprofissionalEnquadramentoCreateSchema,
  IssUniprofissionalIdParamSchema,
  IssUniprofissionalScopeQuerySchema,
  IssUniprofissionalSimulacaoQuerySchema,
} from '../features/accounting/dtos/IssUniprofissionalDto';

/**
 * EFICIENCIA-FISCAL PR-5 (BRIEF itens 28 e 29) — GET|POST /api/accounting/iss-uniprofissional/enquadramentos,
 * DELETE /:id, e GET /api/accounting/simulacoes/iss-uniprofissional.
 */
const scopeOf = (user: NonNullable<ReturnType<typeof getUserContextFromRequest>>, unitId: string, access: 'read' | 'write') =>
  getFactory().getAccountingScopeResolver().resolve(user, unitId, { access });

export const listIssUniprofissionalEnquadramentos = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const query = IssUniprofissionalScopeQuerySchema.safeParse(req.query);
    if (!query.success) return res.status(400).json({ success: false, error: query.error.flatten() });
    const data = await getFactory().getIssUniprofissionalService().list(await scopeOf(user, query.data.unitId, 'read'));
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const createIssUniprofissionalEnquadramento = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const body = IssUniprofissionalEnquadramentoCreateSchema.safeParse(req.body);
    if (!body.success) return res.status(400).json({ success: false, error: body.error.flatten() });
    const data = await getFactory().getIssUniprofissionalService().create(await scopeOf(user, body.data.unitId, 'write'), body.data);
    return res.status(201).json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const deleteIssUniprofissionalEnquadramento = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const params = IssUniprofissionalIdParamSchema.safeParse(req.params);
    const query = IssUniprofissionalScopeQuerySchema.safeParse(req.query);
    if (!params.success) return res.status(400).json({ success: false, error: params.error.flatten() });
    if (!query.success) return res.status(400).json({ success: false, error: query.error.flatten() });
    await getFactory().getIssUniprofissionalService().delete(await scopeOf(user, query.data.unitId, 'write'), params.data.id);
    return res.status(204).send();
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const simularIssUniprofissional = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const query = IssUniprofissionalSimulacaoQuerySchema.safeParse(req.query);
    if (!query.success) return res.status(400).json({ success: false, error: query.error.flatten() });
    const data = await getFactory().getIssUniprofissionalService().simular(await scopeOf(user, query.data.unitId, 'read'), query.data);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};
