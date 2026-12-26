import { Router } from 'express';
import {
  getCadastroImportJob,
  listCadastroImportJobs,
  listCadastroImportRows,
} from '@/controllers/cadastroImportController';

const router = Router();

// /api/cadastro-imports — família só do dono no `tenantMemberGate`.
router.get('/:unitId/jobs', listCadastroImportJobs);
router.get('/:unitId/jobs/:jobId', getCadastroImportJob);
router.get('/:unitId/jobs/:jobId/rows', listCadastroImportRows);

export default router;
