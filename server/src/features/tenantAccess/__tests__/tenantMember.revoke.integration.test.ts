/** USUARIOS-DO-TENANT UT-2.2 — desligar (F-UT-10 a): 401 na próxima requisição; o User e a trilha ficam. */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import { app, as, createRole, seedMember } from './tenantHttp';

beforeAll(() => pushTestSchema(), 120000);
afterEach(async () => {
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

it('o token do funcionário cai na requisição seguinte; repetir é 409', async () => {
  const owner = await seedUser({ username: 'dono' });
  const role = await createRole(owner, 'caixa');
  const { user, membership } = await seedMember(owner, 'ana', role.id);
  const session = as(user);
  expect((await request(app).get('/api/tenant/me').set(session)).body.data).toMatchObject({ actorKind: 'MEMBER', roleKeys: ['caixa'] });

  const revoke = (version: number) =>
    request(app).post(`/api/tenant/members/${membership.id}/revoke`).set(as(owner)).send({ version, reason: 'saiu da loja' });
  expect((await revoke(7)).body.code).toBe('MEMBER_VERSION_CONFLICT');
  expect((await request(app).get('/api/tenant/me').set(session)).status).toBe(200);
  expect((await revoke(0)).status).toBe(200);

  expect((await request(app).get('/api/tenant/me').set(session)).status).toBe(401);
  expect((await revoke(1)).body.code).toBe('MEMBER_ALREADY_REVOKED');
  expect(await prisma.user.count({ where: { id: user.id } })).toBe(1);
  expect(await prisma.auditEvent.count({ where: { scopeUserId: owner.id, eventType: 'tenant.member.revoked' } })).toBe(1);
});
