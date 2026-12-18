import logger from '../../../lib/logger';
import prisma from '../../../lib/prisma';
import { mergeAccess } from '../domain/access';
import type { ITenantAccessRepository, MemberAccessRecord } from './ITenantAccessRepository';

/** Repositório Prisma de `tenant_memberships` (leitura). O acesso nunca é cacheado: papel trocado vale na próxima leitura. */
export class TenantAccessRepository implements ITenantAccessRepository {
  public async findByMemberUserId(memberUserId: string): Promise<MemberAccessRecord | null> {
    const m = await prisma.tenantMembership.findUnique({
      where: { memberUserId },
      include: { roles: { include: { role: true } } },
    });
    if (!m) return null;

    const status = m.status === 'ACTIVE' ? 'ACTIVE' : 'REVOKED'; // valor desconhecido nunca vale como ativo
    const roles =
      status === 'ACTIVE'
        ? m.roles.map((r) => r.role).filter((r) => r.deletedAt === null && r.tenantUserId === m.tenantUserId)
        : [];
    const access = mergeAccess(roles, { id: m.id, unitIds: m.unitIds }, {
      onUnknownCapability: (capability, roleKey) =>
        logger.warn('tenant.access.unknown_capability', { capability, roleKey, tenantUserId: m.tenantUserId }),
    });
    return { membershipId: m.id, tenantUserId: m.tenantUserId, status, access };
  }
}
