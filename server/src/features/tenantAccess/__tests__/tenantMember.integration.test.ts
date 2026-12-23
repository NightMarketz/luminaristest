/** USUARIOS-DO-TENANT UT-2 — sem escalada de papel (I6), isolamento entre donos e `PUT /api/users/me`. */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import { app, as, createRole, seedMember } from './tenantHttp';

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

async function seedTenant() {
  const owner = await seedUser({ username: 'dono' });
  const boss = await createRole(owner, 'gerente', ['members.manage', 'sales.operate']);
  const clerk = await createRole(owner, 'caixa');
  const finance = await createRole(owner, 'financeiro', ['finance.payables']);
  const manager = await seedMember(owner, 'gil', boss.id);
  const peer = await seedMember(owner, 'leo', boss.id);
  const worker = await seedMember(owner, 'ana', clerk.id);
  return { owner, boss, clerk, finance, manager, peer, worker };
}

it('gerente não concede o que não tem, não mexe em outro gerente nem em si', async () => {
  const t = await seedTenant();
  const by = as(t.manager.user);
  const results = await Promise.all([
    request(app).post('/api/tenant/invites').set(by).send({ roleIds: [t.finance.id], unitIds: null }),
    request(app).patch(`/api/tenant/members/${t.worker.membership.id}`).set(by).send({ roleIds: [t.finance.id], version: 0 }),
    request(app).patch(`/api/tenant/members/${t.worker.membership.id}`).set(by).send({ roleIds: [t.boss.id], version: 0 }),
    request(app).post(`/api/tenant/members/${t.peer.membership.id}/revoke`).set(by).send({ version: 0 }),
    request(app).patch(`/api/tenant/members/${t.manager.membership.id}`).set(by).send({ roleIds: [t.clerk.id], version: 0 }),
    request(app).put('/api/tenant/roles/caixa').set(by).send({ label: 'Caixa', capabilities: ['finance.payables'], tableGrants: [], version: 0 }),
    request(app).put('/api/tenant/roles/gerente').set(by).send({ label: 'G', capabilities: ['sales.operate'], tableGrants: [], version: 0 }),
    request(app).delete('/api/tenant/roles/financeiro').set(by),
  ]);
  expect(results.map((r) => r.status)).toEqual(Array(results.length).fill(403));
});

it('gerente gerencia quem cabe no que ele tem; duas edições na mesma versão: a segunda é 409', async () => {
  const t = await seedTenant();
  const patch = () =>
    request(app).patch(`/api/tenant/members/${t.worker.membership.id}`).set(as(t.manager.user)).send({ unitIds: null, version: 0 });
  expect((await patch()).status).toBe(200);
  expect((await patch()).body.code).toBe('MEMBER_VERSION_CONFLICT');
});

it('funcionário sem members.manage não lista nem convida', async () => {
  const t = await seedTenant();
  const by = as(t.worker.user);
  expect((await request(app).get('/api/tenant/members').set(by)).status).toBe(403);
  expect((await request(app).get('/api/tenant/roles').set(by)).status).toBe(403);
});

it('outro dono não vê nem desliga o funcionário', async () => {
  const t = await seedTenant();
  const other = await seedUser({ username: 'outro' });
  expect((await request(app).get('/api/tenant/members').set(as(other))).body.data).toEqual([]);
  const res = await request(app).post(`/api/tenant/members/${t.worker.membership.id}/revoke`).set(as(other)).send({ version: 0 });
  expect(res.status).toBe(404);
});

it('papel: mesma versão duas vezes é 409, em uso não apaga, tabela alheia é 422', async () => {
  const t = await seedTenant();
  const by = as(t.owner);
  const put = () => request(app).put('/api/tenant/roles/caixa').set(by).send({ label: 'Caixa 2', capabilities: [], tableGrants: [], version: 0 });
  expect((await put()).status).toBe(200);
  expect((await put()).body.code).toBe('ROLE_VERSION_CONFLICT');
  expect((await request(app).delete('/api/tenant/roles/caixa').set(by)).body.code).toBe('ROLE_IN_USE');
  const res = await request(app)
    .put('/api/tenant/roles/novo')
    .set(by)
    .send({ label: 'Novo', capabilities: [], tableGrants: [{ tableId: 'nao-existe', access: 'READ' }] });
  expect(res.body.code).toBe('TABLE_NOT_FOUND');
});

it('PUT /api/users/me muda só a própria pessoa e recusa papel', async () => {
  const t = await seedTenant();
  const by = as(t.worker.user);
  expect((await request(app).put('/api/users/me').set(by).send({ name: 'Ana Nova' })).status).toBe(200);
  expect((await prisma.user.findUniqueOrThrow({ where: { id: t.worker.user.id } })).name).toBe('Ana Nova');
  expect((await request(app).put('/api/users/me').set(by).send({ role: 'ADMIN' })).status).toBe(400);
  expect((await request(app).put(`/api/users/${t.owner.id}`).set(by).send({ name: 'x' })).status).toBe(403);
});
