import { createHash, randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import type { z } from 'zod';
import { AppError, ConflictError, NotFoundError } from '../../../lib/errors';
import { allowedOrigin } from '../../../config/env';
import type { TenantAuditPort } from '../ports/TenantAuditPort';
import type { TenantUsersPort } from '../ports/TenantUsersPort';
import type { UserContext } from '../../../types/UserContext';
import { tenantMaxMembers, tenantMembersEnabled } from '../domain/tenantMembersConfig';
import { accessFromMembership } from '../domain/memberAccess';
import type { AcceptInviteDto, CreateInviteDto, InviteOut } from '../dtos/TenantAccessDto';
import type { TenantInviteRecord, TenantRoleRecord } from '../models/TenantRecords.model';
import type { TenantAccessPolicy } from '../policies/TenantAccessPolicy';
import type { TenantUnitsPort } from '../ports/TenantUnitsPort';
import type { TenantInviteRepository } from '../repositories/TenantInviteRepository';
import type { TenantMemberRepository } from '../repositories/TenantMemberRepository';
import type { TenantRoleRepository } from '../repositories/TenantRoleRepository';
import { pickRoles } from './assertRoles';
import { assertLiveUnits } from './assertUnits';
import { recordTenantEvent } from './tenantAudit';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

const notFound = () => new AppError('Convite não encontrado ou vencido.', 404, 'INVITE_NOT_FOUND');
const alreadyUsed = () => new ConflictError('Este convite já foi usado.', 'INVITE_ALREADY_USED');
const limitReached = () => new ConflictError('Limite de funcionários atingido.', 'MEMBER_LIMIT_REACHED');
const disabled = () => new NotFoundError('Resource not found');

/** BRIEF itens 10 e 11. Só este serviço escreve `tenant_invites`. */
export class TenantInviteService {
  constructor(
    private readonly invites: TenantInviteRepository,
    private readonly roles: TenantRoleRepository,
    private readonly members: TenantMemberRepository,
    private readonly users: TenantUsersPort,
    private readonly units: TenantUnitsPort,
    private readonly policy: TenantAccessPolicy,
    private readonly audit: TenantAuditPort,
  ) {}

  async create(ctx: UserContext, input: z.infer<typeof CreateInviteDto>) {
    if (!tenantMembersEnabled()) throw disabled();
    this.policy.assertCanManage(ctx);
    const roles = pickRoles(await this.roles.listLive(ctx.tenantUserId), input.roleIds);
    this.policy.assertCanGrant(ctx, roles);
    await assertLiveUnits(this.units, ctx.tenantUserId, input.unitIds);
    this.policy.assertUnits(ctx, input.unitIds);

    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    const invite = await this.members.runTransaction(async (tx) => {
      const used = (await this.members.countActive(tx, ctx.tenantUserId)) + (await this.invites.countPending(tx, ctx.tenantUserId, now));
      if (used >= tenantMaxMembers()) throw limitReached();
      const created = await this.invites.create(tx, {
        tenantUserId: ctx.tenantUserId,
        tokenHash: hashToken(token),
        roleIds: roles.map((r) => r.id),
        unitIds: input.unitIds,
        label: input.label ?? null,
        expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
        createdById: ctx.userId,
      });
      await recordTenantEvent(this.audit, tx, ctx, 'tenant.invite.created', created.id, {
        roleIds: created.roleIds.join(','),
        unitCount: input.unitIds?.length ?? 'all',
      });
      return created;
    });

    // A URL (com o token) só existe nesta resposta: o banco guarda o hash.
    return { id: invite.id, url: `${allowedOrigin()}/convite/${token}`, expiresAt: invite.expiresAt.toISOString() };
  }

  async list(ctx: UserContext): Promise<z.infer<typeof InviteOut>[]> {
    this.policy.assertCanManage(ctx);
    const [rows, roles] = await Promise.all([this.invites.list(ctx.tenantUserId), this.roles.listLive(ctx.tenantUserId)]);
    const now = Date.now();
    return rows.map((i) => ({
      id: i.id,
      label: i.label,
      roleKeys: roles.filter((r) => i.roleIds.includes(r.id)).map((r) => r.key),
      status: i.status === 'PENDING' && i.expiresAt.getTime() <= now ? 'EXPIRED' : (i.status as 'PENDING' | 'ACCEPTED' | 'CANCELED'),
      expiresAt: i.expiresAt.toISOString(),
    }));
  }

  async cancel(ctx: UserContext, id: string): Promise<void> {
    this.policy.assertCanManage(ctx);
    const invite = await this.invites.findById(ctx.tenantUserId, id);
    if (!invite) throw notFound();
    const live = await this.roles.listLive(ctx.tenantUserId);
    this.policy.assertCanGrant(ctx, live.filter((r) => invite.roleIds.includes(r.id)));
    this.policy.assertUnits(ctx, invite.unitIds);
    await this.members.runTransaction(async (tx) => {
      if (!(await this.invites.cancel(tx, ctx.tenantUserId, id, ctx.userId))) {
        throw new ConflictError('O convite não está pendente.', 'INVITE_NOT_PENDING');
      }
      await recordTenantEvent(this.audit, tx, ctx, 'tenant.invite.canceled', id, {});
    });
  }

  /** Público: a prova é o token. Só rótulos dos papéis e validade; nada do dono. */
  async preview(token: string) {
    const { invite, roles } = await this.open(token);
    return { roleLabels: roles.map((r) => r.label), expiresAt: invite.expiresAt.toISOString() };
  }

  /** Público. Cria o `User`, o vínculo, os papéis e as unidades numa transação. */
  async accept(input: z.infer<typeof AcceptInviteDto>): Promise<void> {
    const { invite, roles } = await this.open(input.token);
    await assertLiveUnits(this.units, invite.tenantUserId, invite.unitIds);
    if (await this.users.getUserByEmail(input.email)) throw new ConflictError('E-mail já em uso.', 'EMAIL_IN_USE');
    if (await this.users.getUserByUsername(input.username)) throw new ConflictError('Usuário já em uso.', 'USERNAME_IN_USE');
    const password = await bcrypt.hash(input.password, 10);
    const owner = await this.members.findOwnerPreferences(invite.tenantUserId);

    try {
      await this.members.runTransaction(async (tx) => {
        const now = new Date();
        // Primeira escrita da transação: só um aceite passa daqui.
        if (!(await this.invites.claim(tx, invite.id, now))) throw alreadyUsed();
        if ((await this.members.countActive(tx, invite.tenantUserId)) >= tenantMaxMembers()) throw limitReached();
        const user = await this.users.createUser(
          { name: input.name, username: input.username, email: input.email, password, role: 'USER', ...(owner ?? {}) },
          tx,
        );
        const membershipId = await this.members.create(tx, {
          tenantUserId: invite.tenantUserId,
          memberUserId: user.id,
          unitIds: invite.unitIds,
          invitedById: invite.createdById,
          inviteId: invite.id,
          roleIds: roles.map((r) => r.id),
        });
        await this.invites.setAcceptedBy(tx, invite.id, user.id);
        await recordTenantEvent(
          this.audit,
          tx,
          { tenantUserId: invite.tenantUserId, userId: user.id },
          'tenant.member.joined',
          membershipId,
          { inviteId: invite.id, roleIds: roles.map((r) => r.id).join(',') },
        );
      });
    } catch (error) {
      const e = error as { code?: string; meta?: { target?: unknown } };
      if (e.code !== 'P2002') throw error;
      const target = String(e.meta?.target ?? '');
      if (target.includes('email')) throw new ConflictError('E-mail já em uso.', 'EMAIL_IN_USE');
      if (target.includes('username')) throw new ConflictError('Usuário já em uso.', 'USERNAME_IN_USE');
      throw error;
    }
  }

  /**
   * Convite utilizável. Quem criou precisa continuar podendo conceder o que o convite concede: gerente desligado ou
   * rebaixado não deixa porta aberta.
   */
  private async open(token: string): Promise<{ invite: TenantInviteRecord; roles: TenantRoleRecord[] }> {
    if (!tenantMembersEnabled()) throw disabled();
    const invite = await this.invites.findByTokenHash(hashToken(token));
    if (!invite) throw notFound();
    if (invite.status === 'ACCEPTED') throw alreadyUsed();
    if (invite.status !== 'PENDING' || invite.expiresAt.getTime() <= Date.now()) throw notFound();
    const roles = pickRoles(await this.roles.listLive(invite.tenantUserId), invite.roleIds);
    if (invite.createdById !== invite.tenantUserId) await this.assertCreatorStillAllowed(invite, roles);
    return { invite, roles };
  }

  private async assertCreatorStillAllowed(invite: TenantInviteRecord, roles: TenantRoleRecord[]): Promise<void> {
    const creator = await this.members.findByMemberUserId(invite.createdById);
    if (!creator || creator.status !== 'ACTIVE' || creator.tenantUserId !== invite.tenantUserId) throw notFound();
    const live = await this.roles.listLive(invite.tenantUserId);
    const { access } = accessFromMembership({
      id: creator.id,
      tenantUserId: creator.tenantUserId,
      status: creator.status,
      unitIds: creator.unitIds,
      roles: live.filter((r) => creator.roleIds.includes(r.id)).map((role) => ({ role: { ...role, tenantUserId: creator.tenantUserId } })),
    });
    try {
      const granter = { userId: invite.createdById, access };
      this.policy.assertCanManage(granter);
      this.policy.assertCanGrant(granter, roles);
      this.policy.assertUnits(granter, invite.unitIds);
    } catch {
      throw notFound();
    }
  }
}
