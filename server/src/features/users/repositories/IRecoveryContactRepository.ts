import type { Prisma } from 'generated/prisma';
import type { IRecoveryContact } from '../models/RecoveryContact.model';

/** Acesso a `UserRecoveryContact` e ao histórico. Zero regra de negócio. */
export interface IRecoveryContactRepository {
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
  /**
   * Primeira escrita da operação: toca a linha (se existir) para a transação tomar o lock de escrita do SQLite antes de
   * ler. Devolve se a conta já tem telefone.
   */
  touch(userId: string, tx: Prisma.TransactionClient): Promise<boolean>;
  /** `null` = conta inexistente; `member` = funcionário de um tenant. */
  findAccountKind(userId: string, tx: Prisma.TransactionClient): Promise<'owner' | 'member' | null>;
  findByUserId(userId: string, tx?: Prisma.TransactionClient): Promise<IRecoveryContact | null>;
  create(userId: string, phone: string, tx: Prisma.TransactionClient): Promise<void>;
  updatePhone(userId: string, phone: string, tx: Prisma.TransactionClient): Promise<void>;
  addHistory(userId: string, phone: string, replacedAt: Date, tx: Prisma.TransactionClient): Promise<void>;
  /** Números trocados a partir de `since`, sem repetição. */
  findReplacedSince(userId: string, since: Date, tx?: Prisma.TransactionClient): Promise<string[]>;
  /** Quantas trocas (linhas de histórico, repetidas inclusive) desde `since`. */
  countReplacedSince(userId: string, since: Date, tx: Prisma.TransactionClient): Promise<number>;
  /** Apaga (de verdade) as linhas trocadas antes de `cutoff`; devolve quantas. */
  deleteReplacedBefore(cutoff: Date): Promise<number>;
}
