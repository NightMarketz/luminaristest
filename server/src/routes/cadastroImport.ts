import { Router } from 'express';
import {
  createCadastroImport,
  getCadastroImportJob,
  listCadastroImportJobs,
  listCadastroImportRows,
} from '@/controllers/cadastroImportController';
import { dataExchangeImportUpload } from '@/controllers/dataExchangeController';

const router = Router();

// /api/cadastro-imports — família só do dono no `tenantMemberGate`.
// Mesmo upload da importação contábil: CSV/XLSX, campo `file`, 10 MB.
router.post('/:unitId', dataExchangeImportUpload, createCadastroImport);
router.get('/:unitId/jobs', listCadastroImportJobs);
router.get('/:unitId/jobs/:jobId', getCadastroImportJob);
router.get('/:unitId/jobs/:jobId/rows', listCadastroImportRows);

export default router;
