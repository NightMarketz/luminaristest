/** BE-INCR-IMPORTACAO-PLANILHA — `/api/cadastro-imports/:unitId`. Nome de arquivo, conteúdo e valores não vão para log. */
import type { Request, Response } from 'express';
import { getFactory } from '../lib/factory';
import { handleApiError } from '../lib/apiUtils';
import { getUserContextFromRequest, type UserContext } from '../lib/authUtils';
import type { AccountingScope } from '../features/accounting/public/accountingScope.types';
import {
  CadastroImportFileQuerySchema,
  CadastroImportKindSchema,
  CreateCadastroImportSchema,
  ListCadastroImportJobsQuerySchema,
  ListCadastroImportRowsQuerySchema,
  UndoCadastroImportSchema,
} from '../features/integration/dtos/CadastroImportDto';
import { templateFile, type CadastroFile } from '../features/integration/services/cadastroImport/files';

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

const download = (res: Response, file: CadastroFile) => {
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
  return res.send(file.buffer);
};

export const getCadastroImportTemplate = inUnit('read', async (_user, _scope, req, res) => {
  const kind = CadastroImportKindSchema.parse(req.params.kind);
  const { format } = CadastroImportFileQuerySchema.parse(req.query);
  return download(res, await templateFile(kind, format));
});

export const getCadastroImportErrors = inUnit('read', async (user, scope, req, res) => {
  const query = CadastroImportFileQuerySchema.parse(req.query);
  const service = getFactory().getCadastroImportReadService();
  return download(res, await service.errors(user, scope, req.params.jobId, query));
});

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

export const commitCadastroImport = inUnit('write', async (user, scope, req, res) => {
  const data = await getFactory().getCadastroImportCommitService().commit(user, scope, req.params.jobId);
  return res.json({ success: true, data });
});

export const undoCadastroImport = inUnit('write', async (user, scope, req, res) => {
  const dto = UndoCadastroImportSchema.parse(req.body ?? {});
  const data = await getFactory().getCadastroImportUndoService().undo(user, scope, req.params.jobId, dto);
  return res.json({ success: true, data });
});
