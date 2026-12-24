/**
 * BE-INCR-SEGUNDO-FATOR-LOGIN PR-6 (itens 34 a 38) — critérios 14 e 15 pelo app real (middleware + rota + serviço) sobre
 * o banco de teste.
 */
import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';
import prisma from '@/lib/prisma';
import { logger } from '@/lib/logger';
import * as totp from '@/lib/totp';
import { SecondFactorRepository } from '@/features/users/repositories/SecondFactorRepository';

const app = makeApp();
const ORIGEM = () => process.env.ALLOWED_ORIGIN || 'http://localhost:3000';
const PASSWORD = 'Passw0rd!';
const BASE = '/api/auth/second-factor';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

let seq = 0;
let ip = 0;
/** Um endereço por teste: o limite por IP do login é em memória e não pode vazar de um teste para o outro. */
let address = '10.0.0.1';

beforeAll(() => {
  pushTestSchema();
}, 120000);
beforeEach(() => {
  process.env.AUTH_TOTP_KEYS = `1:${Buffer.alloc(32, 7).toString('base64')}`;
  process.env.AUTH_TOTP_KEY_ACTIVE = '1';
  address = `10.6.${Math.floor(++ip / 250)}.${ip % 250}`;
});
afterEach(async () => {
  jest.restoreAllMocks();
  await prisma.tenantMembership.deleteMany();
  await resetDb();
});
afterAll(async () => {
  delete process.env.AUTH_TOTP_KEYS;
  delete process.env.AUTH_TOTP_KEY_ACTIVE;
  await disconnectDb();
});

type Line = { name: string; value: string; raw: string };
const cookies = (res: request.Response): Line[] =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []).map((raw) => {
    const [pair] = raw.split(';');
    return { name: pair.slice(0, pair.indexOf('=')), value: pair.slice(pair.indexOf('=') + 1), raw };
  });
const cookie = (res: request.Response, name: string) => cookies(res).filter((c) => c.name === name && c.value).pop();
const session = (res: request.Response) => `lumi_session=${cookie(res, 'lumi_session')!.value}`;
const device = (res: request.Response) => `lumi_td=${cookie(res, 'lumi_td')!.value}`;

const post = (path: string, body: object, jar = '', userAgent = UA) => {
  const req = request(app).post(path).set('X-Forwarded-For', address).set('Origin', ORIGEM()).set('User-Agent', userAgent);
  if (jar) req.set('Cookie', jar);
  return req.send(body);
};
const get = (path: string, jar: string) => request(app).get(path).set('X-Forwarded-For', address).set('Cookie', jar);
const login = (username: string, jar = '', password = PASSWORD) =>
  post('/api/auth/login', { identifier: username, password }, jar);

const now = () => Math.floor(Date.now() / 30000);
const codeFor = (secret: string, offset = 0) => totp.totpCode(secret, now() + offset);

async function account(prefix = 'aparelho') {
  const username = `${prefix}-${++seq}`;
  return seedUser({ username, password: await bcrypt.hash(PASSWORD, 4) });
}

/** Liga o fator pelas rotas. O código do passo anterior liga e deixa os passos atual e seguinte para o login. */
async function turnOn(username: string, jar: string) {
  const setup = await post(`${BASE}/setup`, { currentPassword: PASSWORD, phone: '11988887777' }, jar);
  const { secret, recoveryPhrase, confirmPositions } = setup.body.data;
  const words = (confirmPositions as number[]).map((position) => ({ position, word: recoveryPhrase[position - 1] }));
  const confirm = await post(`${BASE}/confirm`, { code: codeFor(secret, -1), words }, jar);
  expect(confirm.status).toBe(200);
  return { username, secret: secret as string, phrase: (recoveryPhrase as string[]).join(' '), jar: session(confirm) };
}
async function enabled() {
  const user = await account();
  const on = await turnOn(user.username, session(await login(user.username)));
  return { ...on, user };
}

/** Passo 1 (sem aparelho) e passo 2 com o código. `offset` dá um código ainda não gasto. */
async function enter(who: { username: string; secret: string }, extra: object = {}, userAgent = UA, offset = 0) {
  const first = await login(who.username);
  expect(first.body.data).toEqual({ secondFactorRequired: true });
  const mfa = `lumi_mfa=${cookie(first, 'lumi_mfa')!.value}`;
  return post('/api/auth/login/second-factor', { code: codeFor(who.secret, offset), ...extra }, mfa, userAgent);
}
async function remembered(who: { username: string; secret: string }, userAgent = UA, offset = 0) {
  const res = await enter(who, { rememberDevice: true }, userAgent, offset);
  expect(res.status).toBe(200);
  return { res, jar: device(res), key: cookie(res, 'lumi_td')!.value, session: session(res) };
}

describe('marcar o aparelho (item 35)', () => {
  it('grava só o resumo da chave; cookie httpOnly, Strict, /api/auth e 90 dias; a chave não sai no corpo, log nem trilha', async () => {
    const who = await enabled();
    const lines: string[] = [];
    for (const level of ['info', 'warn', 'error', 'event'] as const) {
      jest.spyOn(logger, level).mockImplementation((...args: unknown[]) => void lines.push(JSON.stringify(args)));
    }
    const { res, key } = await remembered(who);

    const line = cookie(res, 'lumi_td')!;
    expect(Number(/Max-Age=(\d+)/.exec(line.raw)![1])).toBe(7776000);
    for (const attr of ['HttpOnly', 'SameSite=Strict', 'Path=/api/auth']) expect(line.raw).toContain(attr);
    expect(Buffer.from(key, 'base64url')).toHaveLength(32);

    const rows = await prisma.userTrustedDevice.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId: who.user.id,
      keyHash: createHash('sha256').update(key).digest('hex'),
      label: 'Chrome · Windows',
      deletedAt: null,
    });
    const days = (rows[0].expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(90);

    const trail = JSON.stringify(await prisma.auditEvent.findMany(), (_k, v) => (typeof v === 'bigint' ? String(v) : v));
    expect(trail).toContain('second_factor.device_remembered');
    for (const secret of [key, rows[0].keyHash]) {
      expect(JSON.stringify(res.body)).not.toContain(secret);
      expect(trail).not.toContain(secret);
      expect(lines.join('\n')).not.toContain(secret);
    }
  });

  it.each([[{}], [{ rememberDevice: false }]])('sem marcar (%j): nenhum cookie e nenhuma linha', async (extra) => {
    const res = await enter(await enabled(), extra);
    expect(res.status).toBe(200);
    expect(cookie(res, 'lumi_td')).toBeUndefined();
    expect(await prisma.userTrustedDevice.count()).toBe(0);
  });

  it('User-Agent de fora não vira rótulo: só o vocabulário conhecido é gravado', async () => {
    await remembered(await enabled(), `<img src=x onerror=alert(1)> ${'A'.repeat(4000)}`);
    expect((await prisma.userTrustedDevice.findFirstOrThrow()).label).toBe('');
  });

  it('rememberDevice com a frase: 400 e nada muda (a frase desliga o fator)', async () => {
    const who = await enabled();
    const first = await login(who.username);
    const mfa = `lumi_mfa=${cookie(first, 'lumi_mfa')!.value}`;
    const res = await post('/api/auth/login/second-factor', { recoveryPhrase: who.phrase, rememberDevice: true }, mfa);
    expect(res.status).toBe(400);
    expect((await prisma.userSecondFactor.findFirstOrThrow()).deletedAt).toBeNull();
    expect(await prisma.userTrustedDevice.count()).toBe(0);
  });

  it('gravar o aparelho falha: a sessão sai e o aparelho não fica lembrado', async () => {
    const who = await enabled();
    jest.spyOn(SecondFactorRepository.prototype, 'createTrustedDevice').mockRejectedValueOnce(new Error('disco cheio'));
    const res = await enter(who, { rememberDevice: true });
    expect(res.status).toBe(200);
    expect(cookie(res, 'lumi_session')).toBeDefined();
    expect(cookie(res, 'lumi_td')).toBeUndefined();
    expect(await prisma.userTrustedDevice.count()).toBe(0);
  });

  it('a senha muda entre o código e a gravação: o aparelho não fica lembrado', async () => {
    const who = await enabled();
    const real = SecondFactorRepository.prototype.createTrustedDevice;
    jest.spyOn(SecondFactorRepository.prototype, 'createTrustedDevice').mockImplementationOnce(async function (
      this: SecondFactorRepository,
      data,
      tx,
    ) {
      await tx.user.update({ where: { id: data.userId }, data: { tokenVersion: { increment: 1 } } });
      return real.call(this, data, tx);
    });
    const res = await enter(who, { rememberDevice: true });
    expect(res.status).toBe(200);
    expect(cookie(res, 'lumi_td')).toBeUndefined();
    expect(await prisma.userTrustedDevice.count()).toBe(0);
  });
});

/** O passo 1 pede o código: mesma resposta, só o desafio, nenhuma sessão. */
async function asksForCode(username: string, jar: string) {
  const res = await login(username, jar);
  expect([res.status, res.body]).toEqual([200, { success: true, data: { secondFactorRequired: true } }]);
  expect(cookies(res).map((c) => c.name)).toEqual(['lumi_mfa']);
}
/** O passo 1 entra direto, sem desafio. */
async function skips(username: string, jar: string) {
  const res = await login(username, jar);
  expect(res.status).toBe(200);
  expect(res.body.data.user.username).toBe(username);
  expect(cookie(res, 'lumi_session')).toBeDefined();
  expect(cookie(res, 'lumi_mfa')).toBeUndefined();
  return res;
}

describe('pular o código (item 36)', () => {
  it('senha certa e aparelho lembrado: sessão direto, e o cookie segue valendo nas próximas', async () => {
    const who = await enabled();
    const mine = await remembered(who);
    await skips(who.username, mine.jar);
    await skips(who.username, mine.jar);
  });

  it('senha errada com o aparelho lembrado: a recusa de sempre', async () => {
    const who = await enabled();
    const mine = await remembered(who);
    const without = await login(who.username, '', 'errada');
    const withDevice = await login(who.username, mine.jar, 'errada');
    expect([withDevice.status, withDevice.body]).toEqual([401, without.body]);
    expect(cookies(withDevice)).toEqual([]);
  });

  it('cookie de outra conta ou com um caractere trocado: pede o código', async () => {
    const a = await enabled();
    const b = await enabled();
    const mine = await remembered(a);
    await asksForCode(b.username, mine.jar);
    await asksForCode(a.username, `lumi_td=${mine.key[0] === 'A' ? 'B' : 'A'}${mine.key.slice(1)}`);
    await skips(a.username, mine.jar);
  });

  it.each([
    ['vencido', { expiresAt: new Date(Date.now() - 1000) }],
    ['revogado', { deletedAt: new Date() }],
  ])('aparelho %s: pede o código', async (_nome, data) => {
    const who = await enabled();
    const mine = await remembered(who);
    await prisma.userTrustedDevice.updateMany({ data });
    await asksForCode(who.username, mine.jar);
  });

  it('entrar pelo aparelho lembrado não cancela o pedido de liberação aberto', async () => {
    const who = await enabled();
    const mine = await remembered(who);
    const inAnHour = new Date(Date.now() + 3600_000);
    await prisma.secondFactorResetRequest.create({
      data: {
        userId: who.user.id,
        status: 'PENDING',
        requestedBy: 'op',
        verifiedBy: 'conf',
        documentType: 'RG',
        checks: 'video',
        availableAt: inAnHour,
        expiresAt: new Date(inAnHour.getTime() + 3600_000),
      },
    });
    await skips(who.username, mine.jar);
    expect((await prisma.secondFactorResetRequest.findFirstOrThrow()).status).toBe('PENDING');
  });
});
