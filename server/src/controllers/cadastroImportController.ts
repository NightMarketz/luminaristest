/** BE-INCR-IMPORTACAO-PLANILHA — `/api/cadastro-imports/:unitId`. Nome de arquivo, conteúdo e valores não vão para log. */
import type { Request, Response } from 'express';
import { getFactory } from '../lib/factory';
import { handleApiError } from '../lib/apiUtils';
import { getUserContextFromRequest, type UserContext } from '../lib/authUtils';
import type { AccountingScope } from '../features/accounting/public/accountingScope.types';
import {
  CreateCadastroImportSchema,
  ListCadastroImportJobsQuerySchema,
  ListCadastroImportRowsQuerySchema,
} from '../features/integration/dtos/CadastroImportDto';

type Access = 'read' | 'write';
type Handler = (user: UserContext, scope: AccountingScope, req: Request, res: Response) => Promise<unknown>;

/** Sessão e posse da unidade antes de qualquer leitura do pedido. */
const inUnit = (access: Access, handler: Handler) => async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, req.params.unitId, { access });
    return await handler(user, scope, req, res);
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const listCadastroImportJobs = inUnit('read', async (user, scope, req, res) => {
  const query = ListCadastroImportJobsQuerySchema.parse(req.query);
  const data = await getFactory().getCadastroImportReadService().listJobs(user, scope, query);
  return res.json({ success: true, data });
});

export const getCadastroImportJob = inUnit('read', async (user, scope, req, res) => {
  const data = await getFactory().getCadastroImportReadService().getJob(user, scope, req.params.jobId);
  return res.json({ success: true, data });
});

export const listCadastroImportRows = inUnit('read', async (user, scope, req, res) => {
  const query = ListCadastroImportRowsQuerySchema.parse(req.query);
  const data = await getFactory().getCadastroImportReadService().listRows(user, scope, req.params.jobId, query);
  return res.json({ success: true, data });
});

export const createCadastroImport = inUnit('write', async (user, scope, req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ success: false, error: 'Envie o arquivo no campo "file".' });
  const dto = CreateCadastroImportSchema.parse(req.body);
  const data = await getFactory().getCadastroImportUploadService().upload(user, scope, file, dto);
  return res.status(201).json({ success: true, data });
});
