/**
 * BE-INCR-RECUPERAR-SENHA PR-5 (itens 33 a 35; critérios 27 e o primeiro registro do 32) — telefone de recuperação de
 * quem já tem conta, pelo app real (middleware + gate + rota + serviço) sobre o banco de teste.
 *
 * Run via `npm run test:integration`.
 */
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';
import prisma from '@/lib/prisma';
import { logger } from '@/lib/logger';
import * as totp from '@/lib/totp';
import { RecoveryStateSchema } from '@/features/users/dtos/SecondFactorDto';
import { EmailMessageRepository } from '@/features/email/repositories/EmailMessageRepository';
import { RecoveryContactRepository } from '@/features/users/repositories/RecoveryContactRepository';
import { AuditService } from '@/features/accounting/services/AuditService';

const app = makeApp();
const ORIGEM = () => process.env.ALLOWED_ORIGIN || 'http://localhost:3000';
const PASSWORD = 'Passw0rd!';
const PHONE = '11988887777';
const OTHER = '21977776666';
const STATE = '/api/auth/recovery-state';
const FIRST = '/api/auth/recovery-phone/first';
const CHANGE = '/api/auth/recovery-phone';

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

async function account(opts: { boss?: string; email?: string } = {}) {
  const username = `fone-${(seq += 1)}`;
  const user = await seedUser({ username, email: opts.email, password: await bcrypt.hash(PASSWORD, 4) });
  if (opts.boss) {
    await prisma.tenantMembership.create({
      data: { tenantUserId: opts.boss, memberUserId: user.id, status: 'ACTIVE', invitedById: opts.boss },
    });
  }
  const res = await request(app).post('/api/auth/login').send({ identifier: username, password: PASSWORD });
  expect(res.status).toBe(200);
  const line = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((l) => l.startsWith('lumi_session='))!;
  return { id: user.id, email: user.email, cookie: line.split(';')[0] };
}
const as = (cookie: string) => ({ Cookie: cookie, Origin: ORIGEM() });
const post = (cookie: string, path: string, body: object) => request(app).post(path).set(as(cookie)).send(body);
const state = (cookie: string) => request(app).get(STATE).set(as(cookie));
const first = (cookie: string, phone = PHONE, currentPassword = PASSWORD) =>
  post(cookie, FIRST, { phone, currentPassword });
const change = (cookie: string, phone = OTHER) => post(cookie, CHANGE, { phone, currentPassword: PASSWORD });

const stored = async (userId: string) => (await prisma.userRecoveryContact.findUnique({ where: { userId } }))?.phone;
const notices = (userId: string) =>
  prisma.emailMessage.findMany({ where: { userId, purpose: 'RECOVERY_PHONE_NOTICE' }, orderBy: { createdAt: 'asc' } });
const trail = async (userId: string) =>
  (await prisma.auditEvent.findMany({ where: { scopeUserId: userId } })).map((e) => e.eventType);
const boom = () => new Error('falha injetada');

describe('estado (item 33)', () => {
  it('dono sem número é pedido; com número, só o final; sem sessão, 401', async () => {
    const ana = await account();
    const before = await state(ana.cookie);
    expect(before.status).toBe(200);
    expect(RecoveryStateSchema.parse(before.body.data)).toEqual({
      phoneRequired: true,
      phoneLast4: null,
      passwordRelease: null,
    });

    await prisma.userRecoveryContact.create({ data: { userId: ana.id, phone: PHONE } });
    const after = await state(ana.cookie);
    expect(RecoveryStateSchema.parse(after.body.data)).toEqual({
      phoneRequired: false,
      phoneLast4: '7777',
      passwordRelease: null,
    });
    expect(after.text).not.toContain(PHONE);
    expect((await request(app).get(STATE)).status).toBe(401);
  });

  it('funcionário: 200 com false, null, null; registro e troca são 403 do gate (critério 27)', async () => {
    const dono = await account();
    const eve = await account({ boss: dono.id });

    const res = await state(eve.cookie);
    expect([res.status, res.body.data]).toEqual([200, { phoneRequired: false, phoneLast4: null, passwordRelease: null }]);
    for (const attempt of [await first(eve.cookie), await change(eve.cookie)]) {
      expect([attempt.status, attempt.body.code]).toEqual([403, 'MEMBER_ROUTE_NOT_ENABLED']);
    }
    expect(await stored(eve.id)).toBeUndefined();
  });
});

describe('primeiro registro (item 34)', () => {
  it('grava só dígitos, escreve a trilha, enfileira um aviso e não devolve o número', async () => {
    const ana = await account();
    const res = await first(ana.cookie, '(11) 98888-7777');

    expect([res.status, res.body]).toEqual([200, { success: true }]);
    expect(await stored(ana.id)).toBe(PHONE);
    expect(await trail(ana.id)).toContain('recovery_phone.set');

    const [notice, ...rest] = await notices(ana.id);
    expect(rest).toEqual([]);
    expect(notice).toMatchObject({ sender: 'PLATFORM', status: 'QUEUED', templateKey: 'recovery-phone-notice' });
    expect(JSON.parse(notice.recipients)).toEqual([ana.email]);
    expect(notice.idempotencyKey).toMatch(new RegExp(`^phone:${ana.id}:\\d{4}-\\d\\d-\\d\\dT`));
    expect(notice.body).toContain('7777');
    expect(JSON.stringify(notice)).not.toContain(PHONE);
    expect(JSON.stringify(notice)).not.toContain('98888');
  });

  it('já tem número: 409 PHONE_ALREADY_SET, sem segundo aviso', async () => {
    const ana = await account();
    await first(ana.cookie);
    const again = await first(ana.cookie, OTHER);

    expect([again.status, again.body.code]).toEqual([409, 'PHONE_ALREADY_SET']);
    expect(await stored(ana.id)).toBe(PHONE);
    expect(await notices(ana.id)).toHaveLength(1);
  });

  it('senha errada é 400, nunca 401; telefone inválido e chave a mais são 400; nada é gravado', async () => {
    const ana = await account();
    const wrong = await first(ana.cookie, PHONE, 'errada');
    expect([wrong.status, wrong.body.code]).toEqual([400, 'CURRENT_PASSWORD_INVALID']);
    const short = await first(ana.cookie, '988887777');
    expect([short.status, short.body.code]).toEqual([400, 'PHONE_INVALID']);
    expect((await post(ana.cookie, FIRST, { phone: PHONE })).status).toBe(400);
    expect((await post(ana.cookie, FIRST, { phone: PHONE, currentPassword: PASSWORD, userId: 'x' })).status).toBe(400);
    expect((await request(app).post(FIRST).send({ phone: PHONE, currentPassword: PASSWORD })).status).toBe(401);
    const outside = await request(app)
      .post(FIRST)
      .set({ Cookie: ana.cookie, Origin: 'https://outra.example' })
      .send({ phone: PHONE, currentPassword: PASSWORD });
    expect([outside.status, outside.body.code]).toEqual([403, 'CSRF_ORIGIN_MISMATCH']);
    expect(await stored(ana.id)).toBeUndefined();
    expect(await notices(ana.id)).toHaveLength(0);
  });

  it('a senha errada soma com as rotas do segundo fator: 5 por hora, a 6ª é 429', async () => {
    const ana = await account();
    for (let i = 0; i < 3; i += 1) expect((await first(ana.cookie, PHONE, 'errada')).status).toBe(400);
    for (let i = 0; i < 2; i += 1) {
      const res = await post(ana.cookie, '/api/auth/second-factor/disable', { currentPassword: 'errada' });
      expect(res.body.code).toBe('CURRENT_PASSWORD_INVALID');
    }
    const blocked = await first(ana.cookie);
    expect([blocked.status, blocked.body.code]).toEqual([429, 'TOO_MANY_ATTEMPTS']);
    expect(await stored(ana.id)).toBeUndefined();
  });

  it('dois ao mesmo tempo: um grava, o outro recebe 409, e sai um aviso só', async () => {
    const ana = await account();
    const results = await Promise.all([first(ana.cookie, PHONE), first(ana.cookie, OTHER)]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)!.body.code).toBe('PHONE_ALREADY_SET');
    expect(await notices(ana.id)).toHaveLength(1);
    expect((await trail(ana.id)).filter((t) => t === 'recovery_phone.set')).toHaveLength(1);
  });
});

describe('aviso e gravação na mesma transação (item 35)', () => {
  it('a troca enfileira outro aviso, com o final do número novo', async () => {
    const ana = await account();
    await first(ana.cookie);
    expect((await change(ana.cookie)).status).toBe(200);

    const all = await notices(ana.id);
    expect(all).toHaveLength(2);
    expect(all[1].body).toContain('6666');
    expect(JSON.stringify(all)).not.toContain(OTHER);
    expect(JSON.stringify(all)).not.toContain(PHONE);
  });

  it('o cadastro feito ao ligar o segundo fator também avisa', async () => {
    const ana = await account();
    const res = await post(ana.cookie, '/api/auth/second-factor/setup', { currentPassword: PASSWORD, phone: PHONE });
    expect(res.status).toBe(200);
    expect(await notices(ana.id)).toHaveLength(1);
  });

  it('falhou o enfileiramento: o primeiro registro e a troca não mudam o telefone', async () => {
    const ana = await account();
    const spy = jest.spyOn(EmailMessageRepository.prototype, 'create').mockRejectedValue(boom());
    expect((await first(ana.cookie)).status).toBe(500);
    expect(await stored(ana.id)).toBeUndefined();
    expect(await trail(ana.id)).not.toContain('recovery_phone.set');

    spy.mockRestore();
    await first(ana.cookie);
    jest.spyOn(EmailMessageRepository.prototype, 'create').mockRejectedValue(boom());
    expect((await change(ana.cookie)).status).toBe(500);
    expect(await stored(ana.id)).toBe(PHONE);
    expect(await prisma.userRecoveryPhoneHistory.count({ where: { userId: ana.id } })).toBe(0);
  });

  it('falhou o enfileiramento na troca com o fator ligado: nem o telefone muda, nem o código é gasto', async () => {
    const ana = await account();
    const setup = await post(ana.cookie, '/api/auth/second-factor/setup', { currentPassword: PASSWORD, phone: PHONE });
    const { secret, recoveryPhrase, confirmPositions } = setup.body.data;
    const code = () => totp.totpCode(secret, Math.floor(Date.now() / 30000));
    const words = (confirmPositions as number[]).map((position) => ({ position, word: recoveryPhrase[position - 1] }));
    const confirm = await post(ana.cookie, '/api/auth/second-factor/confirm', { code: code(), words });
    expect(confirm.status).toBe(200);
    const cookie = ([] as string[]).concat(confirm.headers['set-cookie'] ?? []).pop()!.split(';')[0];
    await prisma.userSecondFactor.updateMany({ where: { userId: ana.id }, data: { lastCounter: null } });

    jest.spyOn(EmailMessageRepository.prototype, 'create').mockRejectedValue(boom());
    expect((await post(cookie, CHANGE, { phone: OTHER, code: code() })).status).toBe(500);
    expect(await stored(ana.id)).toBe(PHONE);
    expect((await prisma.userSecondFactor.findFirst({ where: { userId: ana.id } }))!.lastCounter).toBeNull();
  });

  it('falhou a gravação: não fica aviso (no número e na trilha, o último passo)', async () => {
    const ana = await account();
    const create = jest.spyOn(RecoveryContactRepository.prototype, 'create').mockRejectedValue(boom());
    expect((await first(ana.cookie)).status).toBe(500);
    create.mockRestore();
    const append = jest.spyOn(AuditService.prototype, 'append').mockRejectedValue(boom());
    expect((await first(ana.cookie)).status).toBe(500);
    expect(await stored(ana.id)).toBeUndefined();
    expect(await notices(ana.id)).toHaveLength(0);

    append.mockRestore();
    await first(ana.cookie);
    jest.spyOn(AuditService.prototype, 'append').mockRejectedValue(boom());
    expect((await change(ana.cookie)).status).toBe(500);
    expect(await stored(ana.id)).toBe(PHONE);
    expect(await notices(ana.id)).toHaveLength(1);
  });

  it('conta com e-mail que não recebe: o número é gravado, sem aviso', async () => {
    const ana = await account({ email: 'sem-arroba' });
    expect((await first(ana.cookie)).status).toBe(200);
    expect(await stored(ana.id)).toBe(PHONE);
    expect(await notices(ana.id)).toHaveLength(0);
  });

  it('o número inteiro não vai a log nem à trilha, nem quando a gravação falha', async () => {
    const spies = (['info', 'warn', 'error', 'debug', 'event'] as const).map((level) => jest.spyOn(logger, level));
    const ana = await account();
    const append = jest.spyOn(AuditService.prototype, 'append').mockRejectedValue(boom());
    await first(ana.cookie);
    append.mockRestore();
    await first(ana.cookie);
    await first(ana.cookie, OTHER);
    await change(ana.cookie);

    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
    const events = JSON.stringify(await prisma.auditEvent.findMany({ where: { scopeUserId: ana.id } }), (_k, v) =>
      typeof v === 'bigint' ? String(v) : v,
    );
    for (const number of [PHONE, OTHER]) {
      expect(logged).not.toContain(number);
      expect(events).not.toContain(number);
    }
  });
});

describe('limite de trocas por conta: 3 em 24 h móveis', () => {
  const history = (userId: string) => prisma.userRecoveryPhoneHistory.findMany({ where: { userId } });
  /** Faz as trocas já gravadas parecerem de `ms` atrás. */
  const age = (userId: string, ms: number) =>
    prisma.userRecoveryPhoneHistory.updateMany({ where: { userId }, data: { replacedAt: new Date(Date.now() - ms) } });
  const DAY = 24 * 60 * 60 * 1000;

  it('a 4ª troca é 429 sem gravar nada, mesmo voltando a um número antigo; passada a janela, aceita', async () => {
    const ana = await account();
    await first(ana.cookie); // o primeiro registro não conta como troca
    for (const phone of [OTHER, PHONE, OTHER]) expect((await change(ana.cookie, phone)).status).toBe(200);
    const before = {
      history: await history(ana.id),
      trail: await trail(ana.id),
      notices: await notices(ana.id),
    };

    const fourth = await change(ana.cookie, PHONE);
    expect([fourth.status, fourth.body.code]).toEqual([429, 'PHONE_CHANGE_LIMIT_DAY']);
    expect(await stored(ana.id)).toBe(OTHER);
    expect(await history(ana.id)).toEqual(before.history);
    expect(await trail(ana.id)).toEqual(before.trail);
    expect(await notices(ana.id)).toEqual(before.notices);

    await age(ana.id, DAY - 60_000);
    expect((await change(ana.cookie, PHONE)).status).toBe(429);
    await age(ana.id, DAY + 1000);
    expect((await change(ana.cookie, PHONE)).status).toBe(200);
  });

  it('duas trocas ao mesmo tempo quando só cabe uma: uma passa, a outra é 429', async () => {
    const ana = await account();
    await first(ana.cookie);
    for (const phone of [OTHER, PHONE]) expect((await change(ana.cookie, phone)).status).toBe(200);

    const results = await Promise.all([change(ana.cookie, OTHER), change(ana.cookie, '31966665555')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 429]);
    expect(await history(ana.id)).toHaveLength(3);
    expect(await notices(ana.id)).toHaveLength(4);
  });
});
