import { AppError, ForbiddenError } from '../../../lib/errors';
import { can, canGrant } from '../domain/access';
import type { Capability, GrantAccess, TenantAccess } from '../models/TenantAccess.model';

/** Quem pede: a pessoa e o acesso dela (`null` = dono do tenant). */
export interface Granter {
  userId: string;
  access: TenantAccess | null;
}

export interface GrantedRole {
  capabilities: readonly Capability[];
  tableGrants: readonly { tableId: string; access: GrantAccess }[];
}

const escalation = (detail: string): AppError =>
  new AppError(`Concessão acima do seu próprio acesso (${detail}).`, 403, 'GRANT_ESCALATION');

/** BRIEF item 13: o dono pode tudo; funcionário com `members.manage` só dentro do próprio acesso (I6, F-UT-12 b). */
export class TenantAccessPolicy {
  assertCanManage({ access }: Granter): void {
    if (!can(access, 'members.manage')) throw new ForbiddenError('Sem permissão para gerenciar a equipe.');
  }

  /** O que se pretende conceder ou retirar. Papel com `members.manage` é só do dono. */
  assertCanGrant({ access }: Granter, roles: readonly GrantedRole[]): void {
    if (access === null) return;
    for (const role of roles) {
      if (role.capabilities.includes('members.manage')) throw escalation('capability:members.manage');
      const verdict = canGrant(access, role);
      if (!verdict.ok) throw escalation(verdict.detail);
    }
  }

  assertUnits({ access }: Granter, unitIds: readonly string[] | null): void {
    if (access === null || access.unitIds === null) return;
    const own = access.unitIds;
    if (unitIds === null || unitIds.some((u) => !own.includes(u))) throw escalation('units');
  }

  /** Mexer num membro: nunca em si mesmo, em outro gerente, ou em quem tem mais que o gerente. */
  assertCanTouchMember(
    granter: Granter,
    member: { memberUserId: string; unitIds: readonly string[] | null; roles: readonly GrantedRole[] },
  ): void {
    if (granter.access === null) return;
    if (member.memberUserId === granter.userId) throw escalation('self');
    this.assertCanGrant(granter, member.roles);
    this.assertUnits(granter, member.unitIds);
  }
}
