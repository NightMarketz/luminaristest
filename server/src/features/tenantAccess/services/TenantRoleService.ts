import type { z } from 'zod';
import { AppError, ConflictError, NotFoundError, ValidationError } from '../../../lib/errors';
import type { TenantAuditPort } from '../ports/TenantAuditPort';
import type { UserContext } from '../../../types/UserContext';
import type { PutRoleDto, RoleOut } from '../dtos/TenantAccessDto';
import type { StoredTableGrant, TenantRoleRecord } from '../models/TenantRecords.model';
import type { TenantAccessPolicy } from '../policies/TenantAccessPolicy';
import type { TenantMemberRepository } from '../repositories/TenantMemberRepository';
import type { TenantRoleRepository } from '../repositories/TenantRoleRepository';
import { recordTenantEvent } from './tenantAudit';

const versionConflict = () => new ConflictError('O papel mudou; recarregue e tente de novo.', 'ROLE_VERSION_CONFLICT');

export const toRoleOut = (r: TenantRoleRecord): z.infer<typeof RoleOut> => ({
  id: r.id,
  key: r.key,
  label: r.label,
  capabilities: r.capabilities,
  tableGrants: r.tableGrants.map((g) => ({ tableId: g.tableId, access: g.access, origin: g.origin, screenKey: g.screenKey ?? null })),
  memberCount: r.memberCount,
  version: r.version,
});

/** BRIEF item 9. */
export class TenantRoleService {
  constructor(
    private readonly roles: TenantRoleRepository,
    private readonly members: TenantMemberRepository,
    private readonly policy: TenantAccessPolicy,
    private readonly audit: TenantAuditPort,
  ) {}

  async list(ctx: UserContext) {
    this.policy.assertCanManage(ctx);
    return (await this.roles.listLive(ctx.tenantUserId)).map(toRoleOut);
  }

  async put(ctx: UserContext, key: string, input: z.infer<typeof PutRoleDto>) {
    this.policy.assertCanManage(ctx);
    const tableIds = input.tableGrants.map((g) => g.tableId);
    if (new Set(tableIds).size !== tableIds.length) throw new ValidationError('Tabela repetida nas concessões.');
    const owned = await this.roles.findOwnedTableIds(ctx.tenantUserId, tableIds);
    if (owned.length !== tableIds.length) throw new AppError('Tabela não encontrada.', 422, 'TABLE_NOT_FOUND');

    const existing = await this.roles.findByKey(ctx.tenantUserId, key);
    const live = existing && !existing.deletedAt ? existing : null;
    if (live ? input.version !== live.version : input.version !== undefined) throw versionConflict();

    this.policy.assertCanGrant(ctx, live ? [input, live] : [input]);
    if (live) await this.assertCanTouchHolders(ctx, live.id);

    // Concessão igual mantém a origem gravada; criada ou mudada vira do dono; sugestão tirada fica lembrada.
    const tableGrants: StoredTableGrant[] = input.tableGrants.map((g) => {
      const kept = live?.tableGrants.find((o) => o.tableId === g.tableId && o.access === g.access);
      return kept ?? { tableId: g.tableId, access: g.access, origin: 'OWNER' };
    });
    const removed = (live?.tableGrants ?? []).filter((o) => o.origin === 'SUGGESTED' && !tableIds.includes(o.tableId));
    const write = {
      label: input.label,
      capabilities: [...new Set(input.capabilities)],
      tableGrants,
      dismissedGrants: [
        ...(existing?.dismissedGrants ?? []),
        ...removed.flatMap((o) => (o.screenKey ? [{ tableId: o.tableId, screenKey: o.screenKey }] : [])),
      ],
    };

    try {
      return await this.members.runTransaction(async (tx) => {
        let id: string;
        if (existing) {
          if (!(await this.roles.update(tx, ctx.tenantUserId, existing.id, existing.version, write))) throw versionConflict();
          id = existing.id;
        } else {
          id = (await this.roles.create(tx, ctx.tenantUserId, key, write)).id;
        }
        const saved = (await this.roles.findByKey(ctx.tenantUserId, key, tx))!;
        await recordTenantEvent(this.audit, tx, ctx, 'tenant.role.upserted', id, {
          key,
          capabilities: saved.capabilities.join(','),
          tableGrantCount: saved.tableGrants.length,
          version: saved.version,
        });
        return toRoleOut(saved);
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw versionConflict();
      throw error;
    }
  }

  async remove(ctx: UserContext, key: string): Promise<void> {
    this.policy.assertCanManage(ctx);
    const role = await this.roles.findByKey(ctx.tenantUserId, key);
    if (!role || role.deletedAt) throw new NotFoundError('Papel não encontrado.');
    this.policy.assertCanGrant(ctx, [role]);
    await this.members.runTransaction(async (tx) => {
      const current = await this.roles.findByKey(ctx.tenantUserId, key, tx);
      if (current && current.memberCount > 0) throw new ConflictError('Há funcionário com este papel.', 'ROLE_IN_USE');
      await this.roles.softDelete(tx, ctx.tenantUserId, role.id);
      await recordTenantEvent(this.audit, tx, ctx, 'tenant.role.deleted', role.id, { key });
    });
  }

  /** Editar um papel muda quem o tem ou vai ter: o gerente só o faz se puder mexer em cada funcionário e convite pendente. */
  private async assertCanTouchHolders(ctx: UserContext, roleId: string): Promise<void> {
    if (ctx.access === null) return;
    const [all, live] = await Promise.all([this.members.list(ctx.tenantUserId), this.roles.listLive(ctx.tenantUserId)]);
    for (const m of all) {
      if (m.status !== 'ACTIVE' || !m.roleIds.includes(roleId)) continue;
      this.policy.assertCanTouchMember(ctx, { ...m, roles: live.filter((r) => m.roleIds.includes(r.id)) });
    }
    for (const invite of await this.roles.listPendingInvitesCiting(ctx.tenantUserId, roleId, new Date())) {
      this.policy.assertCanGrant(ctx, live.filter((r) => invite.roleIds.includes(r.id)));
      this.policy.assertUnits(ctx, invite.unitIds);
    }
  }
}
