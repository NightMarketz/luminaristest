import { Router } from 'express';
import { listTaxObligations } from '../controllers/complianceCycleController';

/**
 * Calendário de obrigações da PJ (BE-INCR-CICLO-FISCAL PR-1). Montado em `/api/accounting/tax-obligations` (routes/index.ts,
 * ANTES de `/accounting`); OpenAPI em routes/docs/accounting.tax-obligations.paths.ts.
 */
const router = Router();

router.get('/', listTaxObligations);

export default router;
