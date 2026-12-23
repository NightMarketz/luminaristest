import { Prisma } from 'generated/prisma';
import prisma from '../../../lib/prisma';
import type { DismissedGrant, StoredTableGrant, TenantRoleRecord } from '../models/TenantRecords.model';
import { stringList, toRoleRecord, unitList } from './records';

type Tx = Prisma.TransactionClient;

/** Só membro ATIVO conta como "em uso": o vínculo de quem foi desligado não prende o papel. */
const withCount = { _count: { select: { members: { where: { membership: { status: 'ACTIVE' } } } } } } as const;

export interface RoleWrite {
  label: string;
  capabilities: readonly string[];
  tableGrants: StoredTableGrant[];
  dismissedGrants: DismissedGrant[];
}

const data = (w: RoleWrite) => ({
  label: w.label,
  capabilities: [...w.capabilities],
  tableGrants: w.tableGrants as unknown as Prisma.InputJsonValue,
  dismissedGrants: w.dismissedGrants as unknown as Prisma.InputJsonValue,
});

/** Todo `where` leva `tenantUserId` (I5). */
export class TenantRoleRepository {
  async listLive(tenantUserId: string, tx: Tx = prisma): Promise<TenantRoleRecord[]> {
    const rows = await tx.tenantRole.findMany({ where: { tenantUserId, deletedAt: null }, include: withCount, orderBy: { key: 'asc' } });
    return rows.map(toRoleRecord);
  }

  async findByKey(tenantUserId: string, key: string, tx: Tx = prisma): Promise<TenantRoleRecord | null> {
    const row = await tx.tenantRole.findUnique({ where: { tenantUserId_key: { tenantUserId, key } }, include: withCount });
    return row ? toRoleRecord(row) : null;
  }

  async create(tx: Tx, tenantUserId: string, key: string, w: RoleWrite): Promise<TenantRoleRecord> {
    return toRoleRecord(await tx.tenantRole.create({ data: { tenantUserId, key, ...data(w) } }));
  }

  /** Atualiza (e revive) só se a versão ainda for a lida; `false` = outra escrita chegou antes. */
  async update(tx: Tx, tenantUserId: string, id: string, version: number, w: RoleWrite): Promise<boolean> {
    const { count } = await tx.tenantRole.updateMany({
      where: { id, tenantUserId, version },
      data: { ...data(w), deletedAt: null, version: { increment: 1 } },
    });
    return count === 1;
  }

  /** Apaga (soft) e solta os vínculos de membros desligados. */
  async softDelete(tx: Tx, tenantUserId: string, id: string): Promise<void> {
    await tx.tenantMemberRole.deleteMany({ where: { roleId: id, role: { tenantUserId } } });
    await tx.tenantRole.updateMany({ where: { id, tenantUserId }, data: { deletedAt: new Date(), version: { increment: 1 } } });
  }

  /** Convites pendentes e não vencidos do tenant que citam o papel: o que cada um ainda vai conceder. */
  async listPendingInvitesCiting(tenantUserId: string, roleId: string, now: Date): Promise<{ roleIds: string[]; unitIds: string[] | null }[]> {
    const rows = await prisma.tenantInvite.findMany({
      where: { tenantUserId, status: 'PENDING', expiresAt: { gt: now } },
      select: { roleIds: true, unitIds: true },
    });
    return rows.map((r) => ({ roleIds: stringList(r.roleIds), unitIds: unitList(r.unitIds) })).filter((i) => i.roleIds.includes(roleId));
  }

  /** Dos ids pedidos, os que são tabela do tenant. */
  async findOwnedTableIds(tenantUserId: string, ids: string[]): Promise<string[]> {
    if (ids.length === 0) return [];
    const rows = await prisma.dynamicTable.findMany({ where: { userId: tenantUserId, id: { in: ids } }, select: { id: true } });
    return rows.map((r) => r.id);
  }
}
