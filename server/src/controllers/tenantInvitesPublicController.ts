import type { Request, Response } from 'express';
import { handleApiError } from '@/lib/apiUtils';
import { getFactory } from '@/lib/factory';
import { AcceptInviteDto } from '@/features/tenantAccess/dtos/TenantAccessDto';

/** /api/tenant-invites: PÚBLICO (sem sessão). A prova é o token do convite; nada do dono sai daqui. */

export async function previewInvite(req: Request, res: Response) {
  try {
    const token = AcceptInviteDto.shape.token.safeParse(req.query.token);
    if (!token.success) return res.status(400).json({ success: false, error: 'Invalid token' });
    const data = await getFactory().getTenantInviteService().preview(token.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
}

export async function acceptInvite(req: Request, res: Response) {
  try {
    const body = AcceptInviteDto.safeParse(req.body);
    if (!body.success) return res.status(400).json({ success: false, error: body.error.flatten() });
    await getFactory().getTenantInviteService().accept(body.data);
    return res.status(201).json({ success: true });
  } catch (error) {
    return handleApiError(error, res);
  }
}
