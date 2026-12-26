/**
 * Rotas de ligar, trocar a frase e desligar o segundo fator (BRIEF BE-INCR-SEGUNDO-FATOR-LOGIN, itens 15 a 18).
 *
 * Sob `/api/auth/second-factor` a conta é sempre a da sessão: esses handlers não leem id de corpo, query ou caminho. A
 * única rota sobre outra conta é a liberação, em `/api/users/:id`. Segredo, código e frase não vão a log.
 */
import type { Request, Response } from 'express';
import { handleApiError } from '@/lib/apiUtils';
import { getUserContextFromRequest } from '@/lib/authUtils';
import { AppError } from '@/lib/errors';
import { getFactory } from '@/lib/factory';
import { generateToken, getAuthToken, verifyToken } from '@/lib/jwt';
import { clearTrustedDeviceCookie, readTrustedDeviceCookie, setSessionCookie } from '@/lib/sessionCookie';
import {
  RecoveryPhoneSchema,
  RecoveryPhraseChangeSchema,
  RecoveryPhraseConfirmSchema,
  SecondFactorConfirmSchema,
  SecondFactorDisableSchema,
  SecondFactorResetCancelSchema,
  SecondFactorResetSchema,
  SecondFactorSetupSchema,
} from '@/features/users/dtos/SecondFactorDto';
import type { UserContext } from '@/types/UserContext';

type Work = (actor: UserContext, req: Request, res: Response) => Promise<object | void>;

export const handler = (work: Work) => async (req: Request, res: Response) => {
  try {
    const actor = getUserContextFromRequest(req);
    if (!actor) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const data = await work(actor, req, res);
    return res.json(data ? { success: true, data } : { success: true });
  } catch (error) {
    // Só a senha errada gasta o limite da rota (`wrongPasswordLimiter`).
    res.locals.wrongPassword = error instanceof AppError && error.errorCode === 'CURRENT_PASSWORD_INVALID';
    return handleApiError(error, res);
  }
};

const service = () => getFactory().getSecondFactorService();

/**
 * A versão do token subiu: as outras sessões caem e este aparelho recebe outra, com o MESMO prazo (molde:
 * `userController.updateUser`). Só quando a versão escrita é exatamente a seguinte à da sessão em uso; outro valor é
 * outra escrita no meio (logout, troca pelo admin), e aí este aparelho entra de novo.
 */
function reissueSession(req: Request, res: Response, written: number): void {
  const current = getAuthToken(req);
  const claims = current ? verifyToken(current.token) : undefined;
  if (claims?.exp === undefined || written !== (claims.tokenVersion ?? 0) + 1) return;
  const { id, username, role, exp } = claims;
  setSessionCookie(res, generateToken({ id, username, role, tokenVersion: written }, { expiresAt: exp }), exp);
}

export const getSecondFactor = handler((actor) => service().status(actor));

export const setupSecondFactor = handler(async (actor, req) => {
  const { currentPassword, phone } = SecondFactorSetupSchema.parse(req.body);
  return service().start(actor, currentPassword, phone);
});

export const confirmSecondFactor = handler(async (actor, req, res) => {
  const { code, words } = SecondFactorConfirmSchema.parse(req.body);
  const { enabledAt, tokenVersion } = await service().confirm(actor, code, words);
  reissueSession(req, res, tokenVersion);
  return { enabledAt };
});

export const disableSecondFactor = handler(async (actor, req, res) => {
  const { currentPassword } = SecondFactorDisableSchema.parse(req.body);
  const { tokenVersion } = await service().disable(actor, currentPassword);
  reissueSession(req, res, tokenVersion);
});

export const cancelSecondFactorReset = handler(async (actor, req) => {
  const { currentPassword } = SecondFactorResetCancelSchema.parse(req.body);
  await service().cancelResetByOwner(actor, currentPassword);
});

export const listTrustedDevices = handler((actor, req) => service().listDevices(actor, readTrustedDeviceCookie(req)));

export const revokeTrustedDevice = handler(async (actor, req, res) => {
  if (await service().revokeDevice(actor, req.params.id, readTrustedDeviceCookie(req))) clearTrustedDeviceCookie(res);
});

export const revokeAllTrustedDevices = handler(async (actor, _req, res) => {
  await service().revokeAllDevices(actor);
  clearTrustedDeviceCookie(res);
});

/** Liberação de um funcionário pela Luminaris (item 25). */
export const resetSecondFactor = handler(async (actor, req) => {
  const { currentPassword } = SecondFactorResetSchema.parse(req.body);
  await service().resetByAdmin(actor, req.params.id, currentPassword);
});

export const changeRecoveryPhrase = handler(async (actor, req) => {
  const { currentPassword, code } = RecoveryPhraseChangeSchema.parse(req.body);
  return service().startPhraseChange(actor, currentPassword, code);
});

export const confirmRecoveryPhrase = handler(async (actor, req) => {
  const { words } = RecoveryPhraseConfirmSchema.parse(req.body);
  await service().confirmPhraseChange(actor, words);
});

export const changeRecoveryPhone = handler(async (actor, req) => {
  const { phone, code, currentPassword } = RecoveryPhoneSchema.parse(req.body);
  // O `refine` do DTO garante um dos dois; o serviço sabe qual vale pelo estado do fator.
  await service().changePhone(actor, phone, (code ?? currentPassword) as string);
});
