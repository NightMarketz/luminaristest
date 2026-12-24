import { Request, Response } from 'express';
import { handleApiError } from '../lib/apiUtils';
import {
  CHALLENGE_TTL_SECONDS,
  generateChallengeToken,
  generateToken,
  readChallengeToken,
  verifyToken,
} from '../lib/jwt';
import { clearChallengeCookie, readChallengeCookie, readTrustedDeviceCookie, setChallengeCookie, setSessionCookie, setTrustedDeviceCookie } from '@/lib/sessionCookie';
import { TRUSTED_DEVICE_TTL_MS } from '@/features/users/models/SecondFactor.model';
import { LoginSecondFactorSchema } from '@/features/users/dtos/SecondFactorDto';
import { getFactory } from '@/lib/factory';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { LoginSchema, RegisterSchema } from '@/features/users/dtos/UserDto';

/**
 * POST /api/auth/register — public signup.
 * The DTO is the one of POST /api/users plus the recovery phone, and the account goes through
 * UserService.createUser, so both signup paths share one set of rules (uniqueness → 409, password
 * hashing, role downgrade). Response contract: { success, data: { user, token } }.
 *
 * O telefone é validado antes de a conta existir e gravado depois (BE-INCR-RECUPERAR-SENHA, item 32). Se a
 * gravação falhar, a conta fica sem ele e a tela o pede no login seguinte (item 34): responder erro faria a
 * pessoa repetir o cadastro e levar 409.
 */
export const register = async (req: Request, res: Response) => {
  try {
    const parsed = RegisterSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, error: parsed.error.flatten() });

    const { recoveryPhone, ...account } = parsed.data;
    const service = getFactory().getUserService();
    const user = await service.createUser(account, null);
    try {
      await getFactory().getRecoveryContactService().set(user.id, recoveryPhone);
    } catch (error) {
      // Só o nome do erro: a mensagem do banco pode trazer o número.
      logger.warn('[register] conta criada sem telefone de recuperação', {
        userId: user.id,
        reason: error instanceof Error ? error.name : 'unknown',
      });
    }
    const tokenVersion = (await service.getTokenVersion(user.id)) ?? 0;
    const token = generateToken({ id: user.id, username: user.username, role: user.role, tokenVersion });

    setSessionCookie(res, token, verifyToken(token).exp as number);
    return res.status(201).json({ success: true, data: { user, token } });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/**
 * Único ponto que entrega sessão a quem provou a senha, com ou sem o segundo passo. Antes da resposta morrem os links de
 * troca abertos e o pedido de liberação (RECUPERAR-SENHA, itens 21 e 42).
 */
async function setPasswordSession(res: Response, userId: string, token: string): Promise<void> {
  await getFactory().getPasswordResetService().closeOnPasswordSession(userId);
  setSessionCookie(res, token, verifyToken(token).exp as number);
}

/**
 * POST /api/auth/login.
 * Verifies credentials via UserService.authenticate (no Prisma in the controller) and issues a JWT.
 * Response contract: { success, data: { user, token } }.
 * Com o segundo fator ligado: { success, data: { secondFactorRequired: true } }, cookie de desafio e nenhuma sessão.
 */
export const login = async (req: Request, res: Response) => {
  try {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, error: parsed.error.flatten() });

    const { identifier, username, email, password, rememberMe } = parsed.data;
    const loginId = (identifier ?? username ?? email) as string;

    const service = getFactory().getUserService();
    // The version comes from the SAME read that checked the password and brought the role (see authenticateForSession).
    const { user, tokenVersion } = await service.authenticateForSession(loginId, password);
    const secondFactor = getFactory().getSecondFactorService();
    if (
      (await secondFactor.isEnabled(user.id)) &&
      !(await secondFactor.isTrustedDevice(user.id, readTrustedDeviceCookie(req)))
    ) {
      const challenge = generateChallengeToken({ userId: user.id, tokenVersion, rememberMe: rememberMe === true });
      setChallengeCookie(res, challenge, CHALLENGE_TTL_SECONDS);
      return res.json({ success: true, data: { secondFactorRequired: true } });
    }
    const token = generateToken({ id: user.id, username: user.username, role: user.role, tokenVersion }, { rememberMe });

    await setPasswordSession(res, user.id, token);
    return res.json({ success: true, data: { user, token } });
  } catch (error) {
    return handleApiError(error, res);
  }
};

/** Recusas do passo 2 que vão ao log de acesso (item 27): rota e motivo, nada do que foi digitado. */
const SECOND_STEP_DENIALS = new Set(['SECOND_FACTOR_INVALID', 'SECOND_FACTOR_CHALLENGE_EXPIRED', 'SECOND_FACTOR_LOCKED']);

/**
 * POST /api/auth/login/second-factor — passo 2. A conta vem só do cookie de desafio.
 * Response contract: { success, data: { user, secondFactorOffByRecovery? } } e o cookie de sessão; o desafio é apagado.
 */
export const loginSecondFactor = async (req: Request, res: Response) => {
  try {
    const parsed = LoginSecondFactorSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, error: parsed.error.flatten() });

    const challenge = readChallengeToken(readChallengeCookie(req));
    const service = getFactory().getSecondFactorService();
    const { code, recoveryPhrase, rememberDevice } = parsed.data; // o `refine` garante um dos dois
    const { user, tokenVersion, rememberMe } =
      code !== undefined
        ? await service.loginWithCode(challenge, code)
        : await service.loginWithPhrase(challenge, recoveryPhrase as string);
    const token = generateToken({ id: user.id, username: user.username, role: user.role, tokenVersion }, { rememberMe });

    await setPasswordSession(res, user.id, token);
    clearChallengeCookie(res);
    if (rememberDevice) {
      const key = await service.rememberDevice(user.id, tokenVersion, req.get('user-agent'));
      if (key) setTrustedDeviceCookie(res, key, TRUSTED_DEVICE_TTL_MS);
    }
    const data = code !== undefined ? { user } : { user, secondFactorOffByRecovery: true };
    return res.json({ success: true, data });
  } catch (error) {
    if (error instanceof AppError && SECOND_STEP_DENIALS.has(error.errorCode)) {
      logger.event('warn', 'auth.denied', '[loginSecondFactor] recusado', {
        method: req.method,
        route: '/api/auth/login/second-factor',
        reason: error.errorCode,
      });
    }
    return handleApiError(error, res);
  }
};
