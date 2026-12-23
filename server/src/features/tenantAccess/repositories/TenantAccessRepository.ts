import logger from '../../../lib/logger';
import prisma from '../../../lib/prisma';
import { accessFromMembership } from '../domain/memberAccess';
import type { ITenantAccessRepository, MemberAccessRecord } from './ITenantAccessRepository';

/** Repositório Prisma de `tenant_memberships` (leitura). O acesso nunca é cacheado: papel trocado vale na próxima leitura. */
export class TenantAccessRepository implements ITenantAccessRepository {
  public async findByMemberUserId(memberUserId: string): Promise<MemberAccessRecord | null> {
    const m = await prisma.tenantMembership.findUnique({
      where: { memberUserId },
      include: { roles: { include: { role: true } } },
    });
    if (!m) return null;
    return accessFromMembership(m, {
      onUnknownCapability: (capability, roleKey) =>
        logger.warn('tenant.access.unknown_capability', { capability, roleKey, tenantUserId: m.tenantUserId }),
    });
  }
}
