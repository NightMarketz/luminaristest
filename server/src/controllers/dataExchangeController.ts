import type { Request, Response } from 'express';
import { createReadStream } from 'node:fs';
import { getFactory } from '../lib/factory';
import { handleApiError } from '../lib/apiUtils';
import { getUserContextFromRequest } from '../lib/authUtils';
import { makeUploadMiddleware } from '../lib/uploadSecurity';
import {
  ExportRequestSchema,
  JobGovernanceQuerySchema,
  JobRowsQuerySchema,
  ImportUploadSchema,
  CommitImportSchema,
  ListDataExchangeJobsQuerySchema,
  WaiveEcfRectificationSchema,
} from '../features/accounting/dtos/DataExchangeDto';

// Import files are CSV/XLSX only (spreadsheet subset of the shared allowlist). 10 MB cap (D4).
const SPREADSHEET_MIME_TYPES = new Set([
  'text/csv',
  'text/plain',
  // Windows com Excel instalado: o navegador manda `.csv` com este tipo. O formato sai do conteúdo/extensão, não daqui.
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream',
]);
const MAX_IMPORT_SIZE_BYTES = Number(process.env.MAX_IMPORT_SIZE_BYTES) || 10 * 1024 * 1024;

/** Multer middleware for the single `file` field (memory storage, CSV/XLSX allowlist, size cap). */
export const dataExchangeImportUpload = makeUploadMiddleware(
  SPREADSHEET_MIME_TYPES,
  'file',
  MAX_IMPORT_SIZE_BYTES,
  true, // enforce magic bytes for declared-binary uploads (SEC audit 2026-07-15)
);

/** POST /api/accounting/data-exchange/exports — render a report/template artifact. */
export const createDataExchangeExport = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const parsed = ExportRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }

    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'write' });
    const data = await getFactory().getDataExchangeExportService().export(scope, parsed.data);
    return res.status(201).json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/**
 * GET /api/accounting/data-exchange/jobs?unitId=...&direction=&kind=&status=&year=&page=&limit=
 * BE-INCR-FIXED-ASSETS PR-4 (item 23, F-FA15 a): lista paginada, com `supersedesJobId`/
 * `supersededByJobId` — quem cria a rota primeiro (regra do fork: "quem mergear primeiro cria").
 */
export const listDataExchangeJobs = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const parsed = ListDataExchangeJobsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }

    const { unitId, ...filter } = parsed.data;
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, unitId, { access: 'read' });
    const data = await getFactory().getDataExchangeExportService().listJobs(scope, filter);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/**
 * POST /api/accounting/data-exchange/jobs/:jobId/waive-ecf-rectification — dispensa a exigência
 * de ECF retificadora que uma ECD substituta gravou no próprio job (item 22).
 */
export const waiveEcfRectification = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const parsed = WaiveEcfRectificationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }

    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'write' });
    const data = await getFactory()
      .getDataExchangeExportService()
      .waiveEcfRectification(scope, req.params.jobId, parsed.data.justification);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** GET /api/accounting/data-exchange/jobs/:jobId?unitId=... — job summary. */
export const getDataExchangeJob = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const parsed = JobGovernanceQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }

    // GOV-CONTADOR (F-GOV-7 a+): escopo delegado ao contador responsável ativo do par (contador, ownerUserId).
    const scope = await getFactory().getAccountingScopeResolver().resolveGovernance(user, parsed.data.unitId, parsed.data.ownerUserId, { access: 'read' });
    const data = await getFactory().getDataExchangeExportService().getJob(scope, req.params.jobId);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** POST /api/accounting/data-exchange/imports — upload + validate a CSV/XLSX file. */
export const createDataExchangeImport = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const file = (req as Request & { file?: Express.Multer.File }).file;
    if (!file) {
      return res.status(400).json({ success: false, error: 'File is required (field name: file)' });
    }

    const parsed = ImportUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }

    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'write' });
    const data = await getFactory()
      .getDataExchangeImportService()
      .uploadAndValidate(scope, parsed.data.kind, {
        originalname: file.originalname,
        mimetype: file.mimetype,
        buffer: file.buffer,
      }, parsed.data.extemporaneousReason);

    return res.status(201).json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** GET /api/accounting/data-exchange/jobs/:jobId/rows?unitId=...&status=INVALID — preview/errors. */
export const listDataExchangeRows = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const parsed = JobRowsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }

    const { status } = parsed.data;
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'read' });
    const data = await getFactory()
      .getDataExchangeImportService()
      .listRows(scope, req.params.jobId, status ? { status } : undefined);

    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** POST /api/accounting/data-exchange/jobs/:jobId/commit — commit VALID rows via posting services. */
export const commitDataExchangeImport = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const parsed = CommitImportSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }

    const scope = await getFactory().getAccountingScopeResolver().resolve(user, parsed.data.unitId, { access: 'write' });
    const data = await getFactory().getDataExchangeImportService().commit(scope, req.params.jobId);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** GET /api/accounting/data-exchange/jobs/:jobId/download?unitId=... — stream the artifact. */
export const downloadDataExchangeArtifact = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const parsed = JobGovernanceQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }

    // GOV-CONTADOR (F-GOV-7 a+): escopo delegado ao contador responsável ativo do par (contador, ownerUserId).
    // I6 (dono, 2026-10-16, "Leitura nas 3"): 'read' — o download só grava trilha de auditoria
    // (data_exchange.artifact_downloaded, com AUDIT_DATA_EXCHANGE_DOWNLOADS), não lançamento.
    const scope = await getFactory().getAccountingScopeResolver().resolveGovernance(user, parsed.data.unitId, parsed.data.ownerUserId, { access: 'read' });
    const { absPath, fileName, mimeType } = await getFactory()
      .getDataExchangeExportService()
      .getArtifactForDownload(scope, req.params.jobId);

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);

    const stream = createReadStream(absPath);
    stream.on('error', (err: unknown) => {
      if (!res.headersSent) handleApiError(err, res);
      else res.destroy();
    });
    stream.pipe(res);
  } catch (error) {
    return handleApiError(error, res);
  }
};
