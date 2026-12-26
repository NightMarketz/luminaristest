/**
 * BE-INCR-RECUPERAR-SENHA, itens 19 a 23 (critérios 1 a 5, 10, 12, 14, 15, 25, 26, 34 e 36), pelo app real sobre o banco
 * de teste. O transporte é o nulo da Factory, com o `send` substituído: nada sai da máquina.
 */
import request from 'supertest';
import bcrypt from 'bcryptjs';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { generateToken } from '@/lib/jwt';
import { accountMark } from '@/lib/authDigest';
import { logger } from '@/lib/logger';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';
import { NullMailTransport, type MailMessage } from '@/features/email/services/MailTransport';
import { Role } from '../models/User.model';
import { UserRepository } from '../repositories/UserRepository';
import { PasswordResetTokenRepository } from '../repositories/PasswordResetTokenRepository';

const app = makeApp();
const REQUEST = '/api/auth/password-reset/request';
const CONFIRM = '/api/auth/password-reset/confirm';
const OLD = 'SenhaAntiga1';
const NEW = 'SenhaNova1';
const ORIGEM = process.env.ALLOWED_ORIGIN || 'http://localhost:3000';

let sent: MailMessage[] = [];
let done: Promise<void> = Promise.resolve();
let ips = 0;
/** Um endereço por pedido: os limites de rota e de rede não entram na conta destes casos. */
const nextIp = () => `10.1.${(ips >> 8) & 255}.${ips++ & 255}`;

beforeAll(() => pushTestSchema());
beforeEach(async () => {
  await resetDb();
  sent = [];
  jest.spyOn(NullMailTransport.prototype, 'send').mockImplementation(async (message?: MailMessage) => {
    sent.push(message!);
    return { ok: true, providerMessageId: 'p' } as never;
  });
  const service = getFactory().getPasswordResetService();
  const original = service.request.bind(service);
  jest.spyOn(service, 'request').mockImplementation(async (loginId, ip) => {
    const result = await original(loginId, ip);
    done = result.done;
    return result;
  });
});
afterEach(async () => {
  await done.catch(() => undefined);
  jest.restoreAllMocks();
});
afterAll(() => disconnectDb());

async function account(username: string, extra: { email?: string } = {}) {
  return seedUser({ username, password: await bcrypt.hash(OLD, 4), ...extra });
}
/** Pede o link e espera o trabalho de depois da resposta. */
async function ask(loginId: string): Promise<request.Response> {
  const res = await request(app).post(REQUEST).set('X-Forwarded-For', nextIp()).send({ loginId });
  await done;
  return res;
}
const tokenIn = (message: MailMessage) => /#t=([\w-]{43})/.exec(message.text)![1];
async function linkFor(username: string): Promise<string> {
  await ask(username);
  return tokenIn(sent.at(-1)!);
}
const confirm = (token: string, newPassword = NEW) =>
  request(app).post(CONFIRM).set('X-Forwarded-For', nextIp()).send({ token, newPassword });
const login = (identifier: string, password: string) =>
  request(app).post('/api/auth/login').set('X-Forwarded-For', nextIp()).send({ identifier, password });
const bearer = (u: { id: string; username: string; role: string }) =>
  `Bearer ${generateToken({ id: u.id, username: u.username, role: u.role, tokenVersion: 0 })}`;
const expectInvalid = (res: request.Response) => {
  expect(res.status).toBe(400);
  expect(res.body.code).toBe('password_reset_invalid');
};

describe('pedir e confirmar', () => {
  it('1: pedir o link: 200, um link aberto de 1 h, só o resumo no banco, a mensagem com o link', async () => {
    const ana = await account('ana');

    const res = await ask('ana');

    expect([res.status, res.body]).toEqual([200, { success: true }]);
    const links = await prisma.passwordResetToken.findMany();
    expect(links).toEqual([expect.objectContaining({ userId: ana.id, origin: 'EMAIL', usedAt: null, supersededAt: null })]);
    expect(Math.round((links[0].expiresAt.getTime() - links[0].createdAt.getTime()) / 1000)).toBe(3600);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual(['ana@test.co']);
    expect(sent[0].text).toContain(`${ORIGEM}/users/reset-password#t=`);
    const messages = await prisma.emailMessage.findMany();
    expect(messages).toEqual([expect.objectContaining({ purpose: 'PASSWORD_RESET', status: 'SENT', body: null })]);
    expect(JSON.stringify([links, messages])).not.toContain(tokenIn(sent[0]));
  });

  it('2 e 3: confirmar troca a senha, sobe a versão, derruba a sessão aberta, não abre outra e enfileira o aviso', async () => {
    const ana = await account('ana');
    const before = await login('ana', OLD);
    const session = `Bearer ${before.body.data.token}`;
    const token = await linkFor('ana');

    const res = await confirm(token);

    expect([res.status, res.body]).toEqual([200, { success: true }]);
    expect(res.headers['set-cookie']).toBeUndefined();
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ana.id } })).tokenVersion).toBe(1);
    expect((await request(app).get('/api/auth/me').set('Authorization', session)).status).toBe(401);
    expect((await login('ana', OLD)).status).toBe(401);
    expect((await login('ana', NEW)).status).toBe(200);
    expect(await prisma.emailMessage.findMany({ where: { purpose: 'PASSWORD_CHANGED_NOTICE' } })).toEqual([
      expect.objectContaining({ status: 'QUEUED' }),
    ]);
  });

  it('5: conta que existe e conta que não existe respondem igual, salvo data e contadores de limite', async () => {
    await account('ana');
    const shape = (res: request.Response) => ({
      status: res.status,
      text: res.text,
      headers: Object.fromEntries(
        Object.entries(res.headers).filter(([name]) => !/^(date|ratelimit.*|x-request-id)$/.test(name)),
      ),
    });

    const existe = await ask('ana');
    const naoExiste = await ask('ninguem');

    expect(shape(naoExiste)).toEqual(shape(existe));
    expect(sent).toHaveLength(1);
  });

  it('10 e 12: o segundo pedido anula o primeiro link; o link usado não serve de novo', async () => {
    await account('ana');
    const first = await linkFor('ana');
    const second = await linkFor('ana');

    expectInvalid(await confirm(first));
    expect((await confirm(second)).status).toBe(200);
    expectInvalid(await confirm(second, 'OutraSenha1'));
    expect((await login('ana', NEW)).status).toBe(200);
  });

  it('15: vencido (3 601 s), inexistente e fora do formato respondem o mesmo 400, nunca 401', async () => {
    await account('ana');
    const token = await linkFor('ana');
    jest.useFakeTimers({ now: Date.now() + 3_601_000, advanceTimers: true });
    try {
      expectInvalid(await confirm(token));
    } finally {
      jest.useRealTimers();
    }
    expectInvalid(await confirm('A'.repeat(43)));
    expectInvalid(await confirm('curto'));
    expectInvalid(await confirm(''));
    expectInvalid(await confirm('x'.repeat(500)));
  });

  it('senha fora da regra: 400 de validação, sem gastar o link', async () => {
    await account('ana');
    const token = await linkFor('ana');

    const res = await confirm(token, 'fraca');

    expect(res.status).toBe(400);
    expect(res.body.code).toBeUndefined();
    expect((await confirm(token)).status).toBe(200);
  });

  it('25: e-mail fora do formato: 200 igual, nenhuma mensagem, uma linha de log sem o endereço', async () => {
    const ana = await account('ana', { email: 'endereco-quebrado' });
    const warn = jest.spyOn(logger, 'warn');

    expect((await ask('ana')).status).toBe(200);

    expect(await prisma.emailMessage.count()).toBe(0);
    expect(warn.mock.calls).toEqual([['[password-reset] conta sem e-mail válido', { userId: ana.id }]]);
  });

  it('26: funcionário ativo recebe como o dono, na trilha do dono; o revogado não recebe', async () => {
    const dono = await account('dono');
    const ativo = await account('ativo');
    const revogado = await account('revogado');
    await prisma.tenantMembership.createMany({
      data: [
        { tenantUserId: dono.id, memberUserId: ativo.id, status: 'ACTIVE', invitedById: dono.id },
        { tenantUserId: dono.id, memberUserId: revogado.id, status: 'REVOKED', invitedById: dono.id },
      ],
    });

    expect((await ask('ativo')).status).toBe(200);
    expect((await ask('revogado')).status).toBe(200);

    expect(sent.map((m) => m.to)).toEqual([['ativo@test.co']]);
    expect(await prisma.passwordResetToken.count({ where: { userId: revogado.id } })).toBe(0);
    expect(await prisma.auditEvent.findMany({ where: { unitId: 'conta-seguranca' } })).toEqual([
      expect.objectContaining({ scopeUserId: dono.id, actorUserId: ativo.id, eventType: 'password.reset_requested' }),
    ]);
  });
});

describe('34: trocar a senha ou o e-mail por outro caminho mata o link', () => {
  const put = (who: { id: string; username: string; role: string }, id: string, data: object) =>
    request(app).put(`/api/users/${id}`).set('Authorization', bearer(who)).send(data);

  it.each([
    ['a senha pelo perfil', false, { currentPassword: OLD, password: 'DoPerfil1' }],
    ['só o e-mail pelo perfil', false, { currentPassword: OLD, email: 'novo@test.co' }],
    ['a senha pelo ADMIN', true, { password: 'DoAdmin1x' }],
    ['o e-mail pelo ADMIN', true, { email: 'novo@test.co' }],
  ])('%s', async (_caso, byAdmin, data) => {
    const ana = await account('ana');
    const admin = await seedUser({ username: 'chefe', role: Role.ADMIN });
    const token = await linkFor('ana');
    // Link da equipe, emitido antes da mudança: morre do mesmo jeito.
    const row = await prisma.user.findUniqueOrThrow({ where: { id: ana.id } });
    expect((await put(byAdmin ? admin : ana, ana.id, data)).status).toBe(200);
    await new PasswordResetTokenRepository().create({
      userId: ana.id,
      secret: 'da-equipe',
      origin: 'TEAM',
      accountMark: accountMark(row.password, row.email),
      expiresAt: new Date(Date.now() + 60_000),
    });
    const after = await prisma.user.findUniqueOrThrow({ where: { id: ana.id } });

    expectInvalid(await confirm(token));
    expectInvalid(await confirm('da-equipe'));
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ana.id } })).password).toBe(after.password);
  });

  it('trocar o nome ou sair da sessão não mata o link', async () => {
    const ana = await account('ana');
    const token = await linkFor('ana');

    expect((await put(ana, ana.id, { name: 'Ana Maria' })).status).toBe(200);
    expect((await request(app).post('/api/auth/logout').set('Authorization', bearer(ana))).status).toBe(200);

    expect((await confirm(token)).status).toBe(200);
  });
});

describe('36: só as duas rotas, e só por POST, são públicas', () => {
  it('sem sessão: 200 e 400 no POST; 401 no GET e no caminho vizinho', async () => {
    expect((await ask('ninguem')).status).toBe(200);
    expectInvalid(await confirm('nada'));
    for (const path of [REQUEST, CONFIRM]) expect((await request(app).get(path)).status).toBe(401);
    expect((await request(app).post('/api/auth/password-reset/release/cancel')).status).toBe(401);
    for (const path of [REQUEST, CONFIRM]) expect((await request(app).post(`${path}/x`)).status).toBe(401);
  });

  it('pedido mal formado: 400 de validação', async () => {
    for (const body of [{}, { loginId: '  ' }, { loginId: 'a'.repeat(255) }, { loginId: 'ana', extra: 1 }]) {
      const res = await request(app).post(REQUEST).set('X-Forwarded-For', nextIp()).send(body);
      expect(res.status).toBe(400);
    }
  });

  it('a rota tem limite em memória: o 21º pedido do mesmo endereço no minuto é 429', async () => {
    const status: number[] = [];
    for (let i = 0; i < 21; i++) {
      status.push((await request(app).post(CONFIRM).set('X-Forwarded-For', '10.9.9.9').send({})).status);
    }
    expect(status.slice(0, 20)).toEqual(Array(20).fill(400));
    expect(status[20]).toBe(429);
  });
});

describe('falha depois da resposta', () => {
  it('a leitura da conta quebra: a resposta já saiu, o erro vai ao log sem o texto digitado e nada fica solto', async () => {
    jest.spyOn(UserRepository.prototype, 'getUserByUsername').mockRejectedValue(new Error('falhou lendo segredo-xyz'));
    const error = jest.spyOn(logger, 'error');
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const res = await request(app).post(REQUEST).set('X-Forwarded-For', nextIp()).send({ loginId: 'ana' });
      await done.catch(() => undefined);
      await new Promise((resolve) => setImmediate(resolve));

      expect(res.status).toBe(200);
      expect(error.mock.calls).toEqual([['[password-reset] falha depois da resposta', { errorName: 'Error' }]]);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});

describe('14: abrir sessão mata o link', () => {
  it('a conta entra com a senha antiga: o link passa a responder 400', async () => {
    await account('ana');
    const token = await linkFor('ana');

    expect((await login('ana', OLD)).status).toBe(200);

    expectInvalid(await confirm(token));
  });

  it('senha errada não abre sessão: o link segue valendo', async () => {
    await account('ana');
    const token = await linkFor('ana');

    expect((await login('ana', 'SenhaErrada1')).status).toBe(401);

    expect((await confirm(token)).status).toBe(200);
  });
});

describe('23: origem', () => {
  const de = (path: string, origem: string) =>
    request(app).post(path).set('X-Forwarded-For', nextIp()).set('Origin', origem);

  it('de outro endereço: 403 nas duas, sem contar pedido; da tela: passa', async () => {
    await account('ana');

    for (const path of [REQUEST, CONFIRM]) {
      const res = await de(path, 'https://outro.example').send({ loginId: 'ana' });
      expect([res.status, res.body.code]).toEqual([403, 'CSRF_ORIGIN_MISMATCH']);
    }
    expect(await prisma.authThrottle.count()).toBe(0);

    expect((await de(REQUEST, ORIGEM).send({ loginId: 'ana' })).status).toBe(200);
    await done;
    expect((await de(CONFIRM, ORIGEM).send({ token: tokenIn(sent[0]), newPassword: NEW })).status).toBe(200);
  });
});
