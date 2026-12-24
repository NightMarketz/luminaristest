import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getUsers, getUserById, createUser, updateUser, deleteUser, updateMyPreferences } from '../controllers/userController';
import { resetSecondFactor } from '../controllers/secondFactorController';
// A mesma instância das rotas do fator: as senhas erradas somam (escolha 15 b, por quem libera).
import { wrongPasswordLimiter } from './auth';

const router = Router();

// §3.4 #17 (dono, 2026-10-22): cadastro com limiter próprio, no padrão do login. Conta também as
// respostas de sucesso — no cadastro o abuso é justamente a conta criada.
const registerLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many sign-up attempts. Please wait 1 minute before trying again.' },
});

router.get('/', getUsers);
// USUARIOS-DO-TENANT: a própria pessoa (a porta do funcionário no gate). Antes de `/:id`; o alvo vem da sessão, e
// papel não se muda por aqui.
router.put('/me', (req, res) => {
  if (req.body && 'role' in req.body) return res.status(400).json({ success: false, error: 'role cannot be changed here' });
  (req.params as Record<string, string>).id = req.headers['x-user-id'] as string;
  return updateUser(req, res);
});
router.get('/:id', getUserById);
router.post('/', registerLimiter, createUser);
router.put('/:id', updateUser);
router.delete('/:id', deleteUser);
router.post('/:id/second-factor/reset', wrongPasswordLimiter, resetSecondFactor);
router.patch('/me/preferences', updateMyPreferences);

export default router;
