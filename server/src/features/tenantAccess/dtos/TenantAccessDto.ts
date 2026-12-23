/**
 * USUARIOS-DO-TENANT UT-1.1 (item 3) — DTOs Zod `.strict()` do acesso por papel (BRIEF §4.UT-2).
 * Nenhuma rota os usa ainda: a UT-2 liga. Entram agora para o snapshot de shape e o contrato do FE
 * já nascerem com a forma aprovada, e para a UT-2 não decidir forma de novo.
 *
 * - Capacidade vem do catálogo fechado (`domain/capabilities`); fora dele é 400 já no Zod.
 * - O aceite repete a regra de usuário e senha do cadastro (`CreateUserSchema`), importada pela `public` de `users`.
 * - Saída (`*Out`, `*Response`) leva data como texto ISO, sem token e sem hash.
 */
import { z } from 'zod';
import { CreateUserSchema } from '../../users/public/user.types';
import { CAPABILITIES } from '../models/TenantAccess.model';

/** Mesma regex de `ScreenSpecV1.menu.persona`. */
const RoleKey = z.string().regex(/^[a-z0-9-]{2,40}$/);

const TableGrant = z.object({ tableId: z.string().min(1).max(64), access: z.enum(['READ', 'WRITE']) }).strict();

export const PutRoleDto = z
  .object({
    label: z.string().min(1).max(60),
    capabilities: z.array(z.enum(CAPABILITIES)).max(CAPABILITIES.length),
    tableGrants: z.array(TableGrant).max(200),
    /** Ausente = criar; presente = atualizar com checagem de versão. */
    version: z.number().int().min(0).optional(),
  })
  .strict();

const TableGrantOut = TableGrant.extend({
  origin: z.enum(['OWNER', 'SUGGESTED']),
  screenKey: z.string().nullable(),
}).strict();

export const RoleOut = z
  .object({
    id: z.string(),
    key: RoleKey,
    label: z.string(),
    capabilities: z.array(z.string()),
    tableGrants: z.array(TableGrantOut),
    memberCount: z.number().int(),
    version: z.number().int(),
  })
  .strict();

export const CreateInviteDto = z
  .object({
    roleIds: z.array(z.string()).min(1).max(5),
    unitIds: z.array(z.string()).min(1).max(50).nullable(),
    label: z.string().max(60).optional(),
  })
  .strict();

export const InviteCreatedResponse = z
  .object({ id: z.string(), url: z.string().url(), expiresAt: z.string().datetime() })
  .strict();

/** Sem token: o token só existe na URL devolvida na criação. */
export const InviteOut = z
  .object({
    id: z.string(),
    label: z.string().nullable(),
    roleKeys: z.array(RoleKey),
    status: z.enum(['PENDING', 'ACCEPTED', 'CANCELED', 'EXPIRED']),
    expiresAt: z.string().datetime(),
  })
  .strict();

export const InvitePreviewResponse = z
  .object({ roleLabels: z.array(z.string()), expiresAt: z.string().datetime() })
  .strict();

export const AcceptInviteDto = z
  .object({
    token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    name: z.string().min(2).max(100),
    email: z.string().email(),
    username: CreateUserSchema.shape.username,
    password: CreateUserSchema.shape.password,
  })
  .strict();

export const UpdateMemberDto = z
  .object({
    roleIds: z.array(z.string()).min(1).max(5).optional(),
    unitIds: z.array(z.string()).min(1).max(50).nullable().optional(),
    version: z.number().int().min(0),
  })
  .strict();

export const RevokeMemberDto = z
  .object({ reason: z.string().max(200).optional(), version: z.number().int().min(0) })
  .strict();

export const MemberOut = z
  .object({
    id: z.string(),
    memberUserId: z.string(),
    name: z.string(),
    username: z.string(),
    status: z.enum(['ACTIVE', 'REVOKED']),
    roleKeys: z.array(RoleKey),
    unitIds: z.array(z.string()).nullable(),
    joinedAt: z.string().datetime(),
    revokedAt: z.string().datetime().nullable(),
    version: z.number().int(),
  })
  .strict();

export const TenantMeResponse = z
  .object({
    actorKind: z.enum(['OWNER', 'MEMBER']),
    roleKeys: z.array(RoleKey),
    capabilities: z.array(z.string()),
    tableGrants: z.array(TableGrant),
    unitIds: z.array(z.string()).nullable(),
  })
  .strict();
