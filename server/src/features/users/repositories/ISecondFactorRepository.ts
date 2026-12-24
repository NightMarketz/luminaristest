import type { Prisma } from 'generated/prisma';
import type { IResetRequest, ITrustedDevice, IUserSecondFactor, NewResetRequest, PendingRecovery } from '../models/SecondFactor.model';

type Tx = Prisma.TransactionClient;
export type SealedTotpSecret = { secret: Uint8Array<ArrayBuffer>; keyVersion: number };

/**
 * Acesso a `UserSecondFactor`. Zero regra de negócio. Toda transição é um `UPDATE` condicional sobre a linha viva e
 * devolve se alterou: é o que decide entre duas chamadas simultâneas.
 */
export interface ISecondFactorRepository {
  runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  /** A linha viva (ligada ou pendente) da conta. */
  findActive(userId: string, tx?: Tx): Promise<IUserSecondFactor | null>;
  /** Primeira escrita da transação: toma o lock de escrita do SQLite antes de ler. */
  touchActive(userId: string, tx: Tx): Promise<void>;
  createPending(data: { id: string; userId: string } & SealedTotpSecret & PendingRecovery, tx: Tx): Promise<void>;
  /** Troca o segredo e a frase pendentes; não mexe na contagem. `false` = já não está pendente. */
  replacePending(id: string, data: SealedTotpSecret & PendingRecovery, tx: Tx): Promise<boolean>;

  /** Abre uma janela nova com a primeira tentativa, se não há janela ou a anterior começou até `cutoff`. */
  restartAttemptWindow(id: string, now: Date, cutoff: Date): Promise<boolean>;
  /** Conta mais uma tentativa enquanto houver menos de `max`. */
  addAttempt(id: string, max: number): Promise<boolean>;
  resetAttempts(id: string, tx?: Tx): Promise<void>;
  findFailedSince(id: string): Promise<Date | null>;

  /** Grava o contador aceito se for maior que o último (anti-reuso). */
  consumeCounter(id: string, counter: number, tx: Tx): Promise<boolean>;
  /** Liga o fator a partir da frase pendente `pendingHash`, apagando a cifra dela. */
  enable(id: string, data: { pendingHash: string; counter: number; now: Date }, tx: Tx): Promise<boolean>;
  setPendingRecovery(id: string, data: PendingRecovery, tx: Tx): Promise<boolean>;
  /** A frase pendente passa a valer. */
  promotePendingRecovery(id: string, pendingHash: string, now: Date, tx: Tx): Promise<boolean>;
  clearPendingRecovery(id: string, pendingHash: string): Promise<void>;
  /**
   * Soft-delete (rename-on-delete) apagando segredo e resumo. Só de fator ligado. Com `recoveryHash`, só se for o
   * resumo da frase em uso: é o que decide entre duas chamadas com a mesma frase.
   */
  softDeleteEnabled(id: string, now: Date, tx: Tx, recoveryHash?: string): Promise<boolean>;

  // Pedido de liberação (`SecondFactorResetRequest`). Toda transição sai de `PENDING` e devolve se alterou.
  /** O pedido que ocupa a vaga da conta, vencido ou não. */
  findOpenReset(userId: string, tx?: Tx): Promise<IResetRequest | null>;
  createReset(data: NewResetRequest, tx: Tx): Promise<IResetRequest>;
  findResetById(id: string, tx: Tx): Promise<IResetRequest | null>;
  /** `PENDING → EXECUTED`, só entre `availableAt` e `expiresAt`: é a única porta para desligar o fator pelo pedido. */
  executeReset(id: string, closedBy: string, now: Date, tx: Tx): Promise<boolean>;
  /** `PENDING → CANCELLED`, só antes de vencer. */
  cancelReset(id: string, by: { closedBy: string; closeReason: string }, now: Date, tx: Tx): Promise<boolean>;
  /** `PENDING → EXPIRED`, só se venceu até `now`. */
  expireReset(id: string, closedBy: string, now: Date, tx: Tx): Promise<boolean>;

  // Aparelho lembrado (`UserTrustedDevice`, PR-6).
  createTrustedDevice(data: Pick<ITrustedDevice, 'userId' | 'keyHash' | 'label' | 'expiresAt'>, tx: Tx): Promise<ITrustedDevice>;
  /** Só o aparelho vivo DESTA conta: não revogado nem vencido até `now`. */
  findTrustedDevice(userId: string, keyHash: string, now: Date): Promise<ITrustedDevice | null>;
  /** Os vivos da conta, o mais novo primeiro. */
  listTrustedDevices(userId: string, now: Date): Promise<ITrustedDevice[]>;
  /** `false`: não é um aparelho vivo desta conta. */
  revokeTrustedDevice(userId: string, id: string, now: Date, tx: Tx): Promise<boolean>;
  /** Revogar TODOS: a única forma, sempre na transação de quem chama (senha trocada, fator desligado, liberação). */
  revokeTrustedDevices(userId: string, now: Date, tx: Tx): Promise<void>;
}
