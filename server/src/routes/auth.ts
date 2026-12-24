import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { register, login, loginSecondFactor } from '../controllers/authController';
import { me, logout } from '@/controllers/authUtilityController';
import {
  cancelSecondFactorReset,
  changeRecoveryPhone,
  changeRecoveryPhrase,
  confirmRecoveryPhrase,
  confirmSecondFactor,
  disableSecondFactor,
  getSecondFactor,
  listTrustedDevices,
  revokeAllTrustedDevices,
  revokeTrustedDevice,
  setupSecondFactor,
} from '@/controllers/secondFactorController';
import { requestPasswordReset, confirmPasswordReset } from '@/controllers/passwordResetController';
import { cancelPasswordRelease, getRecoveryState, setFirstRecoveryPhone } from '@/controllers/recoveryController';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 1 minute before trying again.' },
});

// §3.4 #17 (dono, 2026-10-22): cadastro com limiter próprio, no padrão do login. Conta também as
// respostas de sucesso — no cadastro o abuso é justamente a conta criada.
const registerLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many sign-up attempts. Please wait 1 minute before trying again.' },
});

// Segundo fator, escolha 15 b: senha errada nas rotas que pedem senha, 5 por conta em 1 h, somadas. Conta antes de
// conferir (rajada em paralelo não passa de 5) e devolve o que não foi senha errada. Em memória: quem ainda não ligou
// não tem linha onde contar, e o deploy roda um processo. A conferência de código e de frase conta no banco.
export const wrongPasswordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => String(req.headers['x-user-id']), // posto pelo `authMiddleware`; o do cliente é apagado
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => !res.locals.wrongPassword,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many wrong password attempts. Please try again later.' },
});

// Troca de senha por link (sem sessão): cada rota com o seu limite, 20 por minuto por endereço.
const passwordResetLimiter = () =>
  rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many password reset attempts. Please wait 1 minute before trying again.' },
  });

router.post('/password-reset/request', passwordResetLimiter(), requestPasswordReset);
router.post('/password-reset/confirm', passwordResetLimiter(), confirmPasswordReset);

router.post('/register', registerLimiter, register);
router.post('/login', loginLimiter, login);
// Passo 2: o limite por IP do login segue valendo por cima da contagem por conta, que mora no banco.
router.post('/login/second-factor', loginLimiter, loginSecondFactor);
router.get('/me', me);
router.post('/logout', logout);

router.get('/second-factor', getSecondFactor);
router.post('/second-factor/setup', wrongPasswordLimiter, setupSecondFactor);
router.post('/second-factor/confirm', confirmSecondFactor);
router.post('/second-factor/disable', wrongPasswordLimiter, disableSecondFactor);
router.post('/second-factor/reset-request/cancel', wrongPasswordLimiter, cancelSecondFactorReset);
router.post('/second-factor/recovery-phrase', wrongPasswordLimiter, changeRecoveryPhrase);
router.post('/second-factor/recovery-phrase/confirm', confirmRecoveryPhrase);
// Aparelhos lembrados, sempre os da própria conta (o funcionário alcança pelo mesmo prefixo).
router.get('/second-factor/devices', listTrustedDevices);
router.post('/second-factor/devices/revoke-all', revokeAllTrustedDevices);
router.post('/second-factor/devices/:id/revoke', revokeTrustedDevice);
// Fora do prefixo do fator: vale sem ele, e o funcionário não alcança (o gate abre só `second-factor`).
router.post('/recovery-phone', wrongPasswordLimiter, changeRecoveryPhone);
// Quem já tem conta sem número: a mesma instância do limite, para a senha errada somar.
router.post('/recovery-phone/first', wrongPasswordLimiter, setFirstRecoveryPhone);
router.get('/recovery-state', getRecoveryState);
// Com sessão (não é público): quem está na conta cancela o pedido de liberação da senha.
router.post('/password-reset/release/cancel', wrongPasswordLimiter, cancelPasswordRelease);

export default router;

