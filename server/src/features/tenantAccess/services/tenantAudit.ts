import type { Prisma } from 'generated/prisma';
import type { TenantAuditPort } from '../ports/TenantAuditPort';
import { resolveAccountingScopeInternal } from '../../platform/public/resolveAccountingScopeInternal';

export type TenantAuditEvent =
  | 'tenant.role.upserted'
  | 'tenant.role.deleted'
  | 'tenant.invite.created'
  | 'tenant.invite.canceled'
  | 'tenant.member.joined'
  | 'tenant.member.updated'
  | 'tenant.member.revoked';

const TARGET: Record<string, string> = { role: 'TenantRole', invite: 'TenantInvite', member: 'TenantMembership' };

/**
 * Trilha do acesso (F-UT-8 a): cadeia do tenant, `unitId = '*'`, ator = a pessoa. O payload só leva ids, `key`,
 * capacidades e contagens (I9): nunca nome, e-mail, usuário nem texto livre.
 */
export function recordTenantEvent(
  audit: TenantAuditPort,
  tx: Prisma.TransactionClient,
  who: { tenantUserId: string; userId: string },
  eventType: TenantAuditEvent,
  targetId: string,
  payload: Record<string, string | number>,
): Promise<void> {
  return audit.append(
    tx,
    { ...resolveAccountingScopeInternal({ userId: who.tenantUserId }, '*'), actorUserId: who.userId },
    { actorUserId: who.userId, eventType, targetType: TARGET[eventType.split('.')[1]], targetId, payload },
  );
}
