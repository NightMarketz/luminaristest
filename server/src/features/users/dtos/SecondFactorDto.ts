/**
 * Contratos das rotas do segundo fator (BRIEF BE-INCR-SEGUNDO-FATOR-LOGIN, item 14).
 *
 * Nenhum body aceita id de conta: quem age é a sessão, e o `.strict()` recusa a chave a mais. O telefone entra como
 * texto; quem normaliza e recusa é o `RecoveryContactService` (400 `PHONE_INVALID`, em vez de `VALIDATION_ERROR`).
 */
import { z } from 'zod';
import { ConfirmWordsSchema, TotpCodeSchema } from '../models/SecondFactor.model';

const currentPassword = z.string().min(1).max(200);
const phone = z.string().min(1).max(32);
const phraseOnce = {
  recoveryPhrase: z.array(z.string()).length(12),
  confirmPositions: z.array(z.number().int()).length(3),
};

export const SecondFactorSetupSchema = z.object({ currentPassword, phone: phone.optional() }).strict();
export const SecondFactorConfirmSchema = z.object({ code: TotpCodeSchema, words: ConfirmWordsSchema }).strict();
export const SecondFactorDisableSchema = z.object({ currentPassword }).strict();
/** Cancelar o próprio pedido de liberação (item 49): o pedido é o da sessão; o id não vem do cliente. */
export const SecondFactorResetCancelSchema = z.object({ currentPassword }).strict();
export const RecoveryPhraseChangeSchema = z.object({ currentPassword, code: TotpCodeSchema }).strict();
export const RecoveryPhraseConfirmSchema = z.object({ words: ConfirmWordsSchema }).strict();
export const RecoveryPhoneSchema = z
  .object({ phone, code: TotpCodeSchema.optional(), currentPassword: currentPassword.optional() })
  .strict()
  .refine((d) => Boolean(d.code) !== Boolean(d.currentPassword), { message: 'code ou currentPassword, um só' });

/** Primeiro registro do telefone de quem já tem conta (BRIEF BE-INCR-RECUPERAR-SENHA, item 34). */
export const RecoveryPhoneFirstSchema = z.object({ phone, currentPassword }).strict();

/** `GET /api/auth/recovery-state` (item 33). Do número, só o final; `passwordRelease` é preenchido pelo PR-6. */
export const RecoveryStateSchema = z
  .object({
    phoneRequired: z.boolean(),
    phoneLast4: z.string().length(4).nullable(),
    passwordRelease: z.object({ requestedAt: z.string(), availableAt: z.string() }).strict().nullable(),
  })
  .strict();
export type RecoveryState = z.infer<typeof RecoveryStateSchema>;

/** Liberação da conta de um funcionário (item 25): o alvo vem do caminho; a prova é a senha de quem libera. */
export const SecondFactorResetSchema = z.object({ currentPassword }).strict();

/** Passo 2 do login (item 22): o desafio vem no cookie, nunca no corpo. */
export const LoginSecondFactorSchema = z
  .object({
    code: TotpCodeSchema.optional(),
    recoveryPhrase: z.string().min(1).max(400).optional(),
    rememberDevice: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Boolean(d.code) !== Boolean(d.recoveryPhrase), { message: 'code ou recoveryPhrase, um só' })
  // A frase desliga o fator e revoga os aparelhos: não há o que lembrar, e aceitar e ignorar esconderia isso.
  .refine((d) => !(d.recoveryPhrase && d.rememberDevice), { message: 'rememberDevice só vale com code' });
export const SecondFactorChallengeResponseSchema = z.object({ secondFactorRequired: z.literal(true) }).strict();
const sessionUser = z
  .object({
    id: z.string(),
    name: z.string(),
    username: z.string(),
    email: z.string(),
    role: z.string(),
    locale: z.string(),
    currency: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();
export const LoginSecondFactorResponseSchema = z
  .object({ user: sessionUser, secondFactorOffByRecovery: z.literal(true).optional() })
  .strict();

/** `GET /api/users/:id` (item 31): o campo só vem para quem pode liberar o fator de um funcionário. */
export const UserDetailResponseSchema = sessionUser.extend({ secondFactorResetAllowed: z.boolean().optional() });

// Respostas: o segredo e a frase só existem nas duas que os criam.
export const SecondFactorSetupResponseSchema = z
  .object({ secret: z.string(), otpauthUri: z.string(), ...phraseOnce })
  .strict();
export const SecondFactorConfirmResponseSchema = z.object({ enabledAt: z.string() }).strict();
export const RecoveryPhraseChangeResponseSchema = z.object(phraseOnce).strict();
export const TrustedDeviceListResponseSchema = z.array(
  z.object({ id: z.string(), label: z.string(), createdAt: z.string(), expiresAt: z.string(), current: z.boolean() }).strict(),
);
export const SecondFactorStatusSchema = z
  .object({
    enabled: z.boolean(),
    enabledAt: z.string().nullable(),
    recoveryPhraseCreatedAt: z.string().nullable(),
    setupPending: z.boolean(),
    phoneLast4: z.string().length(4).nullable(),
    resetRequest: z.object({ requestedAt: z.string(), availableAt: z.string() }).strict().nullable(),
  })
  .strict();
