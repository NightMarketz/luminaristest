import { Prisma, type EmailMessage } from 'generated/prisma';
import prisma from '../../../lib/prisma';
import type { IEmailMessageRepository, NewEmailMessage } from './IEmailMessageRepository';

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
}
