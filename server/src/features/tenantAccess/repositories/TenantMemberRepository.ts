import { Prisma } from 'generated/prisma';
import prisma from '../../../lib/prisma';
import type { TenantMemberRecord } from '../models/TenantRecords.model';
import { unitList } from './records';

type Tx = Prisma.TransactionClient;

const include = { member: { select: { name: true, username: true } }, roles: { select: { roleId: true } } } as const;
type Row = Prisma.TenantMembershipGetPayload<{ include: typeof include }>;

const toRecord = (m: Row): TenantMemberRecord => ({
  id: m.id,
  tenantUserId: m.tenantUserId,
  memberUserId: m.memberUserId,
  name: m.member.name ?? '',
  username: m.member.username,
  status: m.status === 'ACTIVE' ? 'ACTIVE' : 'REVOKED',
  unitIds: unitList(m.unitIds),
  version: m.version,
  createdAt: m.createdAt,
  revokedAt: m.revokedAt,
  roleIds: m.roles.map((r) => r.roleId),
});

/** Única escrita de `tenant_memberships` e do `tokenVersion` de funcionário. */
export class TenantMemberRepository {
  runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }

  async list(tenantUserId: string): Promise<TenantMemberRecord[]> {
    const rows = await prisma.tenantMembership.findMany({ where: { tenantUserId }, include, orderBy: { createdAt: 'asc' } });
    return rows.map(toRecord);
  }

  async findById(tenantUserId: string, id: string, tx: Tx = prisma): Promise<TenantMemberRecord | null> {
    const row = await tx.tenantMembership.findFirst({ where: { id, tenantUserId }, include });
    return row ? toRecord(row) : null;
  }

  async findByMemberUserId(memberUserId: string, tx: Tx = prisma): Promise<TenantMemberRecord | null> {
    const row = await tx.tenantMembership.findUnique({ where: { memberUserId }, include });
    return row ? toRecord(row) : null;
  }

  countActive(tx: Tx, tenantUserId: string): Promise<number> {
    return tx.tenantMembership.count({ where: { tenantUserId, status: 'ACTIVE' } });
  }

  async create(
    tx: Tx,
    data: { tenantUserId: string; memberUserId: string; unitIds: string[] | null; invitedById: string; inviteId: string; roleIds: string[] },
  ): Promise<string> {
    const { roleIds, unitIds, ...rest } = data;
    const row = await tx.tenantMembership.create({
      data: {
        ...rest,
        status: 'ACTIVE',
        ...(unitIds ? { unitIds } : {}),
        roles: { create: roleIds.map((roleId) => ({ roleId, assignedById: data.invitedById })) },
      },
      select: { id: true },
    });
    return row.id;
  }

  /** `false` = a versão mudou ou o membro não está ativo. `unitIds` ausente não muda; `null` = todas. */
  async update(
    tx: Tx,
    tenantUserId: string,
    id: string,
    version: number,
    change: { unitIds?: string[] | null; roleIds?: string[]; assignedById: string },
  ): Promise<boolean> {
    const { count } = await tx.tenantMembership.updateMany({
      where: { id, tenantUserId, version, status: 'ACTIVE' },
      data: {
        version: { increment: 1 },
        ...(change.unitIds !== undefined ? { unitIds: change.unitIds === null ? Prisma.DbNull : change.unitIds } : {}),
      },
    });
    if (count !== 1) return false;
    if (change.roleIds) {
      await tx.tenantMemberRole.deleteMany({ where: { membershipId: id } });
      await tx.tenantMemberRole.createMany({
        data: change.roleIds.map((roleId) => ({ membershipId: id, roleId, assignedById: change.assignedById })),
      });
    }
    return true;
  }

  /** `REVOKED` + `tokenVersion` do membro +1 na mesma transação (F-UT-10 a). */
  async revoke(
    tx: Tx,
    m: TenantMemberRecord,
    version: number,
    by: { revokedById: string; revokeReason: string | null },
  ): Promise<boolean> {
    const { count } = await tx.tenantMembership.updateMany({
      where: { id: m.id, tenantUserId: m.tenantUserId, version, status: 'ACTIVE' },
      data: { status: 'REVOKED', revokedAt: new Date(), version: { increment: 1 }, ...by },
    });
    if (count !== 1) return false;
    await tx.user.update({ where: { id: m.memberUserId }, data: { tokenVersion: { increment: 1 } } });
    return true;
  }

  /** Moeda e idioma do dono: o membro nasce com eles (BRIEF §7). */
  findOwnerPreferences(tenantUserId: string): Promise<{ locale: string; currency: string } | null> {
    return prisma.user.findUnique({ where: { id: tenantUserId }, select: { locale: true, currency: true } });
  }
}
