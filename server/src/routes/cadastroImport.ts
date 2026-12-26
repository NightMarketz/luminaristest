import { Router } from 'express';
import {
  commitCadastroImport,
  createCadastroImport,
  getCadastroImportErrors,
  getCadastroImportJob,
  getCadastroImportTemplate,
  listCadastroImportJobs,
  listCadastroImportRows,
  undoCadastroImport,
} from '@/controllers/cadastroImportController';
import { dataExchangeImportUpload } from '@/controllers/dataExchangeController';

const router = Router();

// /api/cadastro-imports — família só do dono no `tenantMemberGate`.
// Mesmo upload da importação contábil: CSV/XLSX, campo `file`, 10 MB.
router.post('/:unitId', dataExchangeImportUpload, createCadastroImport);
router.get('/:unitId/templates/:kind', getCadastroImportTemplate);
router.get('/:unitId/jobs', listCadastroImportJobs);
router.get('/:unitId/jobs/:jobId', getCadastroImportJob);
router.get('/:unitId/jobs/:jobId/rows', listCadastroImportRows);
router.get('/:unitId/jobs/:jobId/errors', getCadastroImportErrors);
router.post('/:unitId/jobs/:jobId/commit', commitCadastroImport);
router.post('/:unitId/jobs/:jobId/undo', undoCadastroImport);

export default router;
