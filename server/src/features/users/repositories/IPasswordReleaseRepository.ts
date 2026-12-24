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
> & {
  /** O comando deriva o id antes de avisar: é a chave do aviso. */
  id?: string;
};

export interface IPasswordReleaseRepository {
  /** O pedido que ocupa a vaga da conta, vencido ou não. */
  findOpen(userId: string, tx?: Prisma.TransactionClient): Promise<PasswordReleaseRequest | null>;
  /** Primeira escrita de quem vai ler e decidir: toma o lock do banco sem mudar nada. */
  lock(where: { userId: string } | { id: string }, tx: Prisma.TransactionClient): Promise<void>;
  /** Quantos pedidos a conta já teve, abertos ou fechados. */
  countByUser(userId: string): Promise<number>;
  /** Tira da vaga o pedido vencido; devolve se alterou. */
  expire(id: string, closedBy: string, now: Date, tx: Prisma.TransactionClient): Promise<boolean>;
  create(data: NewPasswordRelease, tx: Prisma.TransactionClient): Promise<PasswordReleaseRequest>;
  /** Sai de aberto para `CANCELLED` só se ainda estiver aberto e não vencido; devolve se alterou. */
  cancel(id: string, closedBy: string, now: Date, tx: Prisma.TransactionClient, closeReason?: string): Promise<boolean>;
  /** O link do pedido foi usado: sai de `RELEASED` para `USED`; devolve se alterou. */
  markUsed(id: string, now: Date, tx: Prisma.TransactionClient): Promise<boolean>;
}
