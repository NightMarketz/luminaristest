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

/**
 * Teto de `PLATFORM` numa janela móvel. `resetCap` é a parte que o link de senha pode usar; o aviso de telefone só usa
 * `platformCap - resetCap`, nunca menos que 1.
 */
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

/** O que o ciclo fechou sozinho, para o registro. */
export type ClosedMessage = { id: string; purpose: string };

export interface IEmailMessageRepository {
  /** Insere `QUEUED`. Devolve `null` quando a chave `(userId, idempotencyKey)` já existe: nada é gravado. */
  create(data: NewEmailMessage, tx?: Prisma.TransactionClient): Promise<EmailMessage | null>;
  findByKey(userId: string, idempotencyKey: string, tx?: Prisma.TransactionClient): Promise<EmailMessage | null>;
  findById(id: string): Promise<EmailMessage | null>;
  /** `QUEUED` vencida → `SENDING`, conferindo o teto na mesma instrução. `false`: não assumiu, e nada mudou. */
  claim(id: string, now: Date, quota: PlatformQuota): Promise<boolean>;
  /** `QUEUED` vencida → `FAILED`, sem corpo. `false` quando outro já a assumiu, fechou ou reagendou. */
  failIfDue(id: string, now: Date, failureType: string): Promise<boolean>;
  /** `QUEUED` vencida segue `QUEUED`, com o corpo, até `nextAttemptAt`. `false` nos mesmos casos do `failIfDue`. */
  postponeIfDue(id: string, now: Date, nextAttemptAt: Date, failureType: string): Promise<boolean>;
  /** Só grava sobre `SENDING`: linha que já virou `UNCERTAIN` não muda, nem volta à fila. */
  finish(id: string, outcome: DeliveryOutcome): Promise<void>;
  /** `SENDING` assumida antes de `claimedBefore` → `UNCERTAIN`, sem corpo. */
  markStaleSendingUncertain(claimedBefore: Date): Promise<ClosedMessage[]>;
  /** Transitória `QUEUED` criada antes de `createdBefore` → `FAILED` `transient_lost`. */
  failLostTransient(createdBefore: Date): Promise<ClosedMessage[]>;
  /** `QUEUED` não transitórias vencidas em `now`, da mais antiga para a mais nova. */
  listDue(now: Date, limit: number): Promise<EmailMessage[]>;
}
