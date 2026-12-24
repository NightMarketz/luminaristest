import type { PasswordReleaseRequest, Prisma } from 'generated/prisma';

export type NewPasswordRelease = Pick<
  PasswordReleaseRequest,
  | 'userId'
  | 'requestedBy'
  | 'verifiedBy'
  | 'documentType'
  | 'checks'
  | 'accountMark'
  | 'createdAt'
  | 'availableAt'
  | 'expiresAt'
>;

export interface IPasswordReleaseRepository {
  /** O pedido que ocupa a vaga da conta, vencido ou não. */
  findOpen(userId: string, tx?: Prisma.TransactionClient): Promise<PasswordReleaseRequest | null>;
  create(data: NewPasswordRelease, tx: Prisma.TransactionClient): Promise<PasswordReleaseRequest>;
  /** Sai de aberto para `CANCELLED` só se ainda estiver aberto e não vencido; devolve se alterou. */
  cancel(id: string, closedBy: string, now: Date, tx: Prisma.TransactionClient): Promise<boolean>;
  /** O link do pedido foi usado: sai de `RELEASED` para `USED`; devolve se alterou. */
  markUsed(id: string, now: Date, tx: Prisma.TransactionClient): Promise<boolean>;
}
