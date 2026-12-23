/** USUARIOS-DO-TENANT UT-2.2 (item 14) — quem tem vínculo não se apaga; funcionário não vira ADMIN. */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import { Role } from '@/features/users/models/User.model';
import { app, publicApp, as, createRole, createInvite, seedMember, acceptBody } from './tenantHttp';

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

async function seed() {
  const admin = await seedUser({ username: 'admin', role: Role.ADMIN });
  const owner = await seedUser({ username: 'dono' });
  const role = await createRole(owner, 'caixa');
  const { user } = await seedMember(owner, 'ana', role.id);
  return { admin, owner, member: user };
}

it('apagar funcionário ou dono com funcionário é 409 e nada muda', async () => {
  const t = await seed();
  for (const target of [t.member, t.owner]) {
    const res = await request(app).delete(`/api/users/${target.id}`).set(as(t.admin));
    expect([res.status, res.body.code]).toEqual([409, 'USER_HAS_TENANT_MEMBERSHIP']);
  }
  expect(await prisma.user.count()).toBe(3);
});

it('promover funcionário a ADMIN é 409', async () => {
  const t = await seed();
  const res = await request(app).put(`/api/users/${t.member.id}`).set(as(t.admin)).send({ role: Role.ADMIN });
  expect([res.status, res.body.code]).toEqual([409, 'MEMBER_CANNOT_HOLD_PLATFORM_ROLE']);
  expect((await prisma.user.findUniqueOrThrow({ where: { id: t.member.id } })).role).toBe('USER');
});

it('apagar dono só com convite pendente leva papéis e convites; o link passa a 404', async () => {
  const admin = await seedUser({ username: 'admin', role: Role.ADMIN });
  const owner = await seedUser({ username: 'dono' });
  const other = await seedUser({ username: 'outro' });
  const { token } = await createInvite(owner, (await createRole(owner, 'caixa')).id);
  await createInvite(other, (await createRole(other, 'caixa')).id);

  expect((await request(app).delete(`/api/users/${owner.id}`).set(as(admin))).status).toBe(200);

  expect(await prisma.tenantRole.count({ where: { tenantUserId: owner.id } })).toBe(0);
  expect(await prisma.tenantInvite.count({ where: { tenantUserId: owner.id } })).toBe(0);
  expect(await prisma.tenantInvite.count({ where: { tenantUserId: other.id } })).toBe(1);
  expect((await request(publicApp).get('/api/tenant-invites/preview').query({ token })).status).toBe(404);
  const accepted = await request(publicApp).post('/api/tenant-invites/accept').send(acceptBody(token, 'ana'));
  expect([accepted.status, accepted.body.code]).toEqual([404, 'INVITE_NOT_FOUND']);
});
