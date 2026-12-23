import type { z } from 'zod';
import { ConflictError, NotFoundError } from '../../../lib/errors';
import type { TenantAuditPort } from '../ports/TenantAuditPort';
import type { UserContext } from '../../../types/UserContext';
import type { MemberOut, RevokeMemberDto, TenantMeResponse, UpdateMemberDto } from '../dtos/TenantAccessDto';
import type { TenantMemberRecord, TenantRoleRecord } from '../models/TenantRecords.model';
import { CAPABILITIES } from '../models/TenantAccess.model';
import type { TenantAccessPolicy } from '../policies/TenantAccessPolicy';
import type { TenantUnitsPort } from '../ports/TenantUnitsPort';
import type { TenantMemberRepository } from '../repositories/TenantMemberRepository';
import type { TenantRoleRepository } from '../repositories/TenantRoleRepository';
import { pickRoles } from './assertRoles';
import { assertLiveUnits } from './assertUnits';
import { recordTenantEvent } from './tenantAudit';

const versionConflict = () => new ConflictError('O funcionário mudou; recarregue e tente de novo.', 'MEMBER_VERSION_CONFLICT');
const alreadyRevoked = () => new ConflictError('Funcionário já desligado.', 'MEMBER_ALREADY_REVOKED');

const toOut = (m: TenantMemberRecord, roles: TenantRoleRecord[]): z.infer<typeof MemberOut> => ({
  id: m.id,
  memberUserId: m.memberUserId,
  name: m.name,
  username: m.username,
  status: m.status,
  roleKeys: roles.filter((r) => m.roleIds.includes(r.id)).map((r) => r.key),
  unitIds: m.unitIds,
  joinedAt: m.createdAt.toISOString(),
  revokedAt: m.revokedAt?.toISOString() ?? null,
  version: m.version,
});

/** BRIEF itens 12, 13 e 16. */
export class TenantMemberService {
  constructor(
    private readonly members: TenantMemberRepository,
    private readonly roles: TenantRoleRepository,
    private readonly units: TenantUnitsPort,
    private readonly policy: TenantAccessPolicy,
    private readonly audit: TenantAuditPort,
  ) {}

  async list(ctx: UserContext) {
    this.policy.assertCanManage(ctx);
    const [rows, roles] = await Promise.all([this.members.list(ctx.tenantUserId), this.roles.listLive(ctx.tenantUserId)]);
    return rows.map((m) => toOut(m, roles));
  }

  async update(ctx: UserContext, id: string, input: z.infer<typeof UpdateMemberDto>) {
    const { member, live } = await this.load(ctx, id);
    const roles = input.roleIds ? pickRoles(live, input.roleIds) : undefined;
    if (roles) this.policy.assertCanGrant(ctx, roles);
    if (input.unitIds !== undefined) {
      await assertLiveUnits(this.units, ctx.tenantUserId, input.unitIds);
      this.policy.assertUnits(ctx, input.unitIds);
    }
    return this.members.runTransaction(async (tx) => {
      const change = { unitIds: input.unitIds, roleIds: roles?.map((r) => r.id), assignedById: ctx.userId };
      if (!(await this.members.update(tx, ctx.tenantUserId, id, input.version, change))) throw versionConflict();
      const saved = (await this.members.findById(ctx.tenantUserId, member.id, tx))!;
      await recordTenantEvent(this.audit, tx, ctx, 'tenant.member.updated', id, {
        roleIds: saved.roleIds.join(','),
        unitCount: saved.unitIds?.length ?? 'all',
        version: saved.version,
      });
      return toOut(saved, live);
    });
  }

  /** Desligar (F-UT-10 a): o `User` fica, para a trilha; a sessão cai na próxima requisição. */
  async revoke(ctx: UserContext, id: string, input: z.infer<typeof RevokeMemberDto>): Promise<void> {
    const { member } = await this.load(ctx, id);
    await this.members.runTransaction(async (tx) => {
      const by = { revokedById: ctx.userId, revokeReason: input.reason ?? null };
      if (!(await this.members.revoke(tx, member, input.version, by))) throw versionConflict();
      // O motivo é texto livre: fica no vínculo, não entra na trilha.
      await recordTenantEvent(this.audit, tx, ctx, 'tenant.member.revoked', id, { memberUserId: member.memberUserId });
    });
  }

  /** `GET /api/tenant/me`: o FE monta menu e botões só por isto. O dono recebe o catálogo inteiro. */
  async me(ctx: UserContext): Promise<z.infer<typeof TenantMeResponse>> {
    const { access } = ctx;
    if (access === null) {
      return { actorKind: 'OWNER', roleKeys: [], capabilities: [...CAPABILITIES], tableGrants: [], unitIds: null };
    }
    return {
      actorKind: 'MEMBER',
      roleKeys: [...access.roleKeys],
      capabilities: [...access.capabilities],
      tableGrants: [...access.tableGrants].map(([tableId, level]) => ({ tableId, access: level })),
      unitIds: access.unitIds === null ? null : [...access.unitIds],
    };
  }

  private async load(ctx: UserContext, id: string) {
    this.policy.assertCanManage(ctx);
    const member = await this.members.findById(ctx.tenantUserId, id);
    if (!member) throw new NotFoundError('Funcionário não encontrado.');
    const live = await this.roles.listLive(ctx.tenantUserId);
    this.policy.assertCanTouchMember(ctx, { ...member, roles: live.filter((r) => member.roleIds.includes(r.id)) });
    if (member.status !== 'ACTIVE') throw alreadyRevoked();
    return { member, live };
  }
}
