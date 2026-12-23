import type { Request, Response } from 'express';
import type { z, ZodTypeAny } from 'zod';
import { handleApiError } from '@/lib/apiUtils';
import { getUserContextFromRequest, type UserContext } from '@/lib/authUtils';
import { getFactory } from '@/lib/factory';
import { CreateInviteDto, PutRoleDto, RevokeMemberDto, RoleOut, UpdateMemberDto } from '@/features/tenantAccess/dtos/TenantAccessDto';

/** /api/tenant (BE-INCR-USUARIOS-DO-TENANT UT-2): quem decide é a `TenantAccessPolicy`, dentro dos serviços. */

/** Contexto + corpo validado; responde sozinho 401/400. `run` devolve o `data` da resposta. */
async function handle<S extends ZodTypeAny>(
  req: Request,
  res: Response,
  schema: S | null,
  run: (ctx: UserContext, body: z.infer<S>) => Promise<unknown>,
  status = 200,
) {
  try {
    const ctx = getUserContextFromRequest(req);
    if (!ctx) return res.status(401).json({ success: false, error: 'Authentication required' });
    const parsed = schema?.safeParse(req.body);
    if (parsed && !parsed.success) return res.status(400).json({ success: false, error: parsed.error.flatten() });
    const data = await run(ctx, parsed?.data as z.infer<S>);
    return res.status(status).json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
}

const roleKey = RoleOut.shape.key;

function withRoleKey(req: Request, res: Response, next: (key: string) => unknown) {
  const key = roleKey.safeParse(req.params.key);
  return key.success ? next(key.data) : res.status(400).json({ success: false, error: 'Invalid role key' });
}

export const getTenantMe = (req: Request, res: Response) =>
  handle(req, res, null, (ctx) => getFactory().getTenantMemberService().me(ctx));

export const listRoles = (req: Request, res: Response) =>
  handle(req, res, null, (ctx) => getFactory().getTenantRoleService().list(ctx));

export const putRole = (req: Request, res: Response) =>
  withRoleKey(req, res, (key) => handle(req, res, PutRoleDto, (ctx, body) => getFactory().getTenantRoleService().put(ctx, key, body)));

export const deleteRole = (req: Request, res: Response) =>
  withRoleKey(req, res, (key) => handle(req, res, null, (ctx) => getFactory().getTenantRoleService().remove(ctx, key)));

export const createInvite = (req: Request, res: Response) =>
  handle(req, res, CreateInviteDto, (ctx, body) => getFactory().getTenantInviteService().create(ctx, body), 201);

export const listInvites = (req: Request, res: Response) =>
  handle(req, res, null, (ctx) => getFactory().getTenantInviteService().list(ctx));

export const cancelInvite = (req: Request, res: Response) =>
  handle(req, res, null, (ctx) => getFactory().getTenantInviteService().cancel(ctx, req.params.id));

export const listMembers = (req: Request, res: Response) =>
  handle(req, res, null, (ctx) => getFactory().getTenantMemberService().list(ctx));

export const updateMember = (req: Request, res: Response) =>
  handle(req, res, UpdateMemberDto, (ctx, body) => getFactory().getTenantMemberService().update(ctx, req.params.id, body));

export const revokeMember = (req: Request, res: Response) =>
  handle(req, res, RevokeMemberDto, (ctx, body) => getFactory().getTenantMemberService().revoke(ctx, req.params.id, body));
