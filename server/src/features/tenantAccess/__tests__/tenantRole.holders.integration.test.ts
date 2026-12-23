/** USUARIOS-DO-TENANT UT-2 — quem a edição de um papel afeta: funcionários ativos e convites pendentes (item 13). */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import { app, as, createRole, createInvite, seedMember } from './tenantHttp';

beforeAll(() => {
  process.env.TENANT_MEMBERS_ENABLED = 'true';
  return pushTestSchema();
}, 120000);
afterEach(async () => {
  await resetDb();
});
afterAll(async () => {
  delete process.env.TENANT_MEMBERS_ENABLED;
  await disconnectDb();
});

/** Gerente com `members.manage` e `sales.operate`; `finance.payables` está fora do alcance dele. */
async function seedTenant() {
  const owner = await seedUser({ username: 'dono' });
  const boss = await createRole(owner, 'gerente', ['members.manage', 'sales.operate']);
  const clerk = await createRole(owner, 'caixa');
  const finance = await createRole(owner, 'financeiro', ['finance.payables']);
  const manager = await seedMember(owner, 'gil', boss.id);
  return { owner, clerk, finance, manager };
}

const editClerk = (by: Parameters<typeof as>[0]) =>
  request(app).put('/api/tenant/roles/caixa').set(as(by)).send({ label: 'Caixa 2', capabilities: ['sales.operate'], tableGrants: [], version: 0 });

it('papel citado em convite pendente que o gerente não poderia criar: edição é 403', async () => {
  const t = await seedTenant();
  const invite = await request(app)
    .post('/api/tenant/invites')
    .set(as(t.owner))
    .send({ roleIds: [t.clerk.id, t.finance.id], unitIds: null });
  expect(invite.status).toBe(201);
  expect((await editClerk(t.manager.user)).status).toBe(403);
});

it('convite pendente dentro do alcance, cancelado ou vencido não impede a edição', async () => {
  const t = await seedTenant();
  await createInvite(t.owner, t.clerk.id);
  for (const data of [{ status: 'CANCELED' }, { expiresAt: new Date(Date.now() - 1000) }]) {
    const res = await request(app)
      .post('/api/tenant/invites')
      .set(as(t.owner))
      .send({ roleIds: [t.clerk.id, t.finance.id], unitIds: null });
    await prisma.tenantInvite.update({ where: { id: res.body.data.id }, data });
  }
  expect((await editClerk(t.manager.user)).status).toBe(200);
});

it('papel de funcionário com acesso fora do alcance do gerente: edição é 403', async () => {
  const t = await seedTenant();
  const worker = await seedMember(t.owner, 'ana', t.clerk.id);
  await prisma.tenantMemberRole.create({ data: { membershipId: worker.membership.id, roleId: t.finance.id, assignedById: t.owner.id } });
  expect((await editClerk(t.manager.user)).status).toBe(403);
});
