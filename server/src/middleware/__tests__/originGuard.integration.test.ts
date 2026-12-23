/**
 * Guarda de origem da sessão em cookie (BE-INCR-FIX-AUTH-CONTA-19, PR-1; critérios 2 e 5): escrita autenticada por
 * cookie só passa com o `Origin` da tela. O cookie vai direto, sem navegador — vale com ou sem `SameSite`.
 *
 * Run via `npm run test:integration`.
 */
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp, signToken } from '@test/helpers';

const app = makeApp();
const ORIGEM = () => process.env.ALLOWED_ORIGIN || 'http://localhost:3000';
const ALHEIA = 'https://vizinho.exemplo';

const novaSenha = () => `Aa1${randomBytes(6).toString('hex')}`;

async function conta(username: string) {
  const u = await seedUser({ username, name: 'Original' });
  return { id: u.id, username, token: signToken({ id: u.id, username }) };
}
const nomeDe = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).name;
const versaoDe = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).tokenVersion;

beforeAll(() => {
  pushTestSchema();
}, 120000);

afterEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await disconnectDb();
});

describe.each(['lumi_session', 'auth_token'])('escrita autenticada pelo cookie %s (critério 2)', (cookie) => {
  it.each([
    ['de outro endereço', ALHEIA],
    ['sem Origin', undefined],
    ['com Origin "null"', 'null'],
  ])('%s: 403 CSRF_ORIGIN_MISMATCH e nada é escrito', async (_nome, origem) => {
    const ana = await conta('ana');
    const pedido = request(app).put(`/api/users/${ana.id}`).set('Cookie', `${cookie}=${ana.token}`);
    if (origem) pedido.set('Origin', origem);
    const res = await pedido.send({ name: 'Invadido' });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ code: 'CSRF_ORIGIN_MISMATCH', message: expect.any(String) });
    expect(JSON.stringify(res.body)).not.toContain(ALHEIA);
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await nomeDe(ana.id)).toBe('Original');
  });

  it('formulário de outro endereço (urlencoded) e rota sem corpo (logout) também são recusados', async () => {
    const ana = await conta('ana');
    const form = await request(app)
      .put(`/api/users/${ana.id}`)
      .set('Cookie', `${cookie}=${ana.token}`)
      .set('Origin', ALHEIA)
      .type('form')
      .send('name=Invadido');
    expect(form.status).toBe(403);
    const sair = await request(app).post('/api/auth/logout').set('Cookie', `${cookie}=${ana.token}`).set('Origin', ALHEIA);
    expect(sair.status).toBe(403);
    expect(await nomeDe(ana.id)).toBe('Original');
    expect(await versaoDe(ana.id)).toBe(0);
  });

  it('com o Origin da tela a escrita passa', async () => {
    const ana = await conta('ana');
    const res = await request(app)
      .put(`/api/users/${ana.id}`)
      .set({ Cookie: `${cookie}=${ana.token}`, Origin: ORIGEM() })
      .send({ name: 'Ana' });
    expect(res.status).toBe(200);
    expect(await nomeDe(ana.id)).toBe('Ana');
  });

  it('leitura (GET e HEAD) não exige Origin', async () => {
    const ana = await conta('ana');
    for (const metodo of ['get', 'head'] as const) {
      const res = await request(app)[metodo]('/api/auth/me').set('Cookie', `${cookie}=${ana.token}`);
      expect(res.status).toBe(200);
    }
  });
});

describe('quem não usa o cookie não passa pela guarda', () => {
  it('Authorization escreve de qualquer Origin, mesmo com o cookie junto', async () => {
    const ana = await conta('ana');
    const res = await request(app)
      .put(`/api/users/${ana.id}`)
      .set({ Authorization: `Bearer ${ana.token}`, Cookie: `lumi_session=${ana.token}`, Origin: ALHEIA })
      .send({ name: 'Ana' });
    expect(res.status).toBe(200);
  });

  it('rota pública sem sessão não é recusada pela origem (webhook)', async () => {
    const res = await request(app).post('/api/payment-collection/webhook/conta-x').set('Origin', ALHEIA).send({});
    expect(res.body.code).not.toBe('CSRF_ORIGIN_MISMATCH');
  });
});

describe('login e cadastro (critério 5)', () => {
  it('Origin de outro endereço: 403 sem cookie, e 11 seguidos não esgotam o limite do login', async () => {
    const senha = novaSenha();
    await seedUser({ username: 'ana', password: await bcrypt.hash(senha, 4) });
    const corpo = { identifier: 'ana', password: senha };

    for (let i = 0; i < 11; i += 1) {
      const res = await request(app).post('/api/auth/login').set('Origin', ALHEIA).send(corpo);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('CSRF_ORIGIN_MISMATCH');
      expect(res.headers['set-cookie']).toBeUndefined();
    }

    const legitimo = await request(app).post('/api/auth/login').set('Origin', ORIGEM()).send(corpo);
    expect(legitimo.status).toBe(200);
    // Cliente que não é navegador não manda Origin: passa.
    expect((await request(app).post('/api/auth/login').send(corpo)).status).toBe(200);
  });

  it('a variação de caixa e barra final não contorna a guarda', async () => {
    const res = await request(app).post('/api/AUTH/Login/').set('Origin', ALHEIA).send({ identifier: 'a', password: 'b' });
    expect(res.status).toBe(403);
  });

  it('cadastro de outro endereço: 403 e a conta não nasce', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set('Origin', ALHEIA)
      .send({ name: 'Zé', username: 'ze', email: 'ze@teste.co', password: novaSenha() });
    expect(res.status).toBe(403);
    expect(await prisma.user.count({ where: { username: 'ze' } })).toBe(0);
  });
});
