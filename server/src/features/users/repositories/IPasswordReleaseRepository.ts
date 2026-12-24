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
}
