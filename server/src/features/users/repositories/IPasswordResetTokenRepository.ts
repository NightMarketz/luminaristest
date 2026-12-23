import type { PasswordResetToken, Prisma } from 'generated/prisma';

export interface NewPasswordResetToken {
  userId: string;
  /** Segredo em claro. O repositório grava só o resumo dele. */
  secret: string;
  origin: 'EMAIL' | 'TEAM' | 'OWNER';
  accountMark: string;
  expiresAt: Date;
  releaseRequestId?: string;
}

export interface IPasswordResetTokenRepository {
  create(data: NewPasswordResetToken, tx?: Prisma.TransactionClient): Promise<PasswordResetToken>;
  /** Anula os links ainda abertos da conta. Devolve quantos. */
  supersedeOpen(userId: string, now: Date, tx?: Prisma.TransactionClient): Promise<number>;
  /** Gasta o link numa escrita só. `null`: inexistente, usado, anulado ou vencido, sem distinção. */
  consume(secret: string, now: Date, tx?: Prisma.TransactionClient): Promise<PasswordResetToken | null>;
  deleteExpired(expiredBefore: Date): Promise<number>;
}
