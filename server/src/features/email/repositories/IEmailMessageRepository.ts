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

/** Teto de `PLATFORM` numa janela móvel. `resetCap` é a parte que o link de senha pode usar. */
export interface PlatformQuota {
  since: Date;
  platformCap: number;
  resetCap: number;
}

/** Desfecho de um envio assumido. O corpo é apagado em todo estado final. */
export type DeliveryOutcome =
  | { status: 'SENT'; providerMessageId: string }
  | { status: 'QUEUED'; failureType: string; nextAttemptAt: Date }
  | { status: 'FAILED'; failureType: string }
  | { status: 'UNCERTAIN' };

export interface IEmailMessageRepository {
  /** Insere `QUEUED`. Devolve `null` quando a chave `(userId, idempotencyKey)` já existe: nada é gravado. */
  create(data: NewEmailMessage, tx?: Prisma.TransactionClient): Promise<EmailMessage | null>;
  findByKey(userId: string, idempotencyKey: string, tx?: Prisma.TransactionClient): Promise<EmailMessage | null>;
  findById(id: string): Promise<EmailMessage | null>;
  /** `QUEUED` → `SENDING`, conferindo o teto na mesma instrução. `false`: não assumiu, e nada mudou. */
  claim(id: string, now: Date, quota: PlatformQuota): Promise<boolean>;
  /** `QUEUED` → `FAILED`, sem corpo. `false` quando a linha já não está `QUEUED`. */
  failIfQueued(id: string, failureType: string): Promise<boolean>;
  /** Só grava sobre `SENDING`: linha que já virou `UNCERTAIN` não muda, nem volta à fila. */
  finish(id: string, outcome: DeliveryOutcome): Promise<void>;
}
