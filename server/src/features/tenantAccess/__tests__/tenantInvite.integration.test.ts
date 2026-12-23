/** USUARIOS-DO-TENANT UT-2.1 — convite: teto (F-UT-11), URL só na criação, cancelar e revalidar quem criou. */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import { acceptBody, app, as, createInvite, createRole, publicApp, seedMember } from './tenantHttp';

beforeAll(() => {
  process.env.TENANT_MEMBERS_ENABLED = 'true';
  return pushTestSchema();
}, 120000);
afterEach(async () => {
  delete process.env.TENANT_MAX_MEMBERS;
  await resetDb();
});
afterAll(async () => {
  delete process.env.TENANT_MEMBERS_ENABLED;
  await disconnectDb();
});

it('teto=2: o 3º convite é 409 e cancelar libera a vaga', async () => {
  process.env.TENANT_MAX_MEMBERS = '2';
  const owner = await seedUser({ username: 'dono' });
  const role = await createRole(owner, 'caixa');
  const first = await createInvite(owner, role.id);
  await createInvite(owner, role.id);
  const third = () => request(app).post('/api/tenant/invites').set(as(owner)).send({ roleIds: [role.id], unitIds: null });
  expect((await third()).body.code).toBe('MEMBER_LIMIT_REACHED');

  const cancel = () => request(app).post(`/api/tenant/invites/${first.id}/cancel`).set(as(owner));
  expect((await cancel()).status).toBe(200);
  expect((await cancel()).body.code).toBe('INVITE_NOT_PENDING');
  expect((await third()).status).toBe(201);
});

it('a lista não traz token nem hash', async () => {
  const owner = await seedUser({ username: 'dono' });
  const role = await createRole(owner, 'caixa');
  const { id, token } = await createInvite(owner, role.id);
  const res = await request(app).get('/api/tenant/invites').set(as(owner));
  const hash = (await prisma.tenantInvite.findUniqueOrThrow({ where: { id } })).tokenHash;
  expect(res.body.data).toHaveLength(1);
  expect(res.text).not.toContain(token);
  expect(res.text).not.toContain(hash);
});

it('papel de outro dono é 422 e unidade que não é do dono é 422', async () => {
  const owner = await seedUser({ username: 'dono' });
  const other = await seedUser({ username: 'outro' });
  const mine = await createRole(owner, 'caixa');
  const theirs = await createRole(other, 'caixa');
  const post = (body: object) => request(app).post('/api/tenant/invites').set(as(owner)).send(body);
  expect((await post({ roleIds: [theirs.id], unitIds: null })).body.code).toBe('ROLE_NOT_FOUND');
  expect((await post({ roleIds: [mine.id], unitIds: ['nao-existe'] })).body.code).toBe('UNIT_NOT_FOUND');
});

it('convite de gerente desligado deixa de valer', async () => {
  const owner = await seedUser({ username: 'dono' });
  const boss = await createRole(owner, 'gerente', ['members.manage', 'sales.operate']);
  const clerk = await createRole(owner, 'caixa');
  const manager = await seedMember(owner, 'gil', boss.id);
  const { token } = await createInvite(manager.user, clerk.id);
  const revoke = await request(app).post(`/api/tenant/members/${manager.membership.id}/revoke`).set(as(owner)).send({ version: 0 });
  expect(revoke.status).toBe(200);
  const res = await request(publicApp).post('/api/tenant-invites/accept').send(acceptBody(token, 'ana'));
  expect(res.body.code).toBe('INVITE_NOT_FOUND');
});
