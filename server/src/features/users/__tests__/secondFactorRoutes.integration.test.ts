/**
 * BE-INCR-SEGUNDO-FATOR-LOGIN PR-3 (itens 14 a 20) — critérios 1, 5, 8 (ligar) e 13 (ligar e desligar) pelo app real
 * (middleware + gate + rota + serviço) sobre o banco de teste. O login não muda aqui: é o PR-4.
 *
 * Run via `npm run test:integration`.
 */
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';
import prisma from '@/lib/prisma';
import { logger } from '@/lib/logger';
import * as totp from '@/lib/totp';
import {
  RecoveryPhraseChangeResponseSchema,
  SecondFactorConfirmResponseSchema,
  SecondFactorSetupResponseSchema,
  SecondFactorStatusSchema,
} from '@/features/users/dtos/SecondFactorDto';

const app = makeApp();
const ORIGEM = () => process.env.ALLOWED_ORIGIN || 'http://localhost:3000';
const PASSWORD = 'Passw0rd!';
const PHONE = '11988887777';
const BASE = '/api/auth/second-factor';
/** Toda rota que muda estado, com um corpo bem formado. */
const WRITES: [string, Record<string, unknown>][] = [
  [`${BASE}/setup`, { currentPassword: PASSWORD, phone: PHONE }],
  [`${BASE}/confirm`, { code: '123456', words: [1, 2, 3].map((position) => ({ position, word: 'abacate' })) }],
  [`${BASE}/disable`, { currentPassword: PASSWORD }],
  [`${BASE}/recovery-phrase`, { currentPassword: PASSWORD, code: '123456' }],
  [`${BASE}/recovery-phrase/confirm`, { words: [1, 2, 3].map((position) => ({ position, word: 'abacate' })) }],
  ['/api/auth/recovery-phone', { phone: PHONE, currentPassword: PASSWORD }],
];

let seq = 0;
beforeAll(() => {
  pushTestSchema();
}, 120000);
beforeEach(() => {
  process.env.AUTH_TOTP_KEYS = `1:${Buffer.alloc(32, 7).toString('base64')}`;
  process.env.AUTH_TOTP_KEY_ACTIVE = '1';
});
afterEach(async () => {
  jest.restoreAllMocks();
  await resetDb();
});
afterAll(async () => {
  delete process.env.AUTH_TOTP_KEYS;
  delete process.env.AUTH_TOTP_KEY_ACTIVE;
  await disconnectDb();
});

async function account(boss?: string) {
  const user = await seedUser({ username: `rota-${(seq += 1)}`, password: await bcrypt.hash(PASSWORD, 4) });
  if (boss) {
    await prisma.tenantMembership.create({
      data: { tenantUserId: boss, memberUserId: user.id, status: 'ACTIVE', invitedById: boss },
    });
  }
  return { id: user.id, username: user.username };
}

const sessionLine = (res: request.Response) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []).filter((l) => l.startsWith('lumi_session=')).pop();
const cookieOf = (line: string) => line.split(';')[0];
const expOf = (cookie: string) => (jwt.decode(cookie.split('=')[1]) as { exp: number }).exp;

async function signIn(username: string, rememberMe = false): Promise<string> {
  const res = await request(app).post('/api/auth/login').send({ identifier: username, password: PASSWORD, rememberMe });
  expect(res.status).toBe(200);
  return cookieOf(sessionLine(res)!);
}
const as = (cookie: string) => ({ Cookie: cookie, Origin: ORIGEM() });
const post = (cookie: string, path: string, body: object = {}) => request(app).post(path).set(as(cookie)).send(body);
const me = async (cookie: string) => (await request(app).get('/api/auth/me').set(as(cookie))).status;
const state = (cookie: string) => request(app).get(BASE).set(as(cookie));

const codeFor = (secret: string, offset = 0) => totp.totpCode(secret, Math.floor(Date.now() / 30000) + offset);
const wrongCode = (secret: string) => {
  const valid = [-1, 0, 1, 2].map((o) => codeFor(secret, o));
  return ['000000', '111111', '222222', '333333', '444444'].find((c) => !valid.includes(c))!;
};
const answers = (p: { recoveryPhrase: string[]; confirmPositions: number[] }) =>
  p.confirmPositions.map((position) => ({ position, word: p.recoveryPhrase[position - 1] }));

/** Liga o fator pelas rotas; devolve a sessão reemitida. */
async function enable(cookie: string, phone: string | null = PHONE) {
  const setup = await post(cookie, `${BASE}/setup`, { currentPassword: PASSWORD, ...(phone ? { phone } : {}) });
  expect(setup.status).toBe(200);
  const data = SecondFactorSetupResponseSchema.parse(setup.body.data);
  const confirm = await post(cookie, `${BASE}/confirm`, { code: codeFor(data.secret), words: answers(data) });
  expect(confirm.status).toBe(200);
  SecondFactorConfirmResponseSchema.parse(confirm.body.data);
  return { cookie: cookieOf(sessionLine(confirm)!), data, confirm, line: sessionLine(confirm)! };
}
const forgetCounter = (userId: string) => prisma.userSecondFactor.updateMany({ where: { userId }, data: { lastCounter: null } });

describe('ligar e desligar (critério 1, item 16)', () => {
  it.each([
    ['24 h', false],
    ['30 dias', true],
  ])('confirm e disable reemitem a sessão deste aparelho com o mesmo prazo (%s) e derrubam as outras', async (_n, lembrar) => {
    const ana = await account();
    const here = await signIn(ana.username, lembrar);
    const other = await signIn(ana.username);

    const on = await enable(here);
    expect(on.line).toContain('HttpOnly');
    expect(Math.abs(expOf(on.cookie) - expOf(here))).toBeLessThanOrEqual(1);
    expect([await me(on.cookie), await me(here), await me(other)]).toEqual([200, 401, 401]);
    expect(on.confirm.body).toEqual({ success: true, data: { enabledAt: expect.any(String) } });
    expect(SecondFactorStatusSchema.parse((await state(on.cookie)).body.data)).toMatchObject({
      enabled: true,
      phoneLast4: '7777',
    });

    const off = await post(on.cookie, `${BASE}/disable`, { currentPassword: PASSWORD });
    expect(off.status).toBe(200);
    const renewed = cookieOf(sessionLine(off)!);
    expect(Math.abs(expOf(renewed) - expOf(here))).toBeLessThanOrEqual(1);
    expect([await me(renewed), await me(on.cookie)]).toEqual([200, 401]);
    expect((await state(renewed)).body.data.enabled).toBe(false);
  });

  it('trocar a frase: 200 com a frase nova, confirma e a sessão continua a mesma', async () => {
    const ana = await account();
    const { cookie, data } = await enable(await signIn(ana.username));
    await forgetCounter(ana.id);

    const started = await post(cookie, `${BASE}/recovery-phrase`, { currentPassword: PASSWORD, code: codeFor(data.secret) });
    expect(started.status).toBe(200);
    const phrase = RecoveryPhraseChangeResponseSchema.parse(started.body.data);
    const done = await post(cookie, `${BASE}/recovery-phrase/confirm`, { words: answers(phrase) });
    expect(done.body).toEqual({ success: true });
    expect(sessionLine(done)).toBeUndefined();
    expect(await me(cookie)).toBe(200);
  });

  it('recovery-phone: senha sem fator, código com fator; os dois juntos ou nenhum são 400', async () => {
    const ana = await account();
    let cookie = await signIn(ana.username);
    await prisma.userRecoveryContact.create({ data: { userId: ana.id, phone: PHONE } });
    const phone = () => prisma.userRecoveryContact.findUniqueOrThrow({ where: { userId: ana.id } }).then((c) => c.phone);

    expect((await post(cookie, '/api/auth/recovery-phone', { phone: '(11) 97777-6666', currentPassword: PASSWORD })).status).toBe(200);
    expect(await phone()).toBe('11977776666');

    const on = await enable(cookie, null);
    cookie = on.cookie;
    await forgetCounter(ana.id);
    expect((await post(cookie, '/api/auth/recovery-phone', { phone: '11966665555', code: codeFor(on.data.secret) })).status).toBe(200);
    expect(await phone()).toBe('11966665555');

    for (const proof of [{}, { code: '123456', currentPassword: PASSWORD }]) {
      const res = await post(cookie, '/api/auth/recovery-phone', { phone: '11955554444', ...proof });
      expect([res.status, res.body.code]).toEqual([400, 'VALIDATION_ERROR']);
    }
    const bad = await post(cookie, '/api/auth/recovery-phone', { phone: '123', code: codeFor(on.data.secret, 1) });
    expect([bad.status, bad.body.code]).toEqual([400, 'PHONE_INVALID']);
    expect(await phone()).toBe('11966665555');
  });
});

describe('com sessão, erro de negócio não é 401 (critério 5, item 17)', () => {
  it('senha, palavra, código, telefone e estado errados: 400 ou 409, e a sessão segue', async () => {
    const ana = await account();
    const cookie = await signIn(ana.username);
    const seen: [number, string][] = [];
    const hit = async (path: string, body: object) => {
      const res = await post(cookie, path, body);
      seen.push([res.status, res.body.code]);
    };

    await hit(`${BASE}/setup`, { currentPassword: 'errada' });
    await hit(`${BASE}/setup`, { currentPassword: PASSWORD });
    await hit(`${BASE}/disable`, { currentPassword: PASSWORD });
    const setup = (await post(cookie, `${BASE}/setup`, { currentPassword: PASSWORD, phone: PHONE })).body.data;
    const wrong = answers(setup).map((w) => ({ ...w, word: 'zzzz' }));
    await hit(`${BASE}/confirm`, { code: codeFor(setup.secret), words: wrong });
    await hit(`${BASE}/confirm`, { code: wrongCode(setup.secret), words: answers(setup) });

    expect(seen).toEqual([
      [400, 'CURRENT_PASSWORD_INVALID'],
      [400, 'PHONE_REQUIRED'],
      [409, 'SECOND_FACTOR_NOT_ENABLED'],
      [400, 'RECOVERY_PHRASE_MISMATCH'],
      [400, 'SECOND_FACTOR_INVALID'],
    ]);
    expect(await me(cookie)).toBe(200);
  });

  it('conta bloqueada: recovery-phrase com tudo certo é 400 SECOND_FACTOR_LOCKED com retryAfterSeconds', async () => {
    const ana = await account();
    const { cookie, data } = await enable(await signIn(ana.username));
    await prisma.userSecondFactor.updateMany({ where: { userId: ana.id }, data: { failedCount: 5, failedSince: new Date() } });

    const res = await post(cookie, `${BASE}/recovery-phrase`, { currentPassword: PASSWORD, code: codeFor(data.secret, 1) });
    expect([res.status, res.body.code]).toEqual([400, 'SECOND_FACTOR_LOCKED']);
    expect(res.body.retryAfterSeconds).toBeGreaterThan(0);
    expect(res.body.retryAfterSeconds).toBeLessThanOrEqual(3600);
    expect(await me(cookie)).toBe(200);
  });

  it('sem sessão: 401 em todas', async () => {
    expect((await request(app).get(BASE)).status).toBe(401);
    for (const [path, body] of WRITES) expect((await request(app).post(path).send(body)).status).toBe(401);
  });
});

describe('limite de senha errada na rota (escolha 15 b, item 18)', () => {
  it('a 6ª senha errada é 429, somando as rotas com senha; outra conta não é afetada', async () => {
    const ana = await account();
    const bia = await account();
    const cookie = await signIn(ana.username);
    const attempts: [string, object][] = [
      [`${BASE}/setup`, { currentPassword: 'x' }],
      [`${BASE}/disable`, { currentPassword: 'x' }],
      ['/api/auth/recovery-phone', { phone: PHONE, currentPassword: 'x' }],
      [`${BASE}/setup`, { currentPassword: 'x' }],
      [`${BASE}/disable`, { currentPassword: 'x' }],
    ];
    for (const [path, body] of attempts) expect((await post(cookie, path, body)).body.code).not.toBeUndefined();

    for (const path of [`${BASE}/setup`, `${BASE}/disable`, `${BASE}/recovery-phrase`, '/api/auth/recovery-phone']) {
      const body = path.endsWith('phone')
        ? { phone: PHONE, currentPassword: PASSWORD }
        : path.endsWith('phrase')
          ? { currentPassword: PASSWORD, code: '123456' }
          : { currentPassword: PASSWORD };
      expect([path, (await post(cookie, path, body)).status]).toEqual([path, 429]);
    }
    expect(await me(cookie)).toBe(200);
    expect((await post(await signIn(bia.username), `${BASE}/setup`, { currentPassword: 'x' })).status).toBe(400);
  });

  it('de 10 senhas erradas ao mesmo tempo, no máximo 5 são conferidas', async () => {
    const ana = await account();
    const cookie = await signIn(ana.username);
    const all = await Promise.all(Array.from({ length: 10 }, () => post(cookie, `${BASE}/setup`, { currentPassword: 'x' })));
    expect(all.filter((r) => r.status === 400)).toHaveLength(5);
    expect(all.filter((r) => r.status === 429)).toHaveLength(5);
  });

  it('o que não é senha errada não gasta o limite', async () => {
    const ana = await account();
    const cookie = await signIn(ana.username);
    for (let i = 0; i < 6; i += 1) {
      expect((await post(cookie, `${BASE}/setup`, { currentPassword: PASSWORD })).body.code).toBe('PHONE_REQUIRED');
    }
    expect((await post(cookie, `${BASE}/setup`, { currentPassword: PASSWORD, phone: PHONE })).status).toBe(200);
  });
});

describe('o que o prefixo não deixa passar', () => {
  it('segredo, frase e telefone não saem em outra resposta, em log nem na trilha', async () => {
    const lines: unknown[] = [];
    for (const level of ['info', 'warn', 'error', 'debug', 'event'] as const) {
      jest.spyOn(logger, level).mockImplementation(((...args: unknown[]) => void lines.push(args)) as never);
    }
    const ana = await account();
    const first = await signIn(ana.username);
    const setup = (await post(first, `${BASE}/setup`, { currentPassword: PASSWORD, phone: PHONE })).body.data;
    const code = codeFor(setup.secret);
    const bodies = [(await state(first)).body];
    bodies.push((await post(first, `${BASE}/confirm`, { code: wrongCode(setup.secret), words: answers(setup) })).body);
    bodies.push((await post(first, `${BASE}/setup`, { currentPassword: PASSWORD, secret: setup.secret })).body);
    const confirm = await post(first, `${BASE}/confirm`, { code, words: answers(setup) });
    const cookie = cookieOf(sessionLine(confirm)!);
    bodies.push(confirm.body, (await state(cookie)).body);
    bodies.push((await post(cookie, `${BASE}/recovery-phrase`, { currentPassword: PASSWORD, code })).body);
    bodies.push((await post(cookie, `${BASE}/disable`, { currentPassword: PASSWORD })).body);

    const trail = await prisma.auditEvent.findMany({ where: { scopeUserId: ana.id } });
    expect(trail.length).toBeGreaterThan(0);
    const dump = JSON.stringify([bodies, lines, trail.map((e) => e.payload)]);
    for (const value of [setup.secret, setup.recoveryPhrase.join(' '), JSON.stringify(setup.recoveryPhrase), PHONE, PASSWORD]) {
      expect(dump).not.toContain(value);
    }
  });

  it('id de outra conta: corpo é 400, query é ignorada, caminho é 404', async () => {
    const ana = await account();
    const eve = await account();
    await enable(await signIn(ana.username));
    const cookie = await signIn(eve.username);

    for (const [path, body] of WRITES) {
      const res = await post(cookie, path, { ...body, userId: ana.id });
      expect([path, res.status, res.body.code]).toEqual([path, 400, 'VALIDATION_ERROR']);
    }
    const peek = await request(app).get(`${BASE}?userId=${ana.id}`).set(as(cookie));
    expect(peek.body.data).toMatchObject({ enabled: false, phoneLast4: null });
    const off = await post(cookie, `${BASE}/disable?userId=${ana.id}`, { currentPassword: PASSWORD });
    expect(off.body.code).toBe('SECOND_FACTOR_NOT_ENABLED');
    expect((await request(app).get(`${BASE}/${ana.id}`).set(as(cookie))).status).toBe(404);
    expect((await post(cookie, `${BASE}/${ana.id}/disable`, { currentPassword: PASSWORD })).status).toBe(404);
    expect(await prisma.userSecondFactor.count({ where: { userId: ana.id, slot: 'active' } })).toBe(1);
  });

  it('guarda de origem: escrita com o cookie, de outro endereço ou sem Origin, é 403 e nada muda', async () => {
    const ana = await account();
    const cookie = await signIn(ana.username);
    for (const [path, body] of WRITES) {
      for (const headers of [{ Cookie: cookie, Origin: 'https://vizinho.exemplo' }, { Cookie: cookie }]) {
        const res = await request(app).post(path).set(headers).send(body);
        expect([path, res.status, res.body.code]).toEqual([path, 403, 'CSRF_ORIGIN_MISMATCH']);
      }
    }
    expect(await prisma.userSecondFactor.count()).toBe(0);
    expect(await prisma.userRecoveryContact.count()).toBe(0);
  });
});

describe('sem AUTH_TOTP_KEYS (critério 8, parte de ligar)', () => {
  it('ligar e conferir código: 503, nada gravado nem contado; estado e sessão seguem', async () => {
    const ana = await account();
    const cookie = await signIn(ana.username);
    delete process.env.AUTH_TOTP_KEYS;
    delete process.env.AUTH_TOTP_KEY_ACTIVE;

    for (const [path, body] of WRITES.filter(([p]) => /setup|confirm|recovery-phrase/.test(p))) {
      const res = await post(cookie, path, body);
      expect([path, res.status, res.body.code]).toEqual([path, 503, 'second_factor_key_missing']);
    }
    expect(await prisma.userSecondFactor.count()).toBe(0);
    expect((await state(cookie)).status).toBe(200);
    expect(await me(cookie)).toBe(200);
  });
});

describe('funcionário (critério 13)', () => {
  it('consulta, inicia, confirma e desliga com 2xx; o telefone fica fechado; o do dono não muda', async () => {
    const dono = await account();
    const func = await account(dono.id);
    const cookie = await signIn(func.username);

    expect((await state(cookie)).status).toBe(200);
    const on = await enable(cookie, null);
    expect((await state(on.cookie)).body.data).toMatchObject({ enabled: true, phoneLast4: null });
    const phone = await post(on.cookie, '/api/auth/recovery-phone', { phone: PHONE, currentPassword: PASSWORD });
    expect([phone.status, phone.body.code]).toEqual([403, 'MEMBER_ROUTE_NOT_ENABLED']);
    expect((await post(on.cookie, `${BASE}/disable`, { currentPassword: PASSWORD })).status).toBe(200);
    expect(await prisma.userSecondFactor.count({ where: { userId: dono.id } })).toBe(0);
  });
});
