/**
 * Troca de senha por link, sem sessão (BE-INCR-RECUPERAR-SENHA, item 22). As duas rotas são públicas por
 * `publicApiRoutes` (`middleware/auth.ts`).
 */
import type { Request, Response } from 'express';
import { handleApiError } from '../lib/apiUtils';
import { getFactory } from '@/lib/factory';
import logger from '@/lib/logger';
import { PasswordResetConfirmSchema, PasswordResetRequestSchema } from '@/features/users/dtos/PasswordResetDto';
import { invalidLink } from '@/features/users/services/PasswordResetService';

/** Só o nome do erro: a mensagem pode citar o texto digitado, o endereço ou os argumentos da consulta. */
const logLateFailure = (error: unknown) =>
  logger.error('[password-reset] falha depois da resposta', {
    errorName: error instanceof Error ? error.name : typeof error,
  });

export const requestPasswordReset = async (req: Request, res: Response) => {
  try {
    const parsed = PasswordResetRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, error: parsed.error.flatten() });

    const { done } = await getFactory().getPasswordResetService().request(parsed.data.loginId, req.ip ?? '');
    done.catch(logLateFailure);
    return res.json({ success: true });
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const confirmPasswordReset = async (req: Request, res: Response) => {
  try {
    const parsed = PasswordResetConfirmSchema.safeParse(req.body);
    if (!parsed.success) {
      // Só o token fora do formato: responde como link que não vale, sem distinguir de vencido ou já usado.
      if (parsed.error.issues.every((issue) => issue.path[0] === 'token')) throw invalidLink();
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }

    await getFactory().getPasswordResetService().confirm(parsed.data.token, parsed.data.newPassword);
    return res.json({ success: true });
  } catch (error) {
    return handleApiError(error, res);
  }
};
