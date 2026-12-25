import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { listTaxObligations, markTaxObligation, reprocessTaxObligation, runTaxObligations, setTaxObligationInput, unmarkTaxObligation } from '../controllers/complianceCycleController';
import { getUserContextFromRequest } from '../lib/authUtils';

/**
 * Calendário de obrigações da PJ (BE-INCR-CICLO-FISCAL PR-1). Montado em `/api/accounting/tax-obligations` (routes/index.ts,
 * ANTES de `/accounting`); OpenAPI em routes/docs/accounting.tax-obligations.paths.ts.
 */
const router = Router();

/**
 * Nó AGENDA-FISCAL, PR-1 — a passada recalcula a empresa inteira, e uma chamada em laço prenderia o banco. A chave é a pessoa:
 * trocar de unidade não rende cota nova, porque a passada é da empresa. Inválido ou ≤ 0 no ambiente cai no padrão, nunca em
 * "sem limite" (mesma régua do `deliveryConfirmLimiter`).
 */
const runLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () => {
    const n = Number(process.env.TAX_OBLIGATION_RUN_RATE_LIMIT);
    return Number.isFinite(n) && n > 0 ? n : 10;
  },
  keyGenerator: (req) => getUserContextFromRequest(req)?.userId ?? 'anon',
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Muitas atualizações do calendário em pouco tempo. Aguarde 15 minutos.' },
});

router.get('/', listTaxObligations);
router.post('/run', runLimiter, runTaxObligations);
router.post('/:id/reprocess', reprocessTaxObligation);
router.patch('/:id', markTaxObligation);
router.post('/:id/unmark', unmarkTaxObligation);
router.put('/:id/input', setTaxObligationInput);

export default router;
