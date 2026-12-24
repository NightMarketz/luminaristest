/**
 * Prazo da sessão pelo caminho real (login, cadastro e troca da própria senha → banco de teste).
 * Sem "lembrar-me": 24 h, o mesmo prazo do cookie da tela. Com "lembrar-me": 30 dias.
 * A troca da própria senha reemite a sessão com o prazo que ela já tinha.
 *
 * Run via `npm run test:integration`.
 */
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'crypto';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';

const app = makeApp();
const DIA = 24 * 60 * 60;

const novaSenha = () => `Aa1${randomBytes(6).toString('hex')}`;
const claims = (token: string) => jwt.decode(token) as { iat: number; exp: number };
const duracao = (token: string) => claims(token).exp - claims(token).iat;

async function contaComSenha(username: string) {
  const senha = novaSenha();
  const u = await seedUser({ username, password: await bcrypt.hash(senha, 4) });
  return { id: u.id, username, senha };
}

async function entrar(username: string, senha: string, rememberMe?: boolean): Promise<string> {
  const corpo = rememberMe === undefined ? { identifier: username, password: senha } : { identifier: username, password: senha, rememberMe };
  const res = await request(app).post('/api/auth/login').send(corpo);
  expect(res.status).toBe(200);
  return res.body.data.token as string;
}

beforeAll(() => {
  pushTestSchema();
}, 120000);

afterEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await disconnectDb();
});

describe('prazo da sessão', () => {
  it('login sem "lembrar-me" (omitido ou falso): 24 h exatas', async () => {
    const ana = await contaComSenha('ana');
    expect(duracao(await entrar('ana', ana.senha))).toBe(DIA);
    expect(duracao(await entrar('ana', ana.senha, false))).toBe(DIA);
  });

  it('login com "lembrar-me": 30 dias', async () => {
    const bia = await contaComSenha('bia');
    expect(duracao(await entrar('bia', bia.senha, true))).toBe(30 * DIA);
  });

  it('o cadastro segue o mesmo prazo de 24 h', async () => {
    const senha = novaSenha();
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'cris', email: 'cris@example.com', name: 'Cris', password: senha, recoveryPhone: '11988887777' });
    expect(res.status).toBe(201);
    expect(duracao(res.body.data.token as string)).toBe(DIA);
  });

  it('trocar a própria senha numa sessão curta: a sessão nova não passa do prazo original', async () => {
    const duda = await contaComSenha('duda');
    const antigo = await entrar('duda', duda.senha);

    const res = await request(app)
      .put(`/api/users/${duda.id}`)
      .set({ Authorization: `Bearer ${antigo}` })
      .send({ password: novaSenha(), currentPassword: duda.senha });
    expect(res.status).toBe(200);

    const sessao = res.body.session as { token: string; expiresAt: string };
    expect(claims(sessao.token).exp).toBe(claims(antigo).exp);
    expect(claims(sessao.token).exp - Math.floor(Date.now() / 1000)).toBeLessThanOrEqual(DIA);
    expect(new Date(sessao.expiresAt).getTime()).toBe(claims(antigo).exp * 1000);
  });

  it('trocar a própria senha numa sessão "lembrar-me": segue valendo 30 dias, nem mais nem menos', async () => {
    const edu = await contaComSenha('edu');
    const antigo = await entrar('edu', edu.senha, true);

    const res = await request(app)
      .put(`/api/users/${edu.id}`)
      .set({ Authorization: `Bearer ${antigo}` })
      .send({ password: novaSenha(), currentPassword: edu.senha });
    expect(res.status).toBe(200);

    expect(claims(res.body.session.token).exp).toBe(claims(antigo).exp);
    expect(duracao(antigo)).toBe(30 * DIA);
  });
});
