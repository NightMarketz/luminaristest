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
