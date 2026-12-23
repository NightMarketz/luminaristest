import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { acceptInvite, previewInvite } from '../controllers/tenantInvitesPublicController';

const router = Router();

// BRIEF item 11: 10 por minuto por IP, no molde do `registerLimiter` (conta também o sucesso).
const limiter = () =>
  rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please wait 1 minute before trying again.' },
  });

router.get('/preview', limiter(), previewInvite);
router.post('/accept', limiter(), acceptInvite);

export default router;
