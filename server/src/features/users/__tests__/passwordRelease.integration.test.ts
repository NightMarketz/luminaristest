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
import { getFactory } from '@/lib/factory';
import { canonicalizeAuditPayload } from '@/features/accounting/domain/audit/auditCanonical';
import { RecoveryStateSchema } from '@/features/users/dtos/SecondFactorDto';
import { Role } from '../models/User.model';
import { PasswordReleaseRepository } from '../repositories/PasswordReleaseRepository';

const PASSWORD = 'SenhaAntiga1';
const HOUR = 3_600_000;
const releases = new PasswordReleaseRepository();
const app = makeApp();
const STATE = '/api/auth/recovery-state';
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
          canonicalizeAuditPayload(eventType, {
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
