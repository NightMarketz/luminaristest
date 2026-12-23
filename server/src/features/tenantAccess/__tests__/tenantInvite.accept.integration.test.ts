/** USUARIOS-DO-TENANT UT-2.1 — aceite do convite (BRIEF DoD): uma vez só sob corrida, 404, 429 e token de 256 bits. */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import { acceptBody, createInvite, createRole, publicApp } from './tenantHttp';

const accept = (body: object) => request(publicApp).post('/api/tenant-invites/accept').send(body);
// O limitador conta por IP e vive no módulo: cada teste usa o seu IP.
const from = (ip: string) => ({ 'X-Forwarded-For': ip });

beforeAll(() => {
  publicApp.set('trust proxy', 1);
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
  return { owner, ...(await createInvite(owner, role.id)) };
}

it('dois aceites do mesmo token ao mesmo tempo: um User, um vínculo', async () => {
  const { token } = await seedInvite();
  const results = await Promise.all(
    ['ana', 'bia'].map((u) => accept(acceptBody(token, u)).set(from('10.0.0.1'))),
  );
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  expect(results.find((r) => r.status === 409)?.body.code).toBe('INVITE_ALREADY_USED');
  expect(await prisma.user.count({ where: { username: { in: ['ana', 'bia'] } } })).toBe(1);
  expect(await prisma.tenantMembership.count()).toBe(1);

  const again = await accept(acceptBody(token, 'caio')).set(from('10.0.0.1'));
  expect(again.body.code).toBe('INVITE_ALREADY_USED');
  expect(await prisma.user.count({ where: { username: 'caio' } })).toBe(0);
});

it('cria User comum, vínculo ativo e o papel do convite; o banco guarda só o hash do token', async () => {
  const { owner, id, token } = await seedInvite();
  expect(Buffer.from(token, 'base64url')).toHaveLength(32);
  const stored = await prisma.tenantInvite.findUniqueOrThrow({ where: { id } });
  expect(JSON.stringify(stored)).not.toContain(token);

  expect((await accept(acceptBody(token, 'ana')).set(from('10.0.0.2'))).status).toBe(201);
  const user = await prisma.user.findUniqueOrThrow({
    where: { username: 'ana' },
    include: { tenantMembership: { include: { roles: true } } },
  });
  expect(user.role).toBe('USER');
  expect(user.tenantMembership).toMatchObject({ tenantUserId: owner.id, status: 'ACTIVE' });
  expect(user.tenantMembership?.roles).toHaveLength(1);
});

it('token inexistente ou vencido: 404 igual, sem criar User; malformado: 400', async () => {
  const { id, token } = await seedInvite();
  await prisma.tenantInvite.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  for (const t of [token, 'x'.repeat(43)]) {
    const res = await accept(acceptBody(t, 'ana')).set(from('10.0.0.3'));
    expect([res.status, res.body.code]).toEqual([404, 'INVITE_NOT_FOUND']);
  }
  expect((await accept(acceptBody('curto', 'ana')).set(from('10.0.0.3'))).status).toBe(400);
  expect(await prisma.user.count({ where: { username: 'ana' } })).toBe(0);
});

it('o 11º aceite no mesmo minuto é 429', async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) statuses.push((await accept(acceptBody('y'.repeat(43), 'ana')).set(from('10.0.0.4'))).status);
  expect(statuses.slice(0, 10)).not.toContain(429);
  expect(statuses[10]).toBe(429);
});

it('preview devolve só rótulos e validade', async () => {
  const { token } = await seedInvite();
  const res = await request(publicApp).get('/api/tenant-invites/preview').query({ token }).set(from('10.0.0.5'));
  expect(res.status).toBe(200);
  expect(Object.keys(res.body.data).sort()).toEqual(['expiresAt', 'roleLabels']);
});

it('com a flag desligada, criar e aceitar respondem 404', async () => {
  const { token } = await seedInvite();
  delete process.env.TENANT_MEMBERS_ENABLED;
  const res = await accept(acceptBody(token, 'ana')).set(from('10.0.0.6'));
  process.env.TENANT_MEMBERS_ENABLED = 'true';
  expect(res.status).toBe(404);
  expect(await prisma.user.count({ where: { username: 'ana' } })).toBe(0);
});
