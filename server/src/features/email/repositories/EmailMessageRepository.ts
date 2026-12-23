import { Prisma, type EmailMessage } from 'generated/prisma';
import prisma from '../../../lib/prisma';
import type { DeliveryOutcome, IEmailMessageRepository, NewEmailMessage, PlatformQuota } from './IEmailMessageRepository';

/** Único lugar com `prisma.emailMessage.*` e com o SQL da tabela `email_messages`. */
export class EmailMessageRepository implements IEmailMessageRepository {
  public async create(data: NewEmailMessage, tx?: Prisma.TransactionClient): Promise<EmailMessage | null> {
    try {
      return await (tx ?? prisma).emailMessage.create({ data: { ...data, status: 'QUEUED' } });
    } catch (error) {
      // No SQLite a violação desfaz só a instrução: a transação do chamador segue viva.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return null;
      throw error;
    }
  }

  public async findByKey(
    userId: string,
    idempotencyKey: string,
    tx?: Prisma.TransactionClient,
  ): Promise<EmailMessage | null> {
    return (tx ?? prisma).emailMessage.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey } },
    });
  }

  public async findById(id: string): Promise<EmailMessage | null> {
    return prisma.emailMessage.findUnique({ where: { id } });
  }

  /**
   * Um `UPDATE` só: o SQLite tem um escritor por vez, então a contagem do teto e a mudança de estado não se separam.
   * A própria linha fica fora da contagem, para a nova tentativa não gastar uma vaga a mais.
   */
  public async claim(id: string, now: Date, { since, platformCap, resetCap }: PlatformQuota): Promise<boolean> {
    const changed = await prisma.$executeRaw`
      UPDATE "email_messages"
         SET "status" = 'SENDING', "claimedAt" = ${now}, "updatedAt" = ${now}, "attempts" = "attempts" + 1
       WHERE "id" = ${id} AND "status" = 'QUEUED'
         AND ("sender" <> 'PLATFORM' OR (
           (SELECT COUNT(*) FROM "email_messages" AS o
             WHERE o."sender" = 'PLATFORM' AND o."claimedAt" > ${since} AND o."id" <> ${id}) < ${platformCap}
           AND ("purpose" <> 'PASSWORD_RESET' OR
             (SELECT COUNT(*) FROM "email_messages" AS r
               WHERE r."sender" = 'PLATFORM' AND r."claimedAt" > ${since} AND r."id" <> ${id}
                 AND r."purpose" = 'PASSWORD_RESET') < ${resetCap})))`;
    return changed === 1;
  }

  public async failIfQueued(id: string, failureType: string): Promise<boolean> {
    const { count } = await prisma.emailMessage.updateMany({
      where: { id, status: 'QUEUED' },
      data: { status: 'FAILED', failureType, body: null },
    });
    return count === 1;
  }

  public async finish(id: string, outcome: DeliveryOutcome): Promise<void> {
    await prisma.emailMessage.updateMany({
      where: { id, status: 'SENDING' },
      data: outcome.status === 'QUEUED' ? outcome : { ...outcome, nextAttemptAt: null, body: null },
    });
  }
}
