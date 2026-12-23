/**
 * USUARIOS-DO-TENANT UT-1.1 (item 4) — `TenantAccessRepository` contra SQLite real, e a porta nula de sugestão.
 * Casos: dono sem vínculo, união de papéis, desligado, papel apagado, isolamento de tenant, capacidade desconhecida.
 */
import prisma from '@/lib/prisma';
import logger from '@/lib/logger';
import { pushTestSchema, resetDb, seedUser } from '@test/helpers';
import { TenantAccessRepository } from '../repositories/TenantAccessRepository';
import { NullScreenGrantSource } from '../ports/ScreenGrantSource';

const repo = new TenantAccessRepository();

async function seedMember(opts: {
  tenant: string;
  member: string;
  status?: string;
  unitIds?: string[] | null;
  roles: Array<{ key: string; capabilities: unknown; tableGrants?: unknown; deletedAt?: Date | null; tenant?: string }>;
}) {
  const roles = [];
  for (const r of opts.roles) {
    roles.push(
      await prisma.tenantRole.create({
        data: {
          tenantUserId: r.tenant ?? opts.tenant,
          key: r.key,
          label: r.key,
          capabilities: r.capabilities as never,
          tableGrants: (r.tableGrants ?? []) as never,
          deletedAt: r.deletedAt ?? null,
        },
      }),
    );
  }
  return prisma.tenantMembership.create({
    data: {
      tenantUserId: opts.tenant,
      memberUserId: opts.member,
      status: opts.status ?? 'ACTIVE',
      ...(opts.unitIds !== undefined && opts.unitIds !== null ? { unitIds: opts.unitIds } : {}),
      invitedById: opts.tenant,
      roles: { create: roles.map((r) => ({ roleId: r.id, assignedById: opts.tenant })) },
    },
  });
}

describe('TenantAccessRepository', () => {
  let dono: { id: string };
  let outroDono: { id: string };
  let ana: { id: string };

  beforeAll(() => pushTestSchema());
  beforeEach(async () => {
    dono = await seedUser({ username: 'dono' });
    outroDono = await seedUser({ username: 'outro_dono' });
    ana = await seedUser({ username: 'ana' });
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await resetDb();
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('usuário sem vínculo é dono do próprio tenant: null', async () => {
    expect(await repo.findByMemberUserId(dono.id)).toBeNull();
    expect(await repo.findByMemberUserId('nao-existe')).toBeNull();
  });

  it('une capacidades e concessões dos papéis vivos; WRITE vence READ', async () => {
    const m = await seedMember({
      tenant: dono.id,
      member: ana.id,
      unitIds: ['u1'],
      roles: [
        { key: 'caixa', capabilities: ['sales.operate'], tableGrants: [{ tableId: 't1', access: 'READ' }, { tableId: 't2', access: 'READ' }] },
        { key: 'fiscal', capabilities: ['fiscal.read', 'sales.operate'], tableGrants: [{ tableId: 't1', access: 'WRITE' }] },
      ],
    });
    const rec = await repo.findByMemberUserId(ana.id);
    expect(rec).not.toBeNull();
    expect(rec).toMatchObject({ membershipId: m.id, tenantUserId: dono.id, status: 'ACTIVE' });
    expect([...rec!.access.roleKeys].sort()).toEqual(['caixa', 'fiscal']);
    expect([...rec!.access.capabilities].sort()).toEqual(['fiscal.read', 'sales.operate']);
    expect(rec!.access.tableGrants.get('t1')).toBe('WRITE');
    expect(rec!.access.tableGrants.get('t2')).toBe('READ');
    expect(rec!.access.unitIds).toEqual(['u1']);
  });

  it('membro sem unitIds vê todas as unidades (null)', async () => {
    await seedMember({ tenant: dono.id, member: ana.id, roles: [{ key: 'caixa', capabilities: [] }] });
    expect((await repo.findByMemberUserId(ana.id))!.access.unitIds).toBeNull();
  });

  it('desligado volta REVOKED e sem capacidade nem tabela, mesmo com papel gravado', async () => {
    await seedMember({
      tenant: dono.id,
      member: ana.id,
      status: 'REVOKED',
      roles: [{ key: 'gerente', capabilities: ['members.manage'], tableGrants: [{ tableId: 't1', access: 'WRITE' }] }],
    });
    const rec = await repo.findByMemberUserId(ana.id);
    expect(rec!.status).toBe('REVOKED');
    expect(rec!.access.capabilities.size).toBe(0);
    expect(rec!.access.tableGrants.size).toBe(0);
    expect(rec!.access.roleKeys).toEqual([]);
  });

  it('status desconhecido nunca vale como ativo', async () => {
    await seedMember({ tenant: dono.id, member: ana.id, status: 'ATIVO?', roles: [{ key: 'a', capabilities: ['dp.manage'] }] });
    const rec = await repo.findByMemberUserId(ana.id);
    expect(rec!.status).toBe('REVOKED');
    expect(rec!.access.capabilities.size).toBe(0);
  });

  it('papel apagado (soft-delete) não entra; os outros seguem valendo', async () => {
    await seedMember({
      tenant: dono.id,
      member: ana.id,
      roles: [
        { key: 'velho', capabilities: ['dp.manage'], deletedAt: new Date('2026-12-01') },
        { key: 'novo', capabilities: ['documents.use'] },
      ],
    });
    const rec = await repo.findByMemberUserId(ana.id);
    expect(rec!.access.roleKeys).toEqual(['novo']);
    expect([...rec!.access.capabilities]).toEqual(['documents.use']);
  });

  it('papel de outro tenant ligado ao membro por engano não concede nada', async () => {
    await seedMember({
      tenant: dono.id,
      member: ana.id,
      roles: [
        { key: 'meu', capabilities: ['documents.use'] },
        { key: 'alheio', capabilities: ['accounting.close'], tenant: outroDono.id },
      ],
    });
    const rec = await repo.findByMemberUserId(ana.id);
    expect(rec!.access.roleKeys).toEqual(['meu']);
    expect(rec!.access.capabilities.has('accounting.close')).toBe(false);
  });

  it('capacidade fora do catálogo é ignorada e logada, sem conceder', async () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation(() => logger);
    await seedMember({ tenant: dono.id, member: ana.id, roles: [{ key: 'x', capabilities: ['fiscal.read', 'root.all'] }] });
    const rec = await repo.findByMemberUserId(ana.id);
    expect([...rec!.access.capabilities]).toEqual(['fiscal.read']);
    expect(warn).toHaveBeenCalledWith(
      'tenant.access.unknown_capability',
      expect.objectContaining({ capability: 'root.all', roleKey: 'x', tenantUserId: dono.id }),
    );
  });

  it('JSON gravado torto não abre acesso', async () => {
    await seedMember({
      tenant: dono.id,
      member: ana.id,
      roles: [{ key: 'torto', capabilities: 'accounting.post', tableGrants: [{ tableId: 't1', access: 'ADMIN' }, 7] }],
    });
    const rec = await repo.findByMemberUserId(ana.id);
    expect(rec!.access.capabilities.size).toBe(0);
    expect(rec!.access.tableGrants.size).toBe(0);
  });
});

describe('NullScreenGrantSource', () => {
  it('não sugere nada', async () => {
    await expect(new NullScreenGrantSource().suggestFor('t1', 'vendas')).resolves.toEqual([]);
  });
});
