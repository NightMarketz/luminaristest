import { z } from 'zod';

/**
 * Contrato da porta única de e-mail (BE-INCR-RECUPERAR-SENHA, item 1; PRE-ADR-ENTREGA).
 *
 * Cada finalidade sai por um remetente só: `PLATFORM` é a caixa da Luminaris (acesso à conta), `TENANT` é a caixa do
 * próprio cliente. Finalidade nova entra nesta tabela; o teste de inventário reprova a que ficar sem remetente.
 */
export const EMAIL_PURPOSE_SENDER = {
  PASSWORD_RESET: 'PLATFORM',
  PASSWORD_CHANGED_NOTICE: 'PLATFORM',
  SECOND_FACTOR_RESET_NOTICE: 'PLATFORM',
  PASSWORD_RELEASE_NOTICE: 'PLATFORM',
  RECOVERY_PHONE_NOTICE: 'PLATFORM',
  COLLECTION_STEP: 'TENANT',
  REPORT_SUBSCRIPTION: 'TENANT',
  DATA_ALERT: 'TENANT',
  MAILBOX_TEST: 'TENANT',
} as const satisfies Record<string, 'TENANT' | 'PLATFORM'>;

export type EmailPurpose = keyof typeof EMAIL_PURPOSE_SENDER;

const EMAIL_PURPOSES = Object.keys(EMAIL_PURPOSE_SENDER) as [EmailPurpose, ...EmailPurpose[]];

export const SendEmailRequestSchema = z
  .object({
    sender: z.enum(['TENANT', 'PLATFORM']),
    purpose: z.enum(EMAIL_PURPOSES),
    idempotencyKey: z.string().min(8).max(200),
    to: z.array(z.string().email()).min(1).max(20),
    templateKey: z.string().min(1).max(80),
    locale: z.enum(['pt', 'en']),
    vars: z.record(z.string(), z.union([z.string(), z.number()])),
    attachmentJobIds: z.array(z.string()).max(3).default([]),
    /** A quem a mensagem se refere, para o histórico do contato. Nunca o endereço. */
    contactRef: z.object({ kind: z.string().max(40), id: z.string() }).strict().optional(),
  })
  .strict()
  .refine((d) => EMAIL_PURPOSE_SENDER[d.purpose] === d.sender, {
    message: 'Remetente não corresponde à finalidade do e-mail.',
    path: ['sender'],
  });

export const SendEmailResultSchema = z
  .object({
    messageId: z.string(),
    status: z.enum(['QUEUED', 'SENT', 'FAILED', 'UNCERTAIN', 'DUPLICATE']),
  })
  .strict();

export type SendEmailRequest = z.infer<typeof SendEmailRequestSchema>;
export type SendEmailResult = z.infer<typeof SendEmailResultSchema>;
