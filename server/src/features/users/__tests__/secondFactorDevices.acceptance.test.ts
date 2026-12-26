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
import { PasswordResetTokenRepository } from '@/features/users/repositories/PasswordResetTokenRepository';
import { accountMark } from '@/lib/authDigest';
import { TrustedDeviceListResponseSchema } from '@/features/users/dtos/SecondFactorDto';
import { getFactory } from '@/lib/factory';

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
/** `phone: null` para quem já tem número guardado ou é funcionário. */
async function turnOn(username: string, jar: string, phone: string | null = '11988887777') {
  const setup = await post(`${BASE}/setup`, { currentPassword: PASSWORD, ...(phone ? { phone } : {}) }, jar);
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

const DEVICES = `${BASE}/devices`;
/** Linha de aparelho direto no banco: os caminhos que revogam não precisam de cookie. */
const seedDevice = (userId: string, extra: object = {}) =>
  prisma.userTrustedDevice.create({
    data: { userId, keyHash: `resumo-${++seq}`, label: 'Chrome · Windows', expiresAt: new Date(Date.now() + 3600_000), ...extra },
  });
const live = (userId: string) => prisma.userTrustedDevice.count({ where: { userId, deletedAt: null } });

describe('listar e revogar (item 37, critério 14)', () => {
  it('lista vazia: []', async () => {
    const who = await enabled();
    const res = await get(DEVICES, who.jar);
    expect([res.status, res.body]).toEqual([200, { success: true, data: [] }]);
  });

  it('só os vivos da própria conta, o atual marcado, sem chave nem resumo', async () => {
    const who = await enabled();
    const other = await account();
    await seedDevice(other.id);
    await seedDevice(who.user.id, { expiresAt: new Date(Date.now() - 1000) });
    await seedDevice(who.user.id, { deletedAt: new Date() });
    const older = await seedDevice(who.user.id, { createdAt: new Date(Date.now() - 60_000), label: '' });
    const mine = await remembered(who);

    const res = await get(DEVICES, `${mine.session}; ${mine.jar}`);
    const rows = TrustedDeviceListResponseSchema.parse(res.body.data);
    expect(rows.map((r) => [r.label, r.current])).toEqual([['Chrome · Windows', true], ['', false]]);
    expect(rows[1].id).toBe(older.id);
    const { keyHash } = await prisma.userTrustedDevice.findFirstOrThrow({ where: { id: rows[0].id } });
    for (const secret of [mine.key, keyHash]) expect(res.text).not.toContain(secret);

    const without = await get(DEVICES, mine.session);
    expect(without.body.data.map((r: { current: boolean }) => r.current)).toEqual([false, false]);
  });

  it('revogar um não revoga os outros; o atual apaga o cookie e o próximo login pede o código', async () => {
    const who = await enabled();
    const other = await seedDevice(who.user.id);
    const mine = await remembered(who);
    const jar = `${mine.session}; ${mine.jar}`;
    const { id } = (await get(DEVICES, jar)).body.data.find((r: { current: boolean }) => r.current);

    const res = await post(`${DEVICES}/${id}/revoke`, {}, jar);
    expect([res.status, res.body]).toEqual([200, { success: true }]);
    expect(cookies(res).filter((c) => c.name === 'lumi_td').map((c) => c.value)).toEqual(['']);
    expect(await live(who.user.id)).toBe(1);
    await asksForCode(who.username, mine.jar);
    const again = await post(`${DEVICES}/${id}/revoke`, {}, jar);
    expect(again.status).toBe(404);

    const rest = await post(`${DEVICES}/${other.id}/revoke`, {}, jar);
    expect([rest.status, cookies(rest)]).toEqual([200, []]);
    expect(await live(who.user.id)).toBe(0);
    const trail = await prisma.auditEvent.findMany({ where: { eventType: 'second_factor.device_revoked' } });
    expect(trail).toHaveLength(2);
  });

  it('id de outra conta ou inexistente: 404, e o aparelho do outro segue vivo', async () => {
    const who = await enabled();
    const other = await account();
    const theirs = await seedDevice(other.id);
    for (const id of [theirs.id, 'nao-existe']) {
      expect((await post(`${DEVICES}/${id}/revoke`, {}, who.jar)).status).toBe(404);
    }
    expect(await live(other.id)).toBe(1);
  });

  it('revoke-all: só os da própria conta, e apaga o cookie', async () => {
    const who = await enabled();
    const other = await account();
    await seedDevice(other.id);
    await seedDevice(who.user.id);
    const mine = await remembered(who);
    const res = await post(`${DEVICES}/revoke-all`, {}, `${mine.session}; ${mine.jar}`);
    expect(res.status).toBe(200);
    expect(cookies(res).filter((c) => c.name === 'lumi_td').map((c) => c.value)).toEqual(['']);
    expect([await live(who.user.id), await live(other.id)]).toEqual([0, 1]);
    await asksForCode(who.username, mine.jar);
  });

  it('funcionário ativo lista e revoga os próprios, atravessando o gate', async () => {
    const boss = await account('chefe');
    const user = await account('func');
    await prisma.tenantMembership.create({
      data: { tenantUserId: boss.id, memberUserId: user.id, status: 'ACTIVE', invitedById: boss.id },
    });
    const jar = session(await login(user.username));
    const row = await seedDevice(user.id);
    expect((await get(DEVICES, jar)).status).toBe(200);
    expect((await post(`${DEVICES}/${row.id}/revoke`, {}, jar)).status).toBe(200);
    expect((await post(`${DEVICES}/revoke-all`, {}, jar)).status).toBe(200);
    const events = await prisma.auditEvent.findMany({ where: { eventType: 'second_factor.device_revoked' } });
    expect(events.map((e) => e.scopeUserId)).toEqual([boss.id, boss.id]);
  });

  it('sem sessão: 401', async () => {
    expect((await get(DEVICES, '')).status).toBe(401);
  });
});

describe('quem revoga todos (item 37, critério 15)', () => {
  const NEW_PASSWORD = 'OutraSenha9';

  it.each(['o próprio, no perfil', 'o ADMIN'])('senha trocada por %s: o aparelho lembrado volta a pedir o código', async (quem) => {
    const who = await enabled();
    const mine = await remembered(who);
    let actor = mine.session;
    if (quem === 'o ADMIN') {
      const admin = await account('adm');
      await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
      actor = session(await login(admin.username));
    }
    const res = await request(app)
      .put(`/api/users/${who.user.id}`)
      .set('Origin', ORIGEM())
      .set('Cookie', actor)
      .send({ password: NEW_PASSWORD, ...(quem === 'o ADMIN' ? {} : { currentPassword: PASSWORD }) });
    expect(res.status).toBe(200);
    expect(await live(who.user.id)).toBe(0);
    const again = await login(who.username, mine.jar, NEW_PASSWORD);
    expect(again.body.data).toEqual({ secondFactorRequired: true });
  });

  it('trocar só o nome no perfil não revoga', async () => {
    const who = await enabled();
    const mine = await remembered(who);
    const res = await request(app).put(`/api/users/${who.user.id}`).set('Origin', ORIGEM()).set('Cookie', mine.session).send({ name: 'Novo' });
    expect(res.status).toBe(200);
    await skips(who.username, mine.jar);
  });

  it('sair da sessão não revoga', async () => {
    const who = await enabled();
    const mine = await remembered(who);
    await post('/api/auth/logout', {}, mine.session);
    await skips(who.username, mine.jar);
  });

  it('senha trocada pelo link de recuperação', async () => {
    const who = await enabled();
    const mine = await remembered(who);
    const account_ = await prisma.user.findUniqueOrThrow({ where: { id: who.user.id } });
    const secret = 'L'.repeat(43);
    await new PasswordResetTokenRepository().create({
      secret,
      userId: who.user.id,
      accountMark: accountMark(account_.password, account_.email),
      origin: 'TEAM',
      expiresAt: new Date(Date.now() + 3600_000),
    });
    const res = await post('/api/auth/password-reset/confirm', { token: secret, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(200);
    expect(await live(who.user.id)).toBe(0);
    expect((await login(who.username, mine.jar, NEW_PASSWORD)).body.data).toEqual({ secondFactorRequired: true });
  });

  it('desligar o fator; e religar não ressuscita o cookie antigo', async () => {
    const who = await enabled();
    const mine = await remembered(who);
    const off = await post(`${BASE}/disable`, { currentPassword: PASSWORD }, mine.session);
    expect(off.status).toBe(200);
    expect(await live(who.user.id)).toBe(0);
    await turnOn(who.username, session(off), null);
    await asksForCode(who.username, mine.jar);
  });

  it('usar a frase', async () => {
    const who = await enabled();
    await seedDevice(who.user.id);
    const first = await login(who.username);
    const mfa = `lumi_mfa=${cookie(first, 'lumi_mfa')!.value}`;
    expect((await post('/api/auth/login/second-factor', { recoveryPhrase: who.phrase }, mfa)).status).toBe(200);
    expect(await live(who.user.id)).toBe(0);
  });

  it('liberação pela Luminaris', async () => {
    const boss = await account('chefe');
    const member = await account('func');
    await prisma.tenantMembership.create({
      data: { tenantUserId: boss.id, memberUserId: member.id, status: 'ACTIVE', invitedById: boss.id },
    });
    await turnOn(member.username, session(await login(member.username)), null);
    await seedDevice(member.id);
    const admin = await account('adm');
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
    const jar = session(await login(admin.username));
    const res = await post(`/api/users/${member.id}/second-factor/reset`, { currentPassword: PASSWORD }, jar);
    expect(res.status).toBe(200);
    expect(await live(member.id)).toBe(0);
  });

  it('liberação pelo pedido com espera (efetivar)', async () => {
    const who = await enabled();
    await seedDevice(who.user.id);
    const service = getFactory().getSecondFactorService();
    const day = 24 * 3600_000;
    const openedAt = new Date(Date.now() - day - 1000);
    const opened = await service.openReset({
      userId: who.user.id,
      operator: 'op',
      verifier: 'conf',
      documentType: 'RG',
      notified: undefined,
      now: openedAt,
    });
    expect(opened.kind).toBe('opened');
    const result = await service.executeReset((opened as { id: string }).id, 'op', new Date());
    expect(result).toEqual({ kind: 'done' });
    expect(await live(who.user.id)).toBe(0);
  });

  it('a revogação é da mesma transação: se ela falha, a senha não troca', async () => {
    const who = await enabled();
    const mine = await remembered(who);
    jest.spyOn(SecondFactorRepository.prototype, 'revokeTrustedDevices').mockRejectedValueOnce(new Error('quebrou'));
    const res = await request(app)
      .put(`/api/users/${who.user.id}`)
      .set('Origin', ORIGEM())
      .set('Cookie', mine.session)
      .send({ password: NEW_PASSWORD, currentPassword: PASSWORD });
    expect(res.status).toBe(500);
    await skips(who.username, mine.jar);
  });
});
