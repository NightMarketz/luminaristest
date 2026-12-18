/**
 * USUARIOS-DO-TENANT UT-1.2b (item 5) — `accessFromMembership`: a regra que `getAuthState` (auth.ts) e
 * `TenantAccessRepository` dividem. Pura, sem banco.
 */
import { accessFromMembership, type MembershipSnapshot } from '../memberAccess';

const TENANT = 'dono-1';

function role(over: Partial<MembershipSnapshot['roles'][number]['role']> = {}) {
  return {
    role: {
      key: 'caixa',
      tenantUserId: TENANT,
      capabilities: ['sales.operate'],
      tableGrants: [{ tableId: 't1', access: 'READ' }],
      deletedAt: null,
      ...over,
    },
  };
}

function membership(over: Partial<MembershipSnapshot> = {}): MembershipSnapshot {
  return { id: 'm1', tenantUserId: TENANT, status: 'ACTIVE', unitIds: null, roles: [role()], ...over };
}

describe('accessFromMembership', () => {
  it('ACTIVE: carrega o acesso gravado nos papéis vivos do mesmo tenant', () => {
    const r = accessFromMembership(membership());
    expect(r).toMatchObject({ membershipId: 'm1', tenantUserId: TENANT, status: 'ACTIVE' });
    expect([...r.access.capabilities]).toEqual(['sales.operate']);
    expect(r.access.tableGrants.get('t1')).toBe('READ');
    expect(r.access.roleKeys).toEqual(['caixa']);
    expect(r.access.unitIds).toBeNull();
  });

  it('REVOKED: volta desligado e sem capacidade nem tabela, mesmo com papéis atribuídos', () => {
    const r = accessFromMembership(membership({ status: 'REVOKED' }));
    expect(r.status).toBe('REVOKED');
    expect(r.access.capabilities.size).toBe(0);
    expect(r.access.tableGrants.size).toBe(0);
    expect(r.access.roleKeys).toEqual([]);
  });

  it('status desconhecido nunca vale como ativo', () => {
    expect(accessFromMembership(membership({ status: 'ATIVO' })).status).toBe('REVOKED');
    expect(accessFromMembership(membership({ status: '' })).status).toBe('REVOKED');
  });

  it('papel apagado e papel de outro tenant não entram', () => {
    const r = accessFromMembership(
      membership({
        roles: [
          role({ key: 'apagado', deletedAt: new Date(), capabilities: ['members.manage'] }),
          role({ key: 'alheio', tenantUserId: 'outro-dono', capabilities: ['accounting.close'] }),
          role({ key: 'vivo', capabilities: ['documents.use'] }),
        ],
      }),
    );
    expect(r.access.roleKeys).toEqual(['vivo']);
    expect([...r.access.capabilities]).toEqual(['documents.use']);
  });

  it('capacidade fora do catálogo é ignorada e reportada, nunca concede', () => {
    const seen: string[] = [];
    const r = accessFromMembership(membership({ roles: [role({ capabilities: ['sales.operate', 'god.mode'] })] }), {
      onUnknownCapability: (cap, key) => seen.push(`${key}:${cap}`),
    });
    expect([...r.access.capabilities]).toEqual(['sales.operate']);
    expect(seen).toEqual(['caixa:god.mode']);
  });

  it('unitIds lista de unidades vira lista; valor torto fecha em vez de abrir', () => {
    expect(accessFromMembership(membership({ unitIds: ['u1', 'u2'] })).access.unitIds).toEqual(['u1', 'u2']);
    expect(accessFromMembership(membership({ unitIds: 'todas' })).access.unitIds).toEqual([]);
  });
});
