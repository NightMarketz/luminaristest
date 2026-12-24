import type { Prisma } from 'generated/prisma';
import prisma from '../../../lib/prisma';
import type { IRecoveryContact } from '../models/RecoveryContact.model';
import type { IRecoveryContactRepository } from './IRecoveryContactRepository';

export class RecoveryContactRepository implements IRecoveryContactRepository {
  public runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }

  public async touch(userId: string, tx: Prisma.TransactionClient): Promise<boolean> {
    const result = await tx.userRecoveryContact.updateMany({ where: { userId }, data: { updatedAt: new Date() } });
    return result.count > 0;
  }

  public async findAccountKind(userId: string, tx: Prisma.TransactionClient): Promise<'owner' | 'member' | null> {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { tenantMembership: { select: { id: true } } },
    });
    if (!user) return null;
    return user.tenantMembership ? 'member' : 'owner';
  }

  public findByUserId(userId: string, tx?: Prisma.TransactionClient): Promise<IRecoveryContact | null> {
    return (tx ?? prisma).userRecoveryContact.findUnique({ where: { userId } });
  }

  public async create(userId: string, phone: string, tx: Prisma.TransactionClient): Promise<void> {
    await tx.userRecoveryContact.create({ data: { userId, phone } });
  }

  public async updatePhone(userId: string, phone: string, tx: Prisma.TransactionClient): Promise<void> {
    await tx.userRecoveryContact.update({ where: { userId }, data: { phone } });
  }

  public async addHistory(userId: string, phone: string, replacedAt: Date, tx: Prisma.TransactionClient): Promise<void> {
    await tx.userRecoveryPhoneHistory.create({ data: { userId, phone, replacedAt } });
  }

  public async findReplacedSince(userId: string, since: Date, tx?: Prisma.TransactionClient): Promise<string[]> {
    const rows = await (tx ?? prisma).userRecoveryPhoneHistory.findMany({
      where: { userId, replacedAt: { gte: since } },
      distinct: ['phone'],
      select: { phone: true },
    });
    return rows.map((r) => r.phone);
  }

  public countReplacedSince(userId: string, since: Date, tx: Prisma.TransactionClient): Promise<number> {
    return tx.userRecoveryPhoneHistory.count({ where: { userId, replacedAt: { gt: since } } });
  }

  public async deleteReplacedBefore(cutoff: Date): Promise<number> {
    const result = await prisma.userRecoveryPhoneHistory.deleteMany({ where: { replacedAt: { lt: cutoff } } });
    return result.count;
  }
}
