import { Prisma, type EmailMessage } from 'generated/prisma';
import prisma from '../../../lib/prisma';
import type { ClosedMessage, DeliveryOutcome, IEmailMessageRepository, NewEmailMessage, PlatformQuota } from './IEmailMessageRepository';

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
    // O aviso de telefone só usa a sobra depois da parte do link. Piso de 1: com teto igual ou menor que a parte do link
    // a sobra seria zero ou negativa, e o aviso de segurança nunca sairia.
    const phoneNoticeCap = Math.max(1, platformCap - resetCap);
    const changed = await prisma.$executeRaw`
      UPDATE "email_messages"
         SET "status" = 'SENDING', "claimedAt" = ${now}, "updatedAt" = ${now}, "attempts" = "attempts" + 1
       WHERE "id" = ${id} AND "status" = 'QUEUED'
         AND ("nextAttemptAt" IS NULL OR "nextAttemptAt" <= ${now})
         AND ("sender" <> 'PLATFORM' OR (
           (SELECT COUNT(*) FROM "email_messages" AS o
             WHERE o."sender" = 'PLATFORM' AND o."claimedAt" > ${since} AND o."id" <> ${id}) < ${platformCap}
           AND ("purpose" <> 'PASSWORD_RESET' OR
             (SELECT COUNT(*) FROM "email_messages" AS r
               WHERE r."sender" = 'PLATFORM' AND r."claimedAt" > ${since} AND r."id" <> ${id}
                 AND r."purpose" = 'PASSWORD_RESET') < ${resetCap})
           AND ("purpose" <> 'RECOVERY_PHONE_NOTICE' OR
             (SELECT COUNT(*) FROM "email_messages" AS p
               WHERE p."sender" = 'PLATFORM' AND p."claimedAt" > ${since} AND p."id" <> ${id}
                 AND p."purpose" = 'RECOVERY_PHONE_NOTICE') < ${phoneNoticeCap})))`;
    return changed === 1;
  }

  public async failIfDue(id: string, now: Date, failureType: string): Promise<boolean> {
    const { count } = await prisma.emailMessage.updateMany({
      where: { id, status: 'QUEUED', OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }] },
      data: { status: 'FAILED', failureType, body: null },
    });
    return count === 1;
  }

  public async postponeIfDue(id: string, now: Date, nextAttemptAt: Date, failureType: string): Promise<boolean> {
    const { count } = await prisma.emailMessage.updateMany({
      where: { id, status: 'QUEUED', OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }] },
      data: { nextAttemptAt, failureType },
    });
    return count === 1;
  }

  public async finish(id: string, outcome: DeliveryOutcome): Promise<void> {
    await prisma.emailMessage.updateMany({
      where: { id, status: 'SENDING' },
      data: outcome.status === 'QUEUED' ? outcome : { ...outcome, nextAttemptAt: null, body: null },
    });
  }

  public async markStaleSendingUncertain(claimedBefore: Date): Promise<ClosedMessage[]> {
    return prisma.emailMessage.updateManyAndReturn({
      select: { id: true, purpose: true },
      where: { status: 'SENDING', claimedAt: { lt: claimedBefore } },
      data: { status: 'UNCERTAIN', nextAttemptAt: null, body: null },
    });
  }

  public async failLostTransient(createdBefore: Date): Promise<ClosedMessage[]> {
    return prisma.emailMessage.updateManyAndReturn({
      select: { id: true, purpose: true },
      where: { status: 'QUEUED', transient: true, createdAt: { lt: createdBefore } },
      data: { status: 'FAILED', failureType: 'transient_lost' },
    });
  }

  public async listDue(now: Date, limit: number): Promise<EmailMessage[]> {
    return prisma.emailMessage.findMany({
      where: { status: 'QUEUED', transient: false, OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }] },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }
}
