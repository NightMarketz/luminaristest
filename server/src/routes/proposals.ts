import { Router } from 'express';
import { listProposals } from '@/controllers/proposalController';

/** /api/proposals (BE-INCR-TEAMMATES §2.4, PR-7): caixa única — propostas do chat e dos teammates. */
const router = Router();

router.get('/', listProposals);

export default router;
