import type { Prisma, TenantInvite } from 'generated/prisma';
import prisma from '../../../lib/prisma';
import type { TenantInviteRecord } from '../models/TenantRecords.model';
import { stringList, unitList } from './records';

type Tx = Prisma.TransactionClient;

const toRecord = (i: TenantInvite): TenantInviteRecord => ({
  id: i.id,
  tenantUserId: i.tenantUserId,
  roleIds: stringList(i.roleIds),
  unitIds: unitList(i.unitIds),
  label: i.label,
  status: i.status,
  expiresAt: i.expiresAt,
  createdById: i.createdById,
});

export class TenantInviteRepository {
  async create(
    tx: Tx,
    data: { tenantUserId: string; tokenHash: string; roleIds: string[]; unitIds: string[] | null; label: string | null; expiresAt: Date; createdById: string },
  ): Promise<TenantInviteRecord> {
    const { unitIds, ...rest } = data;
    return toRecord(await tx.tenantInvite.create({ data: { ...rest, ...(unitIds ? { unitIds } : {}), status: 'PENDING' } }));
  }

  async list(tenantUserId: string): Promise<TenantInviteRecord[]> {
    const rows = await prisma.tenantInvite.findMany({ where: { tenantUserId }, orderBy: { createdAt: 'desc' }, take: 200 });
    return rows.map(toRecord);
  }

  async findById(tenantUserId: string, id: string): Promise<TenantInviteRecord | null> {
    const row = await prisma.tenantInvite.findFirst({ where: { id, tenantUserId } });
    return row ? toRecord(row) : null;
  }

  async findByTokenHash(tokenHash: string): Promise<TenantInviteRecord | null> {
    const row = await prisma.tenantInvite.findUnique({ where: { tokenHash } });
    return row ? toRecord(row) : null;
  }

  countPending(tx: Tx, tenantUserId: string, now: Date): Promise<number> {
    return tx.tenantInvite.count({ where: { tenantUserId, status: 'PENDING', expiresAt: { gt: now } } });
  }

  async cancel(tx: Tx, tenantUserId: string, id: string, canceledById: string): Promise<boolean> {
    const { count } = await tx.tenantInvite.updateMany({
      where: { id, tenantUserId, status: 'PENDING' },
      data: { status: 'CANCELED', canceledById },
    });
    return count === 1;
  }

  /** Transição única `PENDING → ACCEPTED`: quem perde a corrida recebe `false`. */
  async claim(tx: Tx, id: string, now: Date): Promise<boolean> {
    const { count } = await tx.tenantInvite.updateMany({
      where: { id, status: 'PENDING', expiresAt: { gt: now } },
      data: { status: 'ACCEPTED', acceptedAt: now },
    });
    return count === 1;
  }

  async setAcceptedBy(tx: Tx, id: string, memberUserId: string): Promise<void> {
    await tx.tenantInvite.update({ where: { id }, data: { acceptedMemberUserId: memberUserId } });
  }
}
