import type { PasswordResetToken, Prisma } from 'generated/prisma';
import prisma from '../../../lib/prisma';
import { digest } from '../../../lib/authDigest';
import type { IPasswordResetTokenRepository, NewPasswordResetToken } from './IPasswordResetTokenRepository';

/** Único lugar que transforma o segredo do link em resumo: daqui para o banco só o resumo passa. */
const hashOf = (secret: string): string => digest('password-reset-token', secret);

export class PasswordResetTokenRepository implements IPasswordResetTokenRepository {
  public async create({ secret, ...data }: NewPasswordResetToken, tx?: Prisma.TransactionClient): Promise<PasswordResetToken> {
    return (tx ?? prisma).passwordResetToken.create({ data: { ...data, tokenHash: hashOf(secret) } });
  }

  public async supersedeOpen(userId: string, now: Date, tx?: Prisma.TransactionClient): Promise<number> {
    const { count } = await (tx ?? prisma).passwordResetToken.updateMany({
      where: { userId, usedAt: null, supersededAt: null },
      data: { supersededAt: now },
    });
    return count;
  }

  public async consume(secret: string, now: Date, tx?: Prisma.TransactionClient): Promise<PasswordResetToken | null> {
    const [spent] = await (tx ?? prisma).passwordResetToken.updateManyAndReturn({
      where: { tokenHash: hashOf(secret), usedAt: null, supersededAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    return spent ?? null;
  }

  public async deleteExpired(expiredBefore: Date): Promise<number> {
    const { count } = await prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: expiredBefore } } });
    return count;
  }
}
