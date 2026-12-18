/** USUARIOS-DO-TENANT UT-1.2c (item 6; I3, I5) — `UserContext` ganha `tenantUserId`, `actorKind` e `access`. */
import type { Request } from 'express';
import { getUserContext } from '../getUserContext';
import { getUserContextFromRequest } from '../authUtils';
import type { TenantAccess } from '@/features/tenantAccess/public';

const access = { capabilities: new Set(), tableGrants: new Map(), unitIds: null } as unknown as TenantAccess;

function req(headers: Record<string, string>, tenantAccess?: TenantAccess): Request {
  return { headers, tenantAccess } as unknown as Request;
}

const base = { 'x-user-id': 'u1', 'x-user-role': 'USER', 'x-user-username': 'u1' };

describe.each([
  ['getUserContext', getUserContext],
  ['getUserContextFromRequest', getUserContextFromRequest],
])('%s', (_name, fn) => {
  it('dono: tenantUserId = userId, sem acesso (I3)', () => {
    const ctx = fn(req({ ...base, 'x-tenant-user-id': 'u1' }));
    expect(ctx).toMatchObject({ userId: 'u1', tenantUserId: 'u1', actorKind: 'OWNER', access: null });
  });

  it('dono sem o cabeçalho (rota que não passou pelo auth): cai no userId', () => {
    expect(fn(req(base))).toMatchObject({ tenantUserId: 'u1', actorKind: 'OWNER' });
  });

  it('funcionário: tenantUserId do dono, userId da pessoa, acesso presente (I5)', () => {
    const ctx = fn(req({ ...base, 'x-tenant-user-id': 'dono' }, access));
    expect(ctx).toMatchObject({ userId: 'u1', tenantUserId: 'dono', actorKind: 'MEMBER', access });
  });
});

describe('funcionário sem dono dos dados', () => {
  it('getUserContext lança em vez de cair no userId', () => {
    expect(() => getUserContext(req(base, access))).toThrow('Missing tenant context');
  });

  it('getUserContextFromRequest devolve null', () => {
    expect(getUserContextFromRequest(req(base, access))).toBeNull();
  });
});
