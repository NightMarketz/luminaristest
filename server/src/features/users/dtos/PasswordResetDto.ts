import { z } from 'zod';
import { PasswordSchema } from './UserDto';

/** Pedido do link, sem sessão. `loginId` é o usuário ou o e-mail; a resposta é a mesma exista a conta ou não. */
export const PasswordResetRequestSchema = z.object({ loginId: z.string().trim().min(1).max(254) }).strict();

/**
 * Troca da senha pelo link. O formato do `token` não é conferido aqui de propósito: token malformado tem de responder
 * `password_reset_invalid`, igual a vencido ou já usado, e não um erro de validação que os distinga.
 */
export const PasswordResetConfirmSchema = z
  .object({ token: z.string().min(1).max(100), newPassword: PasswordSchema })
  .strict();

/** Cancelar o pedido de liberação pela própria conta (item 41): quem é vem da sessão, nunca do corpo. */
export const PasswordReleaseCancelSchema = z.object({ currentPassword: z.string().min(1) }).strict();

/** Resposta única das duas rotas. */
export const PasswordResetOkSchema = z.object({ success: z.literal(true) }).strict();

export type PasswordResetRequestDto = z.infer<typeof PasswordResetRequestSchema>;
export type PasswordResetConfirmDto = z.infer<typeof PasswordResetConfirmSchema>;
