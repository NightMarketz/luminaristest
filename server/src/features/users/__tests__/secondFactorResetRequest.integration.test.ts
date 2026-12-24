/**
 * BE-INCR-SEGUNDO-FATOR-LOGIN PR-8, 2ª metade (itens 49 a 51; critérios 21, 22 e 27): o pedido de liberação cai quando
 * a conta cancela, entra com código ou frase, ou o fator é desligado; o estado mostra o pedido aberto. App real sobre o
 * banco de teste; o login é exercido pelo serviço (o mesmo método que o controller chama).
 */
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';
import prisma from '@/lib/prisma';
import * as totp from '@/lib/totp';
import { getFactory } from '@/lib/factory';
import { resetSecondFactorCli as run } from '@/jobs/resetSecondFactorCli';
import { SecondFactorStatusSchema } from '@/features/users/dtos/SecondFactorDto';
import { Role } from '@/features/users/public/user.types';
import type { UserContext } from '@/types/UserContext';

const app = makeApp();
const ORIGEM = () => process.env.ALLOWED_ORIGIN || 'http://localhost:3000';
const PASSWORD = 'Passw0rd!';
const PHONE = '11988887777';
const BASE = '/api/auth/second-factor';
const CANCEL = `${BASE}/reset-request/cancel`;
const HOUR = 3_600_000;
const service = () => getFactory().getSecondFactorService();

let seq = 0;
beforeAll(() => {
  pushTestSchema();
}, 120000);
beforeEach(() => {
  process.env.AUTH_TOTP_KEYS = `1:${Buffer.alloc(32, 7).toString('base64')}`;
  process.env.AUTH_TOTP_KEY_ACTIVE = '1';
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(async () => {
  jest.restoreAllMocks();
  await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS fail_trail');
  await prisma.tenantMembership.deleteMany();
  await resetDb();
});
afterAll(async () => {
  delete process.env.AUTH_TOTP_KEYS;
  delete process.env.AUTH_TOTP_KEY_ACTIVE;
  await disconnectDb();
});

const sessionCookie = (res: request.Response) =>
  ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])
    .filter((l) => l.startsWith('lumi_session='))
    .pop()
    ?.split(';')[0];
const as = (cookie: string) => ({ Cookie: cookie, Origin: ORIGEM() });
const post = (cookie: string, path: string, body: object) => request(app).post(path).set(as(cookie)).send(body);
const state = async (cookie: string) =>
  SecondFactorStatusSchema.parse((await request(app).get(BASE).set(as(cookie))).body.data);
const cancel = (cookie: string, currentPassword = PASSWORD) => post(cookie, CANCEL, { currentPassword });

const codeFor = (secret: string, offset = 0) => totp.totpCode(secret, Math.floor(Date.now() / 30000) + offset);
const wrongCode = (secret: string) => {
  const valid = [-1, 0, 1, 2].map((o) => codeFor(secret, o));
  return ['000000', '111111', '222222', '333333', '444444'].find((c) => !valid.includes(c))!;
};
const forgetCounter = (userId: string) => prisma.userSecondFactor.updateMany({ where: { userId }, data: { lastCounter: null } });

async function account() {
  const user = await seedUser({ username: `libera-${(seq += 1)}`, password: await bcrypt.hash(PASSWORD, 4) });
  const res = await request(app).post('/api/auth/login').send({ identifier: user.username, password: PASSWORD });
  const actor = {
    userId: user.id,
    id: user.id,
    username: user.username,
    role: Role.USER,
    userRole: Role.USER,
    actorKind: 'OWNER',
    tenantUserId: user.id,
  } as UserContext;
  return { id: user.id, email: user.email, cookie: sessionCookie(res)!, actor };
}

/** Liga o fator pelas rotas; `cookie` passa a ser a sessão reemitida. */
async function enable(a: { id: string; cookie: string }, phone: string | null = PHONE) {
  const setup = await post(a.cookie, `${BASE}/setup`, { currentPassword: PASSWORD, ...(phone ? { phone } : {}) });
  const { secret, recoveryPhrase, confirmPositions } = setup.body.data;
  const words = confirmPositions.map((position: number) => ({ position, word: recoveryPhrase[position - 1] }));
  const confirm = await post(a.cookie, `${BASE}/confirm`, { code: codeFor(secret), words });
  expect(confirm.status).toBe(200);
  a.cookie = sessionCookie(confirm)!;
  await forgetCounter(a.id);
  return { secret: secret as string, phrase: (recoveryPhrase as string[]).join(' ') };
}

const openRequest = async (a: { id: string; email: string }, now = new Date()) => {
  const checks = ['--operador', 'Operadora Um', '--conferente', 'Conferente Dois', '--documento', 'CNH'];
  const flags = ['--video', '--cnpj-confere', '--avisei-email', '--avisei-telefone'];
  expect(await run(['abrir', '--email', a.email, ...checks, ...flags], now)).toBe(0);
  return prisma.secondFactorResetRequest.findFirstOrThrow({ where: { userId: a.id, slot: 'open' } });
};
/** Pedido gravado direto, para conta sem fator (o comando não abre um). */
const seedRequest = (userId: string) =>
  prisma.secondFactorResetRequest.create({
    data: {
      userId,
      status: 'PENDING',
      requestedBy: 'Operadora Um',
      verifiedBy: 'Conferente Dois',
      documentType: 'CNH',
      checks: 'video',
      availableAt: new Date(Date.now() + 24 * HOUR),
      expiresAt: new Date(Date.now() + 192 * HOUR),
    },
  });
const efetivar = (id: string) =>
  run(['efetivar', '--pedido', id, '--operador', 'Operadora Um'], new Date(Date.now() + 25 * HOUR));
const requestRow = (id: string) => prisma.secondFactorResetRequest.findUniqueOrThrow({ where: { id } });
const events = async (eventType: string) =>
  (await prisma.auditEvent.findMany({ where: { eventType } })).map((e) => ({
    actorType: e.actorType,
    payload: JSON.parse(e.payload as string),
  }));
const cancelled = () => events('second_factor.reset_cancelled');
const challenge = async (userId: string) => ({
  userId,
  tokenVersion: (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).tokenVersion,
  rememberMe: false,
});

describe('estado (item 51; critério 27)', () => {
  it('mostra só requestedAt e availableAt do pedido aberto; vencido ou sem pedido é null', async () => {
    const a = await account();
    await enable(a);
    expect((await state(a.cookie)).resetRequest).toBeNull();

    const row = await openRequest(a);
    const res = await request(app).get(BASE).set(as(a.cookie));
    expect(res.body.data.resetRequest).toEqual({
      requestedAt: row.createdAt.toISOString(),
      availableAt: row.availableAt.toISOString(),
    });
    for (const leak of ['Operadora', 'Conferente', 'CNH', PHONE, a.email]) expect(res.text).not.toContain(leak);

    await prisma.secondFactorResetRequest.update({ where: { id: row.id }, data: { expiresAt: new Date() } });
    expect((await state(a.cookie)).resetRequest).toBeNull();
  });
});

describe('cancelar pela conta (item 49; critério 22)', () => {
  it('com a senha certa cancela (via SESSION), o estado volta a null e efetivar não desliga', async () => {
    const a = await account();
    await enable(a);
    const { id } = await openRequest(a);

    const res = await cancel(a.cookie);

    expect([res.status, res.body]).toEqual([200, { success: true }]);
    expect(await requestRow(id)).toMatchObject({ status: 'CANCELLED', closedBy: a.id, closeReason: 'SESSION' });
    expect(await cancelled()).toEqual([{ actorType: 'USER', payload: { userId: a.id, requestId: id, via: 'SESSION' } }]);
    expect((await state(a.cookie)).resetRequest).toBeNull();
    expect(await efetivar(id)).toBe(0);
    expect(await service().isEnabled(a.id)).toBe(true);
  });

  it('sem sessão é 401; sem pedido ou vencido é 409; id no corpo é 400; nada muda', async () => {
    const a = await account();
    await enable(a);
    const notFound = [409, 'SECOND_FACTOR_RESET_REQUEST_NOT_FOUND'];
    const none = await cancel(a.cookie);
    expect([none.status, none.body.code]).toEqual(notFound);

    const { id } = await openRequest(a);
    const anonymous = await request(app).post(CANCEL).set({ Origin: ORIGEM() }).send({ currentPassword: PASSWORD });
    expect(anonymous.status).toBe(401);
    expect((await post(a.cookie, CANCEL, { currentPassword: PASSWORD, requestId: id })).status).toBe(400);
    expect((await requestRow(id)).status).toBe('PENDING');

    await prisma.secondFactorResetRequest.update({ where: { id }, data: { expiresAt: new Date() } });
    const expired = await cancel(a.cookie);
    expect([expired.status, expired.body.code]).toEqual(notFound);
    expect((await requestRow(id)).status).toBe('PENDING');
    expect(await cancelled()).toEqual([]);
  });

  it('outra conta não cancela o pedido desta', async () => {
    const a = await account();
    await enable(a);
    const { id } = await openRequest(a);
    const other = await account();

    expect((await cancel(other.cookie)).status).toBe(409);
    expect((await requestRow(id)).status).toBe('PENDING');
  });

  it('senha errada é 400, não cancela e gasta o mesmo limite do desligar', async () => {
    const a = await account();
    await enable(a);
    const { id } = await openRequest(a);

    const wrong = await cancel(a.cookie, 'errada');
    expect([wrong.status, wrong.body.code]).toEqual([400, 'CURRENT_PASSWORD_INVALID']);
    for (let i = 0; i < 4; i += 1) {
      expect((await post(a.cookie, `${BASE}/disable`, { currentPassword: 'errada' })).status).toBe(400);
    }
    expect((await cancel(a.cookie)).status).toBe(429);
    expect((await requestRow(id)).status).toBe('PENDING');
  });

  it('contra efetivar ao mesmo tempo: um vencedor, um evento e o fator coerente', async () => {
    const a = await account();
    await enable(a);
    const { id } = await openRequest(a);
    jest.spyOn(service() as unknown as { checkPassword(): Promise<void> }, 'checkPassword').mockResolvedValue();

    const [mine] = await Promise.allSettled([service().cancelResetByOwner(a.actor, PASSWORD), efetivar(id)]);

    const { status } = await requestRow(id);
    const resets = await events('second_factor.reset');
    expect(resets.length + (await cancelled()).length).toBe(1);
    expect(mine.status).toBe(status === 'CANCELLED' ? 'fulfilled' : 'rejected');
    expect(await service().isEnabled(a.id)).toBe(status === 'CANCELLED');
    expect(resets.length).toBe(status === 'EXECUTED' ? 1 : 0);
  });
});

describe('entrar no meio da espera (item 50; critério 21)', () => {
  it('código errado não cancela; o certo cancela (via LOGIN) e efetivar não desliga', async () => {
    const a = await account();
    const { secret } = await enable(a);
    const { id } = await openRequest(a);

    await expect(service().loginWithCode(await challenge(a.id), wrongCode(secret))).rejects.toMatchObject({
      errorCode: 'SECOND_FACTOR_INVALID',
    });
    expect((await requestRow(id)).status).toBe('PENDING');

    await service().loginWithCode(await challenge(a.id), codeFor(secret));

    expect(await requestRow(id)).toMatchObject({ status: 'CANCELLED', closeReason: 'LOGIN' });
    expect(await cancelled()).toEqual([{ actorType: 'USER', payload: { userId: a.id, requestId: id, via: 'LOGIN' } }]);
    expect(await efetivar(id)).toBe(0);
    expect(await service().isEnabled(a.id)).toBe(true);
  });

  it('a frase certa cancela (via LOGIN); a errada não', async () => {
    const a = await account();
    const { phrase } = await enable(a);
    const { id } = await openRequest(a);

    await expect(service().loginWithPhrase(await challenge(a.id), 'abacate '.repeat(12))).rejects.toBeDefined();
    expect((await requestRow(id)).status).toBe('PENDING');

    await service().loginWithPhrase(await challenge(a.id), phrase);

    expect(await requestRow(id)).toMatchObject({ status: 'CANCELLED', closeReason: 'LOGIN' });
  });

  it('login de conta sem fator entra e não mexe no pedido', async () => {
    const a = await account();
    const { id } = await seedRequest(a.id);

    const res = await request(app).post('/api/auth/login').send({ identifier: a.actor.username, password: PASSWORD });

    expect(res.status).toBe(200);
    expect((await requestRow(id)).status).toBe('PENDING');
    expect(await cancelled()).toEqual([]);
  });
});

describe('todo caminho que desliga o fator fecha o pedido (lacuna L-20261224-122125-94e3)', () => {
  it('desligar e ligar de novo: passadas as 24 h, efetivar não desliga o fator novo', async () => {
    const a = await account();
    await enable(a);
    const { id } = await openRequest(a);

    const off = await post(a.cookie, `${BASE}/disable`, { currentPassword: PASSWORD });
    a.cookie = sessionCookie(off)!;
    await enable(a, null); // o telefone ficou guardado

    expect(await efetivar(id)).toBe(0);
    expect(await service().isEnabled(a.id)).toBe(true);
    expect(await requestRow(id)).toMatchObject({ status: 'CANCELLED', closeReason: 'DISABLED' });
    expect(await cancelled()).toEqual([{ actorType: 'USER', payload: { userId: a.id, requestId: id, via: 'DISABLED' } }]);
  });

  it('a liberação pela Luminaris também fecha o pedido da conta liberada', async () => {
    const a = await account();
    await enable(a);
    const { id } = await openRequest(a);
    // O pedido nasceu quando a conta era dona; depois ela virou funcionária.
    const boss = await account();
    await prisma.tenantMembership.create({
      data: { tenantUserId: boss.id, memberUserId: a.id, status: 'ACTIVE', invitedById: boss.id },
    });
    const admin = await account();

    await service().resetByAdmin({ ...admin.actor, role: Role.ADMIN, userRole: Role.ADMIN }, a.id, PASSWORD);

    expect(await requestRow(id)).toMatchObject({ status: 'CANCELLED', closedBy: admin.id, closeReason: 'DISABLED' });
    expect((await cancelled())[0].payload).toEqual({ userId: a.id, requestId: id, via: 'DISABLED' });
  });
});

describe('sem a trilha, nada vale (mesma transação)', () => {
  const breakTrail = () =>
    prisma.$executeRawUnsafe(
      `CREATE TRIGGER fail_trail BEFORE INSERT ON audit_events WHEN NEW.eventType = 'second_factor.reset_cancelled'
       BEGIN SELECT RAISE(ABORT, 'trilha fora'); END`,
    );

  it('cancelar, entrar e desligar desfazem tudo quando o evento do cancelamento não grava', async () => {
    const a = await account();
    const { secret, phrase } = await enable(a);
    const { id } = await openRequest(a);
    await breakTrail();

    expect((await cancel(a.cookie)).status).toBeGreaterThanOrEqual(500);
    await expect(service().loginWithCode(await challenge(a.id), codeFor(secret))).rejects.toBeDefined();
    await expect(service().loginWithPhrase(await challenge(a.id), phrase)).rejects.toBeDefined();
    await expect(service().disable(a.actor, PASSWORD)).rejects.toBeDefined();

    expect((await requestRow(id)).status).toBe('PENDING');
    expect(await service().isEnabled(a.id)).toBe(true);
    // O contador do código não foi gasto: o rollback levou o `consume` junto.
    expect((await prisma.userSecondFactor.findFirstOrThrow({ where: { userId: a.id } })).lastCounter).toBeNull();
  });
});
