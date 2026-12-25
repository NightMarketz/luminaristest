import { Router } from 'express';
import { listTaxObligations, markTaxObligation, reprocessTaxObligation, setTaxObligationInput, unmarkTaxObligation } from '../controllers/complianceCycleController';

/**
 * Calendário de obrigações da PJ (BE-INCR-CICLO-FISCAL PR-1). Montado em `/api/accounting/tax-obligations` (routes/index.ts,
 * ANTES de `/accounting`); OpenAPI em routes/docs/accounting.tax-obligations.paths.ts.
 */
const router = Router();

router.get('/', listTaxObligations);
router.post('/:id/reprocess', reprocessTaxObligation);
router.patch('/:id', markTaxObligation);
router.post('/:id/unmark', unmarkTaxObligation);
router.put('/:id/input', setTaxObligationInput);

export default router;
