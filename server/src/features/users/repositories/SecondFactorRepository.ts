import type { Prisma } from 'generated/prisma';
import prisma from '../../../lib/prisma';
import {
  NO_PENDING_RECOVERY,
  type IResetRequest,
  type ITrustedDevice,
  type IUserSecondFactor,
  type NewResetRequest,
  type PendingRecovery,
} from '../models/SecondFactor.model';
import type { ISecondFactorRepository, SealedTotpSecret } from './ISecondFactorRepository';

type Tx = Prisma.TransactionClient;

/** As colunas do tipo. O resumo da frase em uso e a contagem ficam no banco: quem os confere é o `UPDATE`. */
const FACTOR_COLUMNS = {
  id: true,
  userId: true,
  secret: true,
  keyVersion: true,
  enabledAt: true,
  lastCounter: true,
  failedSince: true,
  recoveryCreatedAt: true,
  pendingRecovery: true,
  pendingRecoveryKeyVersion: true,
  pendingRecoveryHash: true,
  pendingPositions: true,
  pendingRecoveryAt: true,
} as const satisfies Record<keyof IUserSecondFactor, true>;

export class SecondFactorRepository implements ISecondFactorRepository {
  public runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }

  public findActive(userId: string, tx?: Tx): Promise<IUserSecondFactor | null> {
    return (tx ?? prisma).userSecondFactor.findFirst({
      where: { userId, slot: 'active', deletedAt: null },
      select: FACTOR_COLUMNS,
    });
  }

  public async touchActive(userId: string, tx: Tx): Promise<void> {
    await tx.userSecondFactor.updateMany({ where: { userId, slot: 'active' }, data: { updatedAt: new Date() } });
  }

  public async createPending(
    data: { id: string; userId: string } & SealedTotpSecret & PendingRecovery,
    tx: Tx,
  ): Promise<void> {
    await tx.userSecondFactor.create({ data });
  }

  public replacePending(id: string, data: SealedTotpSecret & PendingRecovery, tx: Tx): Promise<boolean> {
    return this.changed(tx.userSecondFactor.updateMany({ where: { id, deletedAt: null, enabledAt: null }, data }));
  }

  public restartAttemptWindow(id: string, now: Date, cutoff: Date): Promise<boolean> {
    return this.changed(
      prisma.userSecondFactor.updateMany({
        where: { id, deletedAt: null, OR: [{ failedSince: null }, { failedSince: { lte: cutoff } }] },
        data: { failedCount: 1, failedSince: now },
      }),
    );
  }

  public addAttempt(id: string, max: number): Promise<boolean> {
    return this.changed(
      prisma.userSecondFactor.updateMany({
        where: { id, deletedAt: null, failedCount: { lt: max } },
        data: { failedCount: { increment: 1 } },
      }),
    );
  }

  public async resetAttempts(id: string, tx?: Tx): Promise<void> {
    await (tx ?? prisma).userSecondFactor.updateMany({ where: { id }, data: { failedCount: 0, failedSince: null } });
  }

  public async findFailedSince(id: string): Promise<Date | null> {
    const row = await prisma.userSecondFactor.findFirst({ where: { id, deletedAt: null }, select: { failedSince: true } });
    return row?.failedSince ?? null;
  }

  public consumeCounter(id: string, counter: number, tx: Tx): Promise<boolean> {
    return this.changed(
      tx.userSecondFactor.updateMany({
        where: { id, deletedAt: null, OR: [{ lastCounter: null }, { lastCounter: { lt: counter } }] },
        data: { lastCounter: counter },
      }),
    );
  }

  public async enable(id: string, data: { pendingHash: string; counter: number; now: Date }, tx: Tx): Promise<boolean> {
    return this.changed(
      tx.userSecondFactor.updateMany({
        where: { id, deletedAt: null, enabledAt: null, pendingRecoveryHash: data.pendingHash },
        data: {
          ...NO_PENDING_RECOVERY,
          enabledAt: data.now,
          lastCounter: data.counter,
          recoveryHash: data.pendingHash,
          recoveryCreatedAt: data.now,
        },
      }),
    );
  }

  public setPendingRecovery(id: string, data: PendingRecovery, tx: Tx): Promise<boolean> {
    return this.changed(
      tx.userSecondFactor.updateMany({ where: { id, deletedAt: null, enabledAt: { not: null } }, data }),
    );
  }

  public promotePendingRecovery(id: string, pendingHash: string, now: Date, tx: Tx): Promise<boolean> {
    return this.changed(
      tx.userSecondFactor.updateMany({
        where: { id, deletedAt: null, enabledAt: { not: null }, pendingRecoveryHash: pendingHash },
        data: { ...NO_PENDING_RECOVERY, recoveryHash: pendingHash, recoveryCreatedAt: now },
      }),
    );
  }

  public async clearPendingRecovery(id: string, pendingHash: string): Promise<void> {
    await prisma.userSecondFactor.updateMany({
      where: { id, pendingRecoveryHash: pendingHash },
      data: NO_PENDING_RECOVERY,
    });
  }

  public softDeleteEnabled(id: string, now: Date, tx: Tx, recoveryHash?: string): Promise<boolean> {
    return this.changed(
      tx.userSecondFactor.updateMany({
        where: { id, deletedAt: null, enabledAt: { not: null }, ...(recoveryHash !== undefined && { recoveryHash }) },
        data: {
          ...NO_PENDING_RECOVERY,
          slot: `deleted:${id}`,
          deletedAt: now,
          secret: new Uint8Array(0),
          recoveryHash: null,
        },
      }),
    );
  }

  public findOpenReset(userId: string, tx?: Tx): Promise<IResetRequest | null> {
    return (tx ?? prisma).secondFactorResetRequest.findFirst({ where: { userId, slot: 'open', status: 'PENDING' } });
  }

  public createReset(data: NewResetRequest, tx: Tx): Promise<IResetRequest> {
    return tx.secondFactorResetRequest.create({ data: { ...data, status: 'PENDING' } });
  }

  public findResetById(id: string, tx: Tx): Promise<IResetRequest | null> {
    return tx.secondFactorResetRequest.findUnique({ where: { id } });
  }

  public executeReset(id: string, closedBy: string, now: Date, tx: Tx): Promise<boolean> {
    return this.changed(
      tx.secondFactorResetRequest.updateMany({
        where: { id, status: 'PENDING', availableAt: { lte: now }, expiresAt: { gt: now } },
        data: { status: 'EXECUTED', slot: `closed:${id}`, closedAt: now, closedBy },
      }),
    );
  }

  public cancelReset(id: string, by: { closedBy: string; closeReason: string }, now: Date, tx: Tx): Promise<boolean> {
    return this.changed(
      tx.secondFactorResetRequest.updateMany({
        where: { id, status: 'PENDING', expiresAt: { gt: now } },
        data: { ...by, status: 'CANCELLED', slot: `closed:${id}`, closedAt: now },
      }),
    );
  }

  public expireReset(id: string, closedBy: string, now: Date, tx: Tx): Promise<boolean> {
    return this.changed(
      tx.secondFactorResetRequest.updateMany({
        where: { id, status: 'PENDING', expiresAt: { lte: now } },
        data: { status: 'EXPIRED', slot: `closed:${id}`, closedAt: now, closedBy },
      }),
    );
  }

  public createTrustedDevice(
    data: Pick<ITrustedDevice, 'userId' | 'keyHash' | 'label' | 'expiresAt'>,
    tx: Tx,
  ): Promise<ITrustedDevice> {
    return tx.userTrustedDevice.create({ data });
  }

  public findTrustedDevice(userId: string, keyHash: string, now: Date): Promise<ITrustedDevice | null> {
    return prisma.userTrustedDevice.findFirst({ where: { userId, keyHash, deletedAt: null, expiresAt: { gt: now } } });
  }

  public listTrustedDevices(userId: string, now: Date): Promise<ITrustedDevice[]> {
    return prisma.userTrustedDevice.findMany({
      where: { userId, deletedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
    });
  }

  public revokeTrustedDevice(userId: string, id: string, now: Date, tx: Tx): Promise<boolean> {
    return this.changed(
      tx.userTrustedDevice.updateMany({
        where: { id, userId, deletedAt: null, expiresAt: { gt: now } },
        data: { deletedAt: now },
      }),
    );
  }

  public async revokeTrustedDevices(userId: string, now: Date, tx: Tx): Promise<void> {
    await tx.userTrustedDevice.updateMany({ where: { userId, deletedAt: null }, data: { deletedAt: now } });
  }

  private async changed(write: PromiseLike<{ count: number }>): Promise<boolean> {
    return (await write).count > 0;
  }
}
