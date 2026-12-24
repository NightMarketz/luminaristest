/**
 * BE-INCR-RECUPERAR-SENHA PR-6 (itens 37 e 41 a 43; critérios 29, 35 e 36): o pedido de liberação da senha. Quem abre é o
 * comando do PR-7b; aqui o pedido nasce pelo repositório. App real sobre o banco de teste.
 */
import { readFileSync } from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';
import prisma from '@/lib/prisma';
import { accountMark } from '@/lib/authDigest';
import { AUDIT_EVENT_CATALOG, getFactory } from '@/lib/factory';
import * as totp from '@/lib/totp';
import { canonicalizeAuditPayload } from '@/features/platform/domain/audit/auditCanonical';
import { RecoveryStateSchema } from '@/features/users/dtos/SecondFactorDto';
import { Role } from '../models/User.model';
import { PasswordReleaseRepository } from '../repositories/PasswordReleaseRepository';
import { PasswordResetTokenRepository } from '../repositories/PasswordResetTokenRepository';

const PASSWORD = 'SenhaAntiga1';
const HOUR = 3_600_000;
const releases = new PasswordReleaseRepository();
const app = makeApp();
const STATE = '/api/auth/recovery-state';
const CANCEL = '/api/auth/password-reset/release/cancel';
const ORIGEM = () => process.env.ALLOWED_ORIGIN || 'http://localhost:3000';
let ips = 0;

let seq = 0;
beforeAll(() => pushTestSchema(), 120000);
beforeEach(() => resetDb());
afterAll(() => disconnectDb());

async function account() {
  return seedUser({ username: `libera-${(seq += 1)}`, password: await bcrypt.hash(PASSWORD, 4) });
}

const sessionCookie = (res: request.Response) =>
  ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])
    .filter((l) => l.startsWith('lumi_session='))
    .pop()
    ?.split(';')[0];
const as = (cookie: string) => ({ Cookie: cookie, Origin: ORIGEM() });
/** Um endereço por login: o limite de rota por endereço não entra na conta destes casos. */
const login = (identifier: string, password = PASSWORD) =>
  request(app).post('/api/auth/login').set('X-Forwarded-For', `10.2.0.${(ips += 1)}`).send({ identifier, password });
const enter = async (user: { username: string }) => sessionCookie(await login(user.username))!;
const rowOf = (id: string) => prisma.passwordReleaseRequest.findUniqueOrThrow({ where: { id } });

/** O pedido que o comando `abrir` vai gravar. `ageH` é há quantas horas ele foi aberto. */
async function openRelease(user: { id: string; password: string; email: string }, ageH = 0) {
  const createdAt = new Date(Date.now() - ageH * HOUR);
  const availableAt = new Date(createdAt.getTime() + 24 * HOUR);
  return prisma.$transaction((tx) =>
    releases.create(
      {
        userId: user.id,
        requestedBy: 'Operadora Um',
        verifiedBy: 'Conferente Dois',
        documentType: 'CNH',
        checks: 'video,documento_com_foto,cnpj_confere,aviso_email,aviso_telefone',
        accountMark: accountMark(user.password, user.email),
        createdAt,
        availableAt,
        expiresAt: new Date(availableAt.getTime() + 168 * HOUR),
      },
      tx,
    ),
  );
}

describe('37: a tabela do pedido', () => {
  it('não tem onde guardar número de documento, CNPJ, telefone, e-mail nem imagem', () => {
    const schema = readFileSync(path.resolve(__dirname, '../../../../prisma/schema.prisma'), 'utf8').replace(/\r\n/g, '\n');
    const model = /^model PasswordReleaseRequest \{\n([\s\S]*?)^\}/m.exec(schema)![1];
    const columns = model
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('//') && !l.startsWith('@@'))
      .map((l) => l.split(/\s+/)[0]);
    expect(columns.sort()).toEqual(
      [
        'accountMark', 'availableAt', 'checks', 'closeReason', 'closedAt', 'closedBy', 'createdAt', 'documentType',
        'expiresAt', 'id', 'linksIssued', 'requestedBy', 'slot', 'status', 'user', 'userId', 'verifiedBy',
      ],
    );
  });

  it('um pedido aberto por conta; apagar a conta leva o pedido', async () => {
    const ana = await account();
    const first = await openRelease(ana);

    expect([first.status, first.slot, first.linksIssued]).toEqual(['PENDING', 'open', 0]);
    await expect(openRelease(ana)).rejects.toMatchObject({ code: 'P2002' });

    await prisma.user.delete({ where: { id: ana.id } });
    expect(await prisma.passwordReleaseRequest.count()).toBe(0);
  });
});

const stateOf = async (cookie: string) =>
  RecoveryStateSchema.parse((await request(app).get(STATE).set(as(cookie))).body.data).passwordRelease;

describe('43: estado e trilha', () => {
  it('o estado mostra só as duas datas do pedido da própria conta, pendente ou já liberado', async () => {
    const ana = await account();
    const [cookie, other] = [await enter(ana), await enter(await account())];
    expect(await stateOf(cookie)).toBeNull();
    const row = await openRelease(ana);
    const shown = { requestedAt: row.createdAt.toISOString(), availableAt: row.availableAt.toISOString() };

    expect(await stateOf(cookie)).toEqual(shown);
    expect(await stateOf(other)).toBeNull();
    await prisma.passwordReleaseRequest.update({ where: { id: row.id }, data: { status: 'RELEASED' } });
    expect(await stateOf(cookie)).toEqual(shown);
  });

  it('pedido vencido: null, sem escrever', async () => {
    const ana = await account();
    const cookie = await enter(ana);
    const row = await openRelease(ana, 24 + 168 + 1);

    expect(await stateOf(cookie)).toBeNull();
    expect(await rowOf(row.id)).toEqual(row);
  });

  it.each([
    ['a senha pelo perfil', false, { currentPassword: PASSWORD, password: 'OutraSenha1' }],
    ['o e-mail pelo perfil', false, { currentPassword: PASSWORD, email: 'novo@test.co' }],
    ['a senha pelo ADMIN', true, { password: 'OutraSenha2' }],
    ['o e-mail pelo ADMIN', true, { email: 'trocado@test.co' }],
  ])('35: trocar %s esconde o pedido na hora, sem escrever', async (_caso, byAdmin, body) => {
    const admin = await seedUser({ username: 'chefe', password: await bcrypt.hash(PASSWORD, 4), role: Role.ADMIN });
    const ana = await account();
    const [cookie, adminCookie] = [await enter(ana), await enter(admin)];
    const row = await openRelease(ana);

    const res = await request(app).put(`/api/users/${ana.id}`).set(as(byAdmin ? adminCookie : cookie)).send(body);
    expect(res.status).toBe(200);

    expect(await getFactory().getPasswordReleaseService().openFor(ana.id)).toBeNull();
    expect(await rowOf(row.id)).toEqual(row);
  });
});

describe('43: a trilha do pedido não leva dado pessoal', () => {
  it('cada evento password.release_* guarda só as chaves da lista', () => {
    const secret = { email: 'a@b.co', phone: '11988887777', documentNumber: '1', cnpj: '2', token: '3' };
    const keys = (eventType: string) =>
      Object.keys(
        JSON.parse(
          canonicalizeAuditPayload(AUDIT_EVENT_CATALOG, eventType, {
            ...secret,
            userId: 'u',
            requestId: 'r',
            operator: 'o',
            verifier: 'v',
            documentType: 'CNH',
            checks: 'video',
            via: 'LOGIN',
          }),
        ),
      ).sort();

    expect(keys('password.release_requested')).toEqual(['checks', 'documentType', 'operator', 'requestId', 'userId', 'verifier']);
    expect(keys('password.release_link_issued')).toEqual(['operator', 'requestId', 'userId']);
    expect(keys('password.release_cancelled')).toEqual(['operator', 'requestId', 'userId', 'via']);
    expect(keys('password.release_used')).toEqual(['requestId', 'userId']);
    expect(keys('password.release_expired')).toEqual(['requestId', 'userId']);
  });
});

const cancel = (cookie: string, currentPassword = PASSWORD) =>
  request(app).post(CANCEL).set(as(cookie)).send({ currentPassword });
const events = async (eventType: string) =>
  (await prisma.auditEvent.findMany({ where: { eventType } })).map((e) => JSON.parse(e.payload as string));
const teamLink = (user: { id: string; password: string; email: string }, secret: string) =>
  new PasswordResetTokenRepository().create({
    userId: user.id,
    secret,
    origin: 'TEAM',
    accountMark: accountMark(user.password, user.email),
    expiresAt: new Date(Date.now() + HOUR),
  });
const confirm = (token: string, newPassword = 'SenhaNova1') =>
  request(app).post('/api/auth/password-reset/confirm').set('X-Forwarded-For', `10.3.0.${(ips += 1)}`).send({ token, newPassword });
const failTrail = () =>
  prisma.$executeRawUnsafe(`CREATE TRIGGER fail_trail BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT, 'sem trilha'); END`);
const dropFailTrail = () => prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS fail_trail');
const closed = (id: string, via: string) => ({ status: 'CANCELLED', slot: `closed:${id}`, closedBy: via, closeReason: via });

describe('41: cancelar por quem está na conta', () => {
  afterEach(async () => {
    await dropFailTrail();
    jest.restoreAllMocks();
  });

  it('36: sem sessão é 401 e nada muda', async () => {
    const ana = await account();
    const row = await openRelease(ana);

    const res = await request(app).post(CANCEL).set('Origin', ORIGEM()).send({ currentPassword: PASSWORD });

    expect(res.status).toBe(401);
    expect(await rowOf(row.id)).toEqual(row);
  });

  it('cancela o pedido liberado: fecha, grava um evento, mata o link da equipe e o segundo cancelamento é 409', async () => {
    const ana = await account();
    const cookie = await enter(ana);
    const row = await openRelease(ana);
    await prisma.passwordReleaseRequest.update({ where: { id: row.id }, data: { status: 'RELEASED' } });
    await teamLink(ana, 'link-da-equipe');

    const res = await cancel(cookie);

    expect([res.status, res.body]).toEqual([200, { success: true }]);
    expect(await rowOf(row.id)).toMatchObject(closed(row.id, 'SESSION'));
    expect(await events('password.release_cancelled')).toEqual([{ userId: ana.id, requestId: row.id, via: 'SESSION' }]);
    expect(await stateOf(cookie)).toBeNull();
    expect((await confirm('link-da-equipe')).body.code).toBe('password_reset_invalid');
    const again = await cancel(cookie);
    expect([again.status, again.body.code]).toEqual([409, 'PASSWORD_RELEASE_NOT_FOUND']);
  });

  it('senha errada: 400, o pedido segue, e a 6ª tentativa é 429, somada com a das outras rotas de senha', async () => {
    const ana = await account();
    const cookie = await enter(ana);
    const row = await openRelease(ana);

    const phone = await request(app)
      .post('/api/auth/recovery-phone/first')
      .set(as(cookie))
      .send({ phone: '11988887777', currentPassword: 'errada' });
    expect(phone.body.code).toBe('CURRENT_PASSWORD_INVALID');
    for (let i = 0; i < 4; i += 1) {
      const res = await cancel(cookie, 'errada');
      expect([res.status, res.body.code]).toEqual([400, 'CURRENT_PASSWORD_INVALID']);
    }

    expect((await cancel(cookie)).status).toBe(429);
    expect(await rowOf(row.id)).toEqual(row);
    expect(await events('password.release_cancelled')).toEqual([]);
  });

  it('só alcança a própria conta: o id não vem do cliente', async () => {
    const ana = await account();
    const bia = await account();
    const cookie = await enter(bia);
    const row = await openRelease(ana);

    const forged = await request(app)
      .post(`${CANCEL}?userId=${ana.id}`)
      .set(as(cookie))
      .send({ currentPassword: PASSWORD, userId: ana.id });
    const own = await cancel(cookie);

    expect(forged.status).toBe(400);
    expect([own.status, own.body.code]).toEqual([409, 'PASSWORD_RELEASE_NOT_FOUND']);
    expect(await rowOf(row.id)).toEqual(row);
  });

  it.each([
    ['vencido', 24 + 168 + 1, false],
    ['com a senha ou o e-mail trocados depois', 0, true],
  ])('pedido %s: 409, como se não houvesse, e nada é escrito', async (_caso, ageH, staleMark) => {
    const ana = await account();
    const cookie = await enter(ana);
    const row = await openRelease(staleMark ? { ...ana, email: 'antigo@test.co' } : ana, ageH);
    await teamLink(ana, 'de-outra-origem');

    expect((await cancel(cookie)).body.code).toBe('PASSWORD_RELEASE_NOT_FOUND');
    expect(await rowOf(row.id)).toEqual(row);
    expect(await prisma.passwordResetToken.count({ where: { supersededAt: null } })).toBe(1);
  });

  it('sem trilha, nada muda: o pedido segue aberto e o link vivo', async () => {
    const ana = await account();
    const cookie = await enter(ana);
    const row = await openRelease(ana);
    await teamLink(ana, 'link-da-equipe');
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await failTrail();

    expect((await cancel(cookie)).status).toBeGreaterThanOrEqual(500);

    expect(await rowOf(row.id)).toEqual(row);
    expect(await prisma.passwordResetToken.count({ where: { supersededAt: null } })).toBe(1);
  });

  it('dois cancelamentos ao mesmo tempo: um 200, um 409 e um evento', async () => {
    const ana = await account();
    const cookie = await enter(ana);
    await openRelease(ana);

    const both = await Promise.all([cancel(cookie), cancel(cookie)]);

    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await events('password.release_cancelled')).toHaveLength(1);
  });
});

const post = (cookie: string, url: string, body: object) => request(app).post(url).set(as(cookie)).send(body);
const codeFor = (secret: string, offset = 0) => totp.totpCode(secret, Math.floor(Date.now() / 30000) + offset);

/** Liga o segundo fator pelas rotas e devolve o que o passo 2 do login pede. */
async function enableFactor(user: { id: string; username: string }) {
  const cookie = await enter(user);
  const setup = await post(cookie, '/api/auth/second-factor/setup', { currentPassword: PASSWORD, phone: '11988887777' });
  const { secret, recoveryPhrase, confirmPositions } = setup.body.data;
  const words = confirmPositions.map((position: number) => ({ position, word: recoveryPhrase[position - 1] }));
  expect((await post(cookie, '/api/auth/second-factor/confirm', { code: codeFor(secret), words })).status).toBe(200);
  await prisma.userSecondFactor.updateMany({ where: { userId: user.id }, data: { lastCounter: null } });
  return { code: () => codeFor(secret), phrase: (recoveryPhrase as string[]).join(' ') };
}

async function released(user: { id: string; password: string; email: string }) {
  const row = await openRelease(user);
  return prisma.passwordReleaseRequest.update({ where: { id: row.id }, data: { status: 'RELEASED' } });
}

describe('42: o fecho automático', () => {
  beforeAll(() => {
    process.env.AUTH_TOTP_KEYS = `1:${Buffer.alloc(32, 7).toString('base64')}`;
    process.env.AUTH_TOTP_KEY_ACTIVE = '1';
  });
  afterAll(() => {
    delete process.env.AUTH_TOTP_KEYS;
    delete process.env.AUTH_TOTP_KEY_ACTIVE;
  });
  afterEach(async () => {
    await dropFailTrail();
    jest.restoreAllMocks();
  });

  it('29: entrar com a senha cancela, com um evento, e o link da equipe morre', async () => {
    const ana = await account();
    const row = await released(ana);
    await teamLink(ana, 'link-da-equipe');

    expect((await login(ana.username)).status).toBe(200);

    expect(await rowOf(row.id)).toMatchObject(closed(row.id, 'LOGIN'));
    expect(await events('password.release_cancelled')).toEqual([{ userId: ana.id, requestId: row.id, via: 'LOGIN' }]);
    expect((await confirm('link-da-equipe')).status).toBe(400);
  });

  it('senha errada não cancela; pedido vencido fica para o comando fechar', async () => {
    const ana = await account();
    const bia = await account();
    const row = await openRelease(ana);
    const old = await openRelease(bia, 24 + 168 + 1);

    expect((await login(ana.username, 'errada')).status).toBe(401);
    expect((await login(bia.username)).status).toBe(200);

    expect(await rowOf(row.id)).toEqual(row);
    expect(await rowOf(old.id)).toEqual(old);
  });

  it.each(['code', 'recoveryPhrase'] as const)(
    'com o segundo fator, só o passo 2 (%s) cancela o pedido e mata o link',
    async (factor) => {
      const ana = await account();
      const second = await enableFactor(ana);
      const row = await released(await prisma.user.findUniqueOrThrow({ where: { id: ana.id } }));
      await teamLink(ana, 'link-da-equipe');
      const openLinks = () => prisma.passwordResetToken.count({ where: { supersededAt: null, usedAt: null } });

      const step1 = await login(ana.username);
      expect(step1.body.data).toEqual({ secondFactorRequired: true });
      expect(await rowOf(row.id)).toEqual(row);
      expect(await openLinks()).toBe(1);

      const step2 = await request(app)
        .post('/api/auth/login/second-factor')
        .set('Cookie', ([] as string[]).concat(step1.headers['set-cookie']).map((c) => c.split(';')[0]))
        .set('Origin', ORIGEM())
        .send({ [factor]: factor === 'code' ? second.code() : second.phrase });
      expect(step2.status).toBe(200);

      expect(await rowOf(row.id)).toMatchObject(closed(row.id, 'LOGIN'));
      expect(await openLinks()).toBe(0);
      expect(await events('password.release_cancelled')).toHaveLength(1);
    },
  );

  it('cadastro e a sessão reemitida pelo perfil não cancelam', async () => {
    const ana = await account();
    const cookie = await enter(ana);
    const row = await openRelease(ana);

    const profile = await request(app)
      .put(`/api/users/${ana.id}`)
      .set(as(cookie))
      .send({ currentPassword: PASSWORD, password: 'DoPerfil1' });
    expect([profile.status, Boolean(sessionCookie(profile))]).toEqual([200, true]);
    const signup = { username: 'nova-conta', email: 'nova@test.co', password: PASSWORD, recoveryPhone: '11988887777' };
    expect((await request(app).post('/api/auth/register').send(signup)).status).toBe(201);

    expect(await rowOf(row.id)).toEqual(row);
  });

  it('confirm com link do e-mail cancela via RESET', async () => {
    const ana = await account();
    const row = await openRelease(ana);
    await new PasswordResetTokenRepository().create({
      userId: ana.id,
      secret: 'do-email',
      origin: 'EMAIL',
      accountMark: accountMark(ana.password, ana.email),
      expiresAt: new Date(Date.now() + HOUR),
    });

    expect((await confirm('do-email')).status).toBe(200);

    expect(await rowOf(row.id)).toMatchObject(closed(row.id, 'RESET'));
    expect(await events('password.release_cancelled')).toEqual([{ userId: ana.id, requestId: row.id, via: 'RESET' }]);
  });

  it('confirm com link da equipe fecha como USED', async () => {
    const ana = await account();
    const row = await released(ana);
    await teamLink(ana, 'link-da-equipe');

    expect((await confirm('link-da-equipe')).status).toBe(200);

    expect(await rowOf(row.id)).toMatchObject({ status: 'USED', slot: `closed:${row.id}`, closedBy: 'RESET' });
    expect(await events('password.release_used')).toEqual([{ userId: ana.id, requestId: row.id }]);
    expect(await events('password.release_cancelled')).toEqual([]);
  });

  it('confirm que falha deixa o pedido aberto e a senha como estava', async () => {
    const ana = await account();
    const row = await released(ana);
    await teamLink(ana, 'link-da-equipe');
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await failTrail();

    expect((await confirm('link-da-equipe')).status).toBeGreaterThanOrEqual(500);

    expect(await rowOf(row.id)).toEqual(row);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ana.id } })).password).toBe(ana.password);
  });

  it.each(['TEAM', 'EMAIL'] as const)('cancelar contra confirm (%s) ao mesmo tempo: um vencedor e um evento', async (origin) => {
    const ana = await account();
    const cookie = await enter(ana);
    const row = await released(ana);
    await new PasswordResetTokenRepository().create({
      userId: ana.id,
      secret: 'corrida',
      origin,
      accountMark: accountMark(ana.password, ana.email),
      expiresAt: new Date(Date.now() + HOUR),
    });

    const both = await Promise.all([cancel(cookie), confirm('corrida')]);

    expect(both.filter((r) => r.status === 200)).toHaveLength(1);
    const closings = [...(await events('password.release_cancelled')), ...(await events('password.release_used'))];
    expect(closings).toHaveLength(1);
    expect((await rowOf(row.id)).slot).toBe(`closed:${row.id}`);
  });
});
