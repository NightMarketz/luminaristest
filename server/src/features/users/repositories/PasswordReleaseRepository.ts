import type { PasswordReleaseRequest, Prisma } from 'generated/prisma';
import prisma from '../../../lib/prisma';
import type { IPasswordReleaseRepository, NewPasswordRelease } from './IPasswordReleaseRepository';

/** Estados em que o pedido ainda vale: `RELEASED` segue aberto, porque a equipe pode emitir outro link. */
const OPEN = ['PENDING', 'RELEASED'];

export class PasswordReleaseRepository implements IPasswordReleaseRepository {
  public findOpen(userId: string, tx?: Prisma.TransactionClient): Promise<PasswordReleaseRequest | null> {
    return (tx ?? prisma).passwordReleaseRequest.findFirst({ where: { userId, slot: 'open', status: { in: OPEN } } });
  }

  public create(data: NewPasswordRelease, tx: Prisma.TransactionClient): Promise<PasswordReleaseRequest> {
    return tx.passwordReleaseRequest.create({ data: { ...data, status: 'PENDING' } });
  }
}
