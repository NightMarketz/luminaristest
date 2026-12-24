import type { PasswordReleaseRequest, Prisma } from 'generated/prisma';
import prisma from '../../../lib/prisma';
import type { IPasswordReleaseRepository, NewPasswordRelease } from './IPasswordReleaseRepository';

/** Estados em que o pedido ainda vale: `RELEASED` segue aberto, porque a equipe pode emitir outro link. */
const OPEN = ['PENDING', 'RELEASED'];

export class PasswordReleaseRepository implements IPasswordReleaseRepository {
  public findOpen(userId: string, tx?: Prisma.TransactionClient): Promise<PasswordReleaseRequest | null> {
    return (tx ?? prisma).passwordReleaseRequest.findFirst({ where: { userId, slot: 'open', status: { in: OPEN } } });
  }

  public async lock(where: { userId: string } | { id: string }, tx: Prisma.TransactionClient): Promise<void> {
    await tx.passwordReleaseRequest.updateMany({ where, data: { linksIssued: { increment: 0 } } });
  }

  public findById(id: string, tx: Prisma.TransactionClient): Promise<PasswordReleaseRequest | null> {
    return tx.passwordReleaseRequest.findUnique({ where: { id } });
  }

  public async takeLink(id: string, maxLinks: number, now: Date, tx: Prisma.TransactionClient): Promise<boolean> {
    const { count } = await tx.passwordReleaseRequest.updateMany({
      where: {
        id,
        status: { in: OPEN },
        availableAt: { lte: now },
        expiresAt: { gt: now },
        linksIssued: { lt: maxLinks },
      },
      data: { status: 'RELEASED', linksIssued: { increment: 1 } },
    });
    return count === 1;
  }

  public countByUser(userId: string): Promise<number> {
    return prisma.passwordReleaseRequest.count({ where: { userId } });
  }

  public async expire(id: string, closedBy: string, now: Date, tx: Prisma.TransactionClient): Promise<boolean> {
    const { count } = await tx.passwordReleaseRequest.updateMany({
      where: { id, status: { in: OPEN }, expiresAt: { lte: now } },
      data: { status: 'EXPIRED', slot: `closed:${id}`, closedAt: now, closedBy, closeReason: 'EXPIRED' },
    });
    return count === 1;
  }

  public create(data: NewPasswordRelease, tx: Prisma.TransactionClient): Promise<PasswordReleaseRequest> {
    return tx.passwordReleaseRequest.create({ data: { ...data, status: 'PENDING' } });
  }

  public async cancel(
    id: string,
    closedBy: string,
    now: Date,
    tx: Prisma.TransactionClient,
    closeReason: string = closedBy,
  ): Promise<boolean> {
    const { count } = await tx.passwordReleaseRequest.updateMany({
      where: { id, status: { in: OPEN }, expiresAt: { gt: now } },
      data: { status: 'CANCELLED', slot: `closed:${id}`, closedAt: now, closedBy, closeReason },
    });
    return count === 1;
  }

  /** Sem olhar o vencimento: o link, que vale 1 h, já provou que o pedido estava de pé quando foi emitido. */
  public async markUsed(id: string, now: Date, tx: Prisma.TransactionClient): Promise<boolean> {
    const { count } = await tx.passwordReleaseRequest.updateMany({
      where: { id, status: 'RELEASED' },
      data: { status: 'USED', slot: `closed:${id}`, closedAt: now, closedBy: 'RESET', closeReason: 'RESET' },
    });
    return count === 1;
  }
}
