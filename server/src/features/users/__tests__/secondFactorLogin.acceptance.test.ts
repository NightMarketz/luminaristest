/**
 * BE-INCR-SEGUNDO-FATOR-LOGIN PR-4 (itens 21 a 24, 27 e 28) — critérios 2, 3, 4, 6, 7, 8, 10, 11, 12, 16 e 19 pelo app
 * real (middleware + rota + serviço) sobre o banco de teste.
 */
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';
import prisma from '@/lib/prisma';
import { logger } from '@/lib/logger';
import * as totp from '@/lib/totp';
import { SecondFactorRepository } from '@/features/users/repositories/SecondFactorRepository';
import {
  LoginSecondFactorResponseSchema,
  SecondFactorChallengeResponseSchema,
  SecondFactorConfirmResponseSchema,
  SecondFactorSetupResponseSchema,
} from '@/features/users/dtos/SecondFactorDto';

const app = makeApp();
const ORIGEM = () => process.env.ALLOWED_ORIGIN || 'http://localhost:3000';
const PASSWORD = 'Passw0rd!';
const STEP2 = '/api/auth/login/second-factor';
const BASE = '/api/auth/second-factor';

let seq = 0;
let ip = 0;
/** Um endereço por teste: o limite por IP do login é em memória e não pode vazar de um teste para o outro. */
let address = '10.0.0.1';

const keys = () => {
  process.env.AUTH_TOTP_KEYS = `1:${Buffer.alloc(32, 7).toString('base64')}`;
  process.env.AUTH_TOTP_KEY_ACTIVE = '1';
};
beforeAll(() => {
  pushTestSchema();
}, 120000);
beforeEach(() => {
  keys();
  address = `10.1.${Math.floor(++ip / 250)}.${ip % 250}`;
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
const maxAge = (line: Line) => Number(/Max-Age=(\d+)/.exec(line.raw)![1]);

const post = (path: string, body: object, jar = '', origin: string | undefined = ORIGEM()) => {
  const req = request(app).post(path).set('X-Forwarded-For', address);
  if (jar) req.set('Cookie', jar);
  if (origin) req.set('Origin', origin);
  return req.send(body);
};
const me = async (headers: Record<string, string>) => (await request(app).get('/api/auth/me').set(headers)).status;
const login = (username: string, rememberMe?: boolean) =>
  post('/api/auth/login', { identifier: username, password: PASSWORD, ...(rememberMe === undefined ? {} : { rememberMe }) });
/** Passo 1 de uma conta com fator: devolve o cookie de desafio. */
async function challenge(username: string, rememberMe?: boolean): Promise<string> {
  const res = await login(username, rememberMe);
  expect([res.status, res.body.data]).toEqual([200, { secondFactorRequired: true }]);
  return `lumi_mfa=${cookie(res, 'lumi_mfa')!.value}`;
}
const step2 = (jar: string, body: object) => post(STEP2, body, jar);

const now = () => Math.floor(Date.now() / 30000);
const codeFor = (secret: string, offset = 0) => totp.totpCode(secret, now() + offset);
const wrongCode = (secret: string) => {
  const valid = [-1, 0, 1, 2].map((o) => codeFor(secret, o));
  return ['000000', '111111', '222222', '333333', '444444'].find((c) => !valid.includes(c))!;
};
const answers = (p: { recoveryPhrase: string[]; confirmPositions: number[] }) =>
  p.confirmPositions.map((position) => ({ position, word: p.recoveryPhrase[position - 1] }));

async function account() {
  const username = `login-${++seq}`;
  return seedUser({ username, password: await bcrypt.hash(PASSWORD, 4) });
}

/** Conta com o fator ligado pelas rotas; `session` é a sessão reemitida no `confirm`. */
async function enabled() {
  const user = await account();
  const jar = session(await login(user.username));
  const setup = await post(`${BASE}/setup`, { currentPassword: PASSWORD, phone: '11988887777' }, jar);
  const data = SecondFactorSetupResponseSchema.parse(setup.body.data);
  // o código do passo anterior liga o fator e deixa o passo atual livre para o login
  const confirm = await post(`${BASE}/confirm`, { code: codeFor(data.secret, -1), words: answers(data) }, jar);
  SecondFactorConfirmResponseSchema.parse(confirm.body.data);
  return { user, secret: data.secret, phrase: data.recoveryPhrase, jar: session(confirm) };
}

describe('conta sem fator (nada muda)', () => {
  it.each([
    [undefined, 86400],
    [true, 2592000],
  ])('login com rememberMe=%s: mesmo corpo, só o cookie de sessão, Max-Age %i', async (rememberMe, seconds) => {
    const user = await account();
    const res = await login(user.username, rememberMe);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['data', 'success']);
    expect(Object.keys(res.body.data).sort()).toEqual(['token', 'user']);
    expect(Object.keys(res.body.data.user).sort()).toEqual(
      ['createdAt', 'currency', 'email', 'id', 'locale', 'name', 'role', 'updatedAt', 'username'],
    );
    expect(cookies(res).map((c) => c.name)).toEqual(['lumi_session']);
    expect(maxAge(cookie(res, 'lumi_session')!)).toBe(seconds);
  });
});

describe('passo 1 com fator ligado (item 21, critério 2)', () => {
  it('200 secondFactorRequired, cookie de desafio de 300 s e nenhuma sessão', async () => {
    const { user } = await enabled();
    const res = await login(user.username, true);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { secondFactorRequired: true } });
    SecondFactorChallengeResponseSchema.parse(res.body.data);
    expect(cookies(res).map((c) => c.name)).toEqual(['lumi_mfa']);
    const line = cookie(res, 'lumi_mfa')!;
    expect(maxAge(line)).toBe(300);
    for (const attr of ['HttpOnly', 'SameSite=Strict', 'Path=/api/auth']) expect(line.raw).toContain(attr);
    expect(await me({ Cookie: `lumi_mfa=${line.value}` })).toBe(401);
  });

  it('senha errada segue 401 sem desafio', async () => {
    const { user } = await enabled();
    const res = await post('/api/auth/login', { identifier: user.username, password: 'errada' });
    expect(res.status).toBe(401);
    expect(cookies(res)).toEqual([]);
  });
});

describe('o desafio nunca é sessão, e a sessão nunca é desafio (item 28, critério 10)', () => {
  it('desafio no Authorization e no cookie de sessão: 401 em rota comum e do segundo fator', async () => {
    const { user } = await enabled();
    const token = (await challenge(user.username)).split('=')[1];
    for (const path of ['/api/auth/me', BASE]) {
      expect((await request(app).get(path).set('Authorization', `Bearer ${token}`)).status).toBe(401);
      expect((await request(app).get(path).set('Cookie', `lumi_session=${token}`)).status).toBe(401);
    }
  });

  it('token de sessão no cookie de desafio: 401 SECOND_FACTOR_CHALLENGE_EXPIRED', async () => {
    const { secret, jar } = await enabled();
    const res = await step2(`lumi_mfa=${jar.split('=')[1]}`, { code: codeFor(secret) });
    expect([res.status, res.body.code]).toEqual([401, 'SECOND_FACTOR_CHALLENGE_EXPIRED']);
    expect(cookie(res, 'lumi_session')).toBeUndefined();
  });

  it('sem desafio, malformado ou vencido: 401 SECOND_FACTOR_CHALLENGE_EXPIRED', async () => {
    const { user, secret } = await enabled();
    const fresh = await challenge(user.username);
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    jest.setSystemTime(Date.now() + 301_000);
    const expired = await step2(fresh, { code: codeFor(secret) });
    jest.useRealTimers();
    for (const res of [expired, await step2('', { code: '123456' }), await step2('lumi_mfa=lixo', { code: '123456' })]) {
      expect([res.status, res.body.code]).toEqual([401, 'SECOND_FACTOR_CHALLENGE_EXPIRED']);
    }
  });
});

describe('passo 2 com código (item 22, critérios 3, 11 e 16)', () => {
  it.each([
    [undefined, 86400],
    [true, 2592000],
  ])('rememberMe=%s: sessão com Max-Age %i, desafio apagado e a sessão vale', async (rememberMe, seconds) => {
    const { user, secret } = await enabled();
    const res = await step2(await challenge(user.username, rememberMe), { code: codeFor(secret) });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data)).toEqual(['user']);
    LoginSecondFactorResponseSchema.parse(res.body.data);
    expect(maxAge(cookie(res, 'lumi_session')!)).toBe(seconds);
    const mfa = cookies(res).find((c) => c.name === 'lumi_mfa')!;
    expect(mfa.value).toBe('');
    expect(mfa.raw).toContain('Path=/api/auth');
    expect(await me({ Cookie: session(res) })).toBe(200);
  });

  it('o mesmo código em outro login é 401 SECOND_FACTOR_INVALID, com o mesmo corpo do código errado', async () => {
    const { user, secret } = await enabled();
    const code = codeFor(secret);
    expect((await step2(await challenge(user.username), { code })).status).toBe(200);
    const reused = await step2(await challenge(user.username), { code });
    const wrong = await step2(await challenge(user.username), { code: wrongCode(secret) });
    expect([reused.status, reused.body.code]).toEqual([401, 'SECOND_FACTOR_INVALID']);
    expect(reused.body).toEqual(wrong.body);
    expect(cookie(reused, 'lumi_session')).toBeUndefined();
  });

  it('o mesmo código duas vezes ao mesmo tempo: só uma sessão sai', async () => {
    const { user, secret } = await enabled();
    const jars = [await challenge(user.username), await challenge(user.username)];
    const code = codeFor(secret);
    const all = await Promise.all(jars.map((jar) => step2(jar, { code })));
    expect(all.map((r) => r.status).sort()).toEqual([200, 401]);
    expect(all.filter((r) => cookie(r, 'lumi_session'))).toHaveLength(1);
  });
});

describe('passo 2 com a frase (item 23, critérios 6, 7 e 19)', () => {
  it('frase com maiúscula, acento e espaços: sessão, fator desligado, outras sessões caem e a trilha registra', async () => {
    const { user, phrase, jar } = await enabled();
    const typed = phrase.map((w, i) => (i ? w : w.toUpperCase())).join('  ').replace('a', 'á');
    const res = await step2(await challenge(user.username, true), { recoveryPhrase: ` ${typed} ` });
    expect(res.status).toBe(200);
    expect(res.body.data.secondFactorOffByRecovery).toBe(true);
    LoginSecondFactorResponseSchema.parse(res.body.data);
    expect(maxAge(cookie(res, 'lumi_session')!)).toBe(2592000);
    expect(await me({ Cookie: session(res) })).toBe(200);
    expect(await me({ Cookie: jar })).toBe(401);
    expect((await request(app).get(BASE).set('Cookie', session(res))).body.data.enabled).toBe(false);
    const row = await prisma.userSecondFactor.findFirstOrThrow({ where: { userId: user.id } });
    expect([row.secret.length, row.recoveryHash, row.deletedAt !== null]).toEqual([0, null, true]);
    const event = await prisma.auditEvent.findFirstOrThrow({
      where: { scopeUserId: user.id, eventType: 'second_factor.recovery_phrase_used' },
    });
    expect(JSON.parse(String(event.payload))).toEqual({ userId: user.id });
    // o login seguinte não pede mais nada
    const after = await login(user.username);
    expect(Object.keys(after.body.data).sort()).toEqual(['token', 'user']);
  });

  it('a mesma frase duas vezes ao mesmo tempo: só uma sessão sai', async () => {
    const { user, phrase } = await enabled();
    const jars = [await challenge(user.username), await challenge(user.username)];
    const all = await Promise.all(jars.map((jar) => step2(jar, { recoveryPhrase: phrase.join(' ') })));
    expect(all.map((r) => r.status).sort()).toEqual([200, 401]);
    expect(all.filter((r) => cookie(r, 'lumi_session'))).toHaveLength(1);
  });

  it('frase errada é 401 SECOND_FACTOR_INVALID; a frase pendente não vale antes da confirmação', async () => {
    const { user, secret, phrase, jar } = await enabled();
    const change = await post(`${BASE}/recovery-phrase`, { currentPassword: PASSWORD, code: codeFor(secret) }, jar);
    const pending = change.body.data.recoveryPhrase.join(' ');
    for (const wrong of [pending, 'abacate abacate', `${phrase.slice(0, 11).join(' ')} abacate`]) {
      const res = await step2(await challenge(user.username), { recoveryPhrase: wrong });
      expect([res.status, res.body.code]).toEqual([401, 'SECOND_FACTOR_INVALID']);
    }
    expect((await step2(await challenge(user.username), { recoveryPhrase: phrase.join(' ') })).status).toBe(200);
  });
});

describe('bloqueio no passo do login (item 24, critérios 4 e 12)', () => {
  it('5 erros em desafios diferentes: o 6º, certo, é 429, e a frase certa também', async () => {
    const { user, secret, phrase } = await enabled();
    for (let i = 0; i < 5; i++) {
      const res = await step2(await challenge(user.username), { code: wrongCode(secret) });
      expect([res.status, res.body.code]).toEqual([401, 'SECOND_FACTOR_INVALID']);
    }
    for (const body of [{ code: codeFor(secret) }, { recoveryPhrase: phrase.join(' ') }]) {
      const res = await step2(await challenge(user.username), body);
      expect([res.status, res.body.code]).toEqual([429, 'SECOND_FACTOR_LOCKED']);
      expect(res.body.retryAfterSeconds).toBeGreaterThan(0);
      expect(cookie(res, 'lumi_session')).toBeUndefined();
    }
  });

  it('10 erros ao mesmo tempo: no máximo 5 são conferidos', async () => {
    const { user, secret } = await enabled();
    const jar = await challenge(user.username);
    const all = await Promise.all(Array.from({ length: 10 }, () => step2(jar, { code: wrongCode(secret) })));
    expect(all.filter((r) => r.status === 401)).toHaveLength(5);
    expect(all.filter((r) => r.status === 429)).toHaveLength(5);
    expect((await prisma.userSecondFactor.findFirstOrThrow({ where: { userId: user.id } })).failedCount).toBe(5);
  });

  it('o limite por IP do login vale também no passo 2', async () => {
    for (let i = 0; i < 10; i++) expect((await step2('', { code: '123456' })).status).toBe(401);
    expect((await step2('', { code: '123456' })).status).toBe(429);
  });
});

describe('entre o passo 1 e o passo 2, o desafio deixa de valer', () => {
  const expired = async (jar: string, body: object) => {
    const res = await step2(jar, body);
    expect([res.status, res.body.code]).toEqual([401, 'SECOND_FACTOR_CHALLENGE_EXPIRED']);
    expect(cookie(res, 'lumi_session')).toBeUndefined();
  };

  it('senha trocada: código e frase recusados e o fator segue ligado', async () => {
    const { user, secret, phrase, jar } = await enabled();
    const pending = await challenge(user.username);
    const change = await request(app)
      .put('/api/users/me')
      .set({ Cookie: jar, Origin: ORIGEM() })
      .send({ password: 'NovaSenha1', currentPassword: PASSWORD });
    expect(change.status).toBe(200);
    await expired(pending, { code: codeFor(secret) });
    await expired(pending, { recoveryPhrase: phrase.join(' ') });
    expect(await prisma.userSecondFactor.count({ where: { userId: user.id, deletedAt: null } })).toBe(1);
  });

  it('senha trocada no meio da conferência da frase: nada é gravado', async () => {
    const { user, phrase } = await enabled();
    const pending = await challenge(user.username);
    const original = SecondFactorRepository.prototype.softDeleteEnabled;
    jest.spyOn(SecondFactorRepository.prototype, 'softDeleteEnabled').mockImplementation(async function (
      this: SecondFactorRepository,
      ...args
    ) {
      await args[2].user.update({ where: { id: user.id }, data: { tokenVersion: { increment: 1 } } });
      return original.apply(this, args);
    });
    await expired(pending, { recoveryPhrase: phrase.join(' ') });
    expect(await prisma.userSecondFactor.count({ where: { userId: user.id, deletedAt: null } })).toBe(1);
  });

  it('conta excluída', async () => {
    const { user, secret } = await enabled();
    const pending = await challenge(user.username);
    await prisma.user.delete({ where: { id: user.id } });
    await expired(pending, { code: codeFor(secret) });
  });

  it('funcionário desligado', async () => {
    const { user, secret, phrase } = await enabled();
    const boss = await account();
    const pending = await challenge(user.username);
    await prisma.tenantMembership.create({
      data: { tenantUserId: boss.id, memberUserId: user.id, status: 'REVOKED', invitedById: boss.id },
    });
    await expired(pending, { code: codeFor(secret) });
    await expired(pending, { recoveryPhrase: phrase.join(' ') });
  });
});

describe('sem keyring, uso errado, origem e log (itens 21, 22 e 27; critério 8)', () => {
  it('sem AUTH_TOTP_KEYS: o desafio sai, o código é 503 sem contar tentativa e a frase entra', async () => {
    const { user, secret, phrase } = await enabled();
    const code = codeFor(secret);
    delete process.env.AUTH_TOTP_KEYS;
    delete process.env.AUTH_TOTP_KEY_ACTIVE;
    const jar = await challenge(user.username);
    const res = await step2(jar, { code });
    expect([res.status, res.body.code]).toEqual([503, 'second_factor_key_missing']);
    expect(cookie(res, 'lumi_session')).toBeUndefined();
    expect((await prisma.userSecondFactor.findFirstOrThrow({ where: { userId: user.id } })).failedCount).toBe(0);
    expect((await step2(jar, { recoveryPhrase: phrase.join(' ') })).status).toBe(200);
  });

  it('corpo errado é 400 e não conta tentativa', async () => {
    const { user } = await enabled();
    const jar = await challenge(user.username);
    for (const body of [{}, { code: '123456', recoveryPhrase: 'x' }, { code: '12345' }, { code: '123456', userId: 'x' }]) {
      expect((await step2(jar, body)).status).toBe(400);
    }
    expect((await prisma.userSecondFactor.findFirstOrThrow({ where: { userId: user.id } })).failedCount).toBe(0);
  });

  it('de outro endereço: 403, nada conferido', async () => {
    const { user, secret } = await enabled();
    const jar = await challenge(user.username);
    const res = await post(STEP2, { code: codeFor(secret) }, jar, 'https://outro.exemplo');
    expect([res.status, res.body.code]).toEqual([403, 'CSRF_ORIGIN_MISMATCH']);
    expect((await step2(jar, { code: codeFor(secret) })).status).toBe(200);
  });

  it('errado, vencido e bloqueado emitem auth.denied com rota e motivo, sem o que foi digitado', async () => {
    const lines: unknown[] = [];
    const events = jest.spyOn(logger, 'event');
    for (const level of ['info', 'warn', 'error'] as const) {
      jest.spyOn(logger, level).mockImplementation((...args: unknown[]) => void lines.push(args));
    }
    const { user, secret, phrase } = await enabled();
    const typed = [wrongCode(secret), `${phrase.slice(0, 11).join(' ')} abacate`];
    await step2(await challenge(user.username), { code: typed[0] });
    await step2(await challenge(user.username), { recoveryPhrase: typed[1] });
    await step2('', { code: '987654' });
    await prisma.userSecondFactor.updateMany({ where: { userId: user.id }, data: { failedCount: 5, failedSince: new Date() } });
    await step2(await challenge(user.username), { code: typed[0] });

    const denied = events.mock.calls.filter((c) => c[1] === 'auth.denied');
    expect(denied.map((c) => c[3])).toEqual(
      ['SECOND_FACTOR_INVALID', 'SECOND_FACTOR_INVALID', 'SECOND_FACTOR_CHALLENGE_EXPIRED', 'SECOND_FACTOR_LOCKED'].map(
        (reason) => ({ method: 'POST', route: STEP2, reason }),
      ),
    );
    const dump = JSON.stringify([lines, events.mock.calls]);
    for (const value of [...typed, '987654', secret, phrase.join(' ')]) expect(dump).not.toContain(value);
  });
});

describe('o token do desafio', () => {
  it('não é assinado com a chave da sessão', async () => {
    const { user } = await enabled();
    const token = (await challenge(user.username)).split('=')[1];
    expect(() => jwt.verify(token, process.env.JWT_SECRET!)).toThrow('invalid signature');
  });
});
