import { Router } from 'express';
import {
  createPaymentAccount,
  deletePaymentAccount,
  getPaymentAccount,
  listPaymentAccounts,
  setPaymentAccountCredential,
  unblockPaymentAccountReleaseReport,
  updatePaymentAccount,
} from '../controllers/paymentAccountController';

/**
 * Conta de pagamento no provedor (BE-INCR-PAYMENT-PROVIDER PR-1, P1-6/P1-9). Montada em
 * `/api/payment-accounts` (routes/index.ts); registro em 2 toques: a montagem e os blocos OpenAPI em
 * routes/docs/payment-accounts.paths.ts. Autenticada (deny-by-default do middleware) — o webhook público é do PR-2.
 */
const router = Router();

router.get('/', listPaymentAccounts);
router.post('/', createPaymentAccount);
router.get('/:id', getPaymentAccount);
router.patch('/:id', updatePaymentAccount);
router.delete('/:id', deletePaymentAccount);
router.put('/:id/credential', setPaymentAccountCredential);
router.post('/:id/release-report/unblock', unblockPaymentAccountReleaseReport);

export default router;
