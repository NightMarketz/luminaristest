/** USUARIOS-DO-TENANT UT-2 — prévia e aceite pelo app completo: sem sessão, só esses dois; recusa não entrega e-mail. */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import { acceptBody, app, as, createInvite, createRole, seedMember } from './tenantHttp';

// O limitador conta por IP e vive no módulo: cada chamada em grupo usa o seu IP.
let ip = 0;
const from = () => ({ 'X-Forwarded-For': `10.1.0.${++ip}` });
const preview = (token: string) => request(app).get('/api/tenant-invites/preview').query({ token }).set(from());
const accept = (body: object) => request(app).post('/api/tenant-invites/accept').set(from()).send(body);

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

async function seedInvite() {
  const owner = await seedUser({ username: 'dono' });
  const role = await createRole(owner, 'caixa');
  return { owner, role, ...(await createInvite(owner, role.id)) };
}

it('prévia e aceite respondem sem sessão', async () => {
  const { token } = await seedInvite();
  expect((await preview(token)).status).toBe(200);
  expect((await accept(acceptBody(token, 'ana'))).status).toBe(201);
  expect(await prisma.tenantMembership.count()).toBe(1);
});

type Seeded = Awaited<ReturnType<typeof seedInvite>>;
const update = (id: string, data: object) => prisma.tenantInvite.update({ where: { id }, data });

it.each<[string, number, string, (s: Seeded) => Promise<string>]>([
  ['inexistente', 404, 'INVITE_NOT_FOUND', async () => 'x'.repeat(43)],
  ['vencido', 404, 'INVITE_NOT_FOUND', async (s) => {
    await update(s.id, { expiresAt: new Date(Date.now() - 1000) });
    return s.token;
  }],
  ['já usado', 409, 'INVITE_ALREADY_USED', async (s) => {
    expect((await accept(acceptBody(s.token, 'primeira'))).status).toBe(201);
    return s.token;
  }],
  ['cancelado pelo dono', 404, 'INVITE_NOT_FOUND', async (s) => {
    const res = await request(app).post(`/api/tenant/invites/${s.id}/cancel`).set(as(s.owner));
    expect(res.status).toBeLessThan(300);
    return s.token;
  }],
  ['de quem perdeu o acesso', 404, 'INVITE_NOT_FOUND', async (s) => {
    const { user, membership } = await seedMember(s.owner, 'gerente', s.role.id);
    await prisma.tenantMembership.update({ where: { id: membership.id }, data: { status: 'REVOKED' } });
    await update(s.id, { createdById: user.id });
    return s.token;
  }],
])('convite %s: mesma recusa com e-mail cadastrado ou livre', async (_caso, status, code, arrange) => {
  const seeded = await seedInvite();
  const known = await seedUser({ username: 'jaexiste' });
  const token = await arrange(seeded);
  const users = await prisma.user.count();

  const taken = await accept({ ...acceptBody(token, 'nova'), email: known.email, username: known.username });
  const free = await accept(acceptBody(token, 'nova'));
  expect([taken.status, taken.body.code]).toEqual([status, code]);
  expect([free.status, free.body]).toEqual([taken.status, taken.body]);
  const seen = await preview(token);
  expect([seen.status, seen.body.code]).toEqual([status, code]);
  expect(await prisma.user.count()).toBe(users);
});

it.each<['get' | 'post' | 'put' | 'patch' | 'delete', string]>([
  ['post', '/api/tenant-invites/preview'],
  ['delete', '/api/tenant-invites/preview'],
  ['get', '/api/tenant-invites/accept'],
  ['put', '/api/tenant-invites/accept'],
  ['patch', '/api/tenant-invites/accept'],
  ['delete', '/api/tenant-invites/accept'],
  ['get', '/api/tenant-invites'],
  ['post', '/api/tenant-invites'],
  ['get', '/api/tenant-invites/preview/outro'],
  ['post', '/api/tenant-invites/accept/outro'],
  ['get', '/api/tenant-invites/outro'],
])('%s %s sem sessão: 401', async (method, path) => {
  expect((await request(app)[method](path)).status).toBe(401);
});
