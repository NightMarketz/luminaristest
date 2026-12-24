/**
 * BE-INCR-SEGUNDO-FATOR-LOGIN PR-4 (item 25, critério 9): a Luminaris libera o fator de um funcionário ativo. App real
 * (middleware + gate + rota + serviço) sobre o banco de teste.
 */
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import type { UserContext } from '@/types/UserContext';
import * as totp from '@/lib/totp';
import { SecondFactorSetupResponseSchema } from '@/features/users/dtos/SecondFactorDto';
import { Role } from '@/features/users/public/user.types';

const app = makeApp();
const ORIGEM = () => process.env.ALLOWED_ORIGIN || 'http://localhost:3000';
const PASSWORD = 'Passw0rd!';
const BASE = '/api/auth/second-factor';
const resetPath = (id: string) => `/api/users/${id}/second-factor/reset`;

let seq = 0;
beforeAll(() => {
  pushTestSchema();
}, 120000);
beforeEach(() => {
  process.env.AUTH_TOTP_KEYS = `1:${Buffer.alloc(32, 7).toString('base64')}`;
  process.env.AUTH_TOTP_KEY_ACTIVE = '1';
});
afterEach(async () => {
  await prisma.tenantMembership.deleteMany();
  await resetDb();
});
afterAll(async () => {
  delete process.env.AUTH_TOTP_KEYS;
  delete process.env.AUTH_TOTP_KEY_ACTIVE;
  await disconnectDb();
});

const sessionCookie = (res: request.Response) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []).filter((l) => l.startsWith('lumi_session=')).pop()!.split(';')[0];
const post = (jar: string, path: string, body: object) =>
  request(app).post(path).set({ Cookie: jar, Origin: ORIGEM() }).send(body);
const me = async (jar: string) => (await request(app).get('/api/auth/me').set('Cookie', jar)).status;

async function account(role: Role = Role.USER, bossId?: string) {
  const username = `reset-${++seq}`;
  const user = await seedUser({ username, role, password: await bcrypt.hash(PASSWORD, 4) });
  if (bossId) {
    await prisma.tenantMembership.create({
      data: { tenantUserId: bossId, memberUserId: user.id, status: 'ACTIVE', invitedById: bossId },
    });
  }
  const res = await request(app).post('/api/auth/login').send({ identifier: username, password: PASSWORD });
  return { ...user, jar: sessionCookie(res) };
}

async function enable(user: { jar: string }, phone: string | null = '11988887777') {
  const setup = await post(user.jar, `${BASE}/setup`, { currentPassword: PASSWORD, ...(phone ? { phone } : {}) });
  const data = SecondFactorSetupResponseSchema.parse(setup.body.data);
  const words = data.confirmPositions.map((position) => ({ position, word: data.recoveryPhrase[position - 1] }));
  const code = totp.totpCode(data.secret, Math.floor(Date.now() / 30000));
  const confirm = await post(user.jar, `${BASE}/confirm`, { code, words });
  expect(confirm.status).toBe(200);
  user.jar = sessionCookie(confirm);
}
const on = (userId: string) => prisma.userSecondFactor.count({ where: { userId, deletedAt: null, enabledAt: { not: null } } });

/** Dono com um funcionário de fator ligado, e um ADMIN da Luminaris. */
async function cast() {
  const boss = await account();
  const member = await account(Role.USER, boss.id);
  await enable(member, null);
  const admin = await account(Role.ADMIN);
  return { boss, member, admin };
}

describe('liberação do funcionário pela Luminaris (item 25, critério 9)', () => {
  it('ADMIN com a própria senha: fator desligado, sessões do alvo caem, trilha no escopo do dono', async () => {
    const { boss, member, admin } = await cast();
    const res = await post(admin.jar, resetPath(member.id), { currentPassword: PASSWORD });
    expect([res.status, res.body]).toEqual([200, { success: true }]);
    expect(await on(member.id)).toBe(0);
    expect(await me(member.jar)).toBe(401);
    expect(await me(admin.jar)).toBe(200);
    const events = await prisma.auditEvent.findMany({ where: { eventType: 'second_factor.reset' } });
    expect(events.map((e) => [e.scopeUserId, e.actorUserId, e.targetId])).toEqual([[boss.id, admin.id, member.id]]);
    expect(JSON.parse(String(events[0].payload))).toEqual({ userId: member.id, via: 'ADMIN' });
  });

  it('USER comum e o próprio dono do salão: 403, fator segue ligado', async () => {
    const { boss, member } = await cast();
    const stranger = await account();
    for (const actor of [stranger, boss]) {
      expect((await post(actor.jar, resetPath(member.id), { currentPassword: PASSWORD })).status).toBe(403);
    }
    expect(await on(member.id)).toBe(1);
  });

  it('funcionário não alcança a rota', async () => {
    const { boss, member } = await cast();
    const colleague = await account(Role.USER, boss.id);
    const res = await post(colleague.jar, resetPath(member.id), { currentPassword: PASSWORD });
    expect([res.status, res.body.code]).toEqual([403, 'MEMBER_ROUTE_NOT_ENABLED']);
    expect(await on(member.id)).toBe(1);
  });

  it.each([
    ['dono de dados', Role.USER],
    ['outro ADMIN', Role.ADMIN],
    ['PLATFORM_ADMIN', 'PLATFORM_ADMIN' as Role],
  ])('alvo %s: 409 SECOND_FACTOR_RESET_NEEDS_REQUEST e o fator segue ligado', async (_name, role) => {
    const target = await account(role);
    await enable(target);
    const admin = await account(Role.ADMIN);
    const res = await post(admin.jar, resetPath(target.id), { currentPassword: PASSWORD });
    expect([res.status, res.body.code]).toEqual([409, 'SECOND_FACTOR_RESET_NEEDS_REQUEST']);
    expect(await on(target.id)).toBe(1);
  });

  it('vínculo desligado não é funcionário ativo: 409', async () => {
    const { member, admin } = await cast();
    await prisma.tenantMembership.updateMany({ where: { memberUserId: member.id }, data: { status: 'REVOKED' } });
    const res = await post(admin.jar, resetPath(member.id), { currentPassword: PASSWORD });
    expect(res.body.code).toBe('SECOND_FACTOR_RESET_NEEDS_REQUEST');
    expect(await on(member.id)).toBe(1);
  });

  it('id que não existe: 404; alvo sem fator: 409; corpo errado: 400', async () => {
    const { boss, admin } = await cast();
    const plain = await account(Role.USER, boss.id);
    expect((await post(admin.jar, resetPath('nao-existe'), { currentPassword: PASSWORD })).status).toBe(404);
    const off = await post(admin.jar, resetPath(plain.id), { currentPassword: PASSWORD });
    expect([off.status, off.body.code]).toEqual([409, 'SECOND_FACTOR_NOT_ENABLED']);
    expect((await post(admin.jar, resetPath(plain.id), {})).status).toBe(400);
  });

  it('senha errada: 400 sem efeito, e a 6ª em 1 h é 429, somada às outras rotas com senha', async () => {
    const { member, admin } = await cast();
    for (let i = 0; i < 4; i++) {
      const res = await post(admin.jar, resetPath(member.id), { currentPassword: 'x' });
      expect([res.status, res.body.code]).toEqual([400, 'CURRENT_PASSWORD_INVALID']);
    }
    expect(await me(admin.jar)).toBe(200);
    expect((await post(admin.jar, `${BASE}/disable`, { currentPassword: 'x' })).status).toBe(400);
    expect((await post(admin.jar, resetPath(member.id), { currentPassword: PASSWORD })).status).toBe(429);
    expect(await on(member.id)).toBe(1);
  });
});

describe('GET /api/users/:id diz ao ADMIN se o alvo é funcionário ativo (item 31)', () => {
  const view = (jar: string, id: string) => request(app).get(`/api/users/${id}`).set('Cookie', jar);

  it('ADMIN: true no funcionário ativo; false no dono, em outro ADMIN, em si mesmo e no vínculo desligado', async () => {
    const boss = await account();
    const member = await account(Role.USER, boss.id);
    const admin = await account(Role.ADMIN);
    const other = await account(Role.ADMIN);
    expect((await view(admin.jar, member.id)).body.data.secondFactorResetAllowed).toBe(true);
    for (const target of [boss, other, admin]) {
      expect((await view(admin.jar, target.id)).body.data.secondFactorResetAllowed).toBe(false);
    }
    await prisma.tenantMembership.updateMany({ where: { memberUserId: member.id }, data: { status: 'REVOKED' } });
    expect((await view(admin.jar, member.id)).body.data.secondFactorResetAllowed).toBe(false);
  });

  it('a regra não responde a quem não libera: nem USER, nem quem age como funcionário', async () => {
    const boss = await account();
    const member = await account(Role.USER, boss.id);
    const service = getFactory().getSecondFactorService();
    const actor = { userId: boss.id, tenantUserId: boss.id, username: 'x', role: Role.USER } as UserContext; // atalho: a regra só lê estes
    for (const who of [actor, { ...actor, role: Role.ADMIN, actorKind: 'MEMBER' as const }, null]) {
      expect(await service.resetAllowedFor(who, member.id, Role.USER)).toBeUndefined();
    }
  });

  it('quem não é ADMIN não recebe o campo, nem como false', async () => {
    const boss = await account();
    const member = await account(Role.USER, boss.id);
    for (const id of [boss.id, member.id]) {
      const res = await view(boss.jar, id);
      expect(JSON.stringify(res.body)).not.toContain('secondFactorResetAllowed');
    }
    const own = await request(app).get('/api/users/me').set('Cookie', boss.jar);
    expect(JSON.stringify(own.body)).not.toContain('secondFactorResetAllowed');
  });
});
