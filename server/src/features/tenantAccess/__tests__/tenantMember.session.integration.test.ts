/** USUARIOS-DO-TENANT UT-2 — a sessão do funcionário: cookie do login real, troca de senha e desligamento (item 12). */
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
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

const newPassword = () => `Aa1${randomBytes(6).toString('hex')}`;
const tokenVersion = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).tokenVersion;

async function seed() {
  const owner = await seedUser({ username: 'dono' });
  const role = await createRole(owner, 'gerente', ['members.manage']);
  return { owner, ...(await seedMember(owner, 'ana', role.id)) };
}

async function login(username: string, password: string) {
  const res = await request(app).post('/api/auth/login').send({ identifier: username, password });
  expect(res.status).toBe(200);
  const line = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('lumi_session='))!;
  return { Cookie: line.split(';')[0], Origin: process.env.ALLOWED_ORIGIN || 'http://localhost:3000' };
}

const members = (session: Record<string, string>) => request(app).get('/api/tenant/members').set(session);

it('desligar soma 1 ao tokenVersion do funcionário', async () => {
  const t = await seed();
  const before = await tokenVersion(t.user.id);
  const res = await request(app).post(`/api/tenant/members/${t.membership.id}/revoke`).set(as(t.owner)).send({ version: 0 });
  expect(res.status).toBe(200);
  expect(await tokenVersion(t.user.id)).toBe(before + 1);
});

it('login, uso, troca de senha e desligamento com o cookie da resposta', async () => {
  const t = await seed();
  const [first, second] = [newPassword(), newPassword()];
  await prisma.user.update({ where: { id: t.user.id }, data: { password: await bcrypt.hash(first, 4) } });

  const old = await login('ana', first);
  expect((await members(old)).status).toBe(200);

  const changed = await request(app).put('/api/users/me').set(old).send({ password: second, currentPassword: first });
  expect(changed.status).toBe(200);
  expect((await members(old)).status).toBe(401);

  const current = await login('ana', second);
  expect((await members(current)).status).toBe(200);
  const revoked = await request(app).post(`/api/tenant/members/${t.membership.id}/revoke`).set(as(t.owner)).send({ version: 0 });
  expect(revoked.status).toBe(200);
  expect((await members(current)).status).toBe(401);
});
