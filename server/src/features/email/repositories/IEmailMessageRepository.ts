import type { EmailMessage, Prisma } from 'generated/prisma';

export interface NewEmailMessage {
  userId: string;
  sender: string;
  purpose: string;
  idempotencyKey: string;
  recipients: string;
  templateKey: string;
  locale: string;
  transient: boolean;
  body: string | null;
  contactRefKind: string | null;
  contactRefId: string | null;
  requestedBy: string;
}

export interface IEmailMessageRepository {
  /** Insere `QUEUED`. Devolve `null` quando a chave `(userId, idempotencyKey)` já existe: nada é gravado. */
  create(data: NewEmailMessage, tx?: Prisma.TransactionClient): Promise<EmailMessage | null>;
  findByKey(userId: string, idempotencyKey: string, tx?: Prisma.TransactionClient): Promise<EmailMessage | null>;
  findById(id: string): Promise<EmailMessage | null>;
}
