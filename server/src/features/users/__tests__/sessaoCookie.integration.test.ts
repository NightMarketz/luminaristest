/**
 * Sessão em cookie `httpOnly` (BE-INCR-FIX-AUTH-CONTA-19, PR-1; critérios 1, 3, 4 e 7). Cada caso passa pelo app real
 * (middleware + rota + serviço) sobre o banco de teste. O nome do cookie vai escrito aqui de propósito: é o contrato.
 *
 * Run via `npm run test:integration`.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'crypto';
import prisma from '@/lib/prisma';
import { UserRepository } from '../repositories/UserRepository';
import { AccessLogRecordSchema, type AccessLogRecord } from '@/lib/accessLog';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';

const app = makeApp();
const ORIGEM = () => process.env.ALLOWED_ORIGIN || 'http://localhost:3000';
const DIA = 86_400;

const novaSenha = () => `Aa1${randomBytes(6).toString('hex')}`;

async function contaComSenha(username: string) {
  const senha = novaSenha();
  const u = await seedUser({ username, password: await bcrypt.hash(senha, 4) });
  return { id: u.id, username, senha };
}

/** As linhas `Set-Cookie` de um cookie pelo nome, na ordem em que o navegador as aplicaria. */
function cookiesDe(res: request.Response, nome: string): string[] {
  const todas = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  return todas.filter((linha) => linha.startsWith(`${nome}=`));
}
const valorDe = (linha: string) => linha.split(';')[0].split('=')[1];
const maxAgeDe = (linha: string) => Number(/Max-Age=(\d+)/.exec(linha)?.[1]);
const apagado = (linha: string) => valorDe(linha) === '' && /Expires=Thu, 01 Jan 1970/.test(linha);
const exp = (token: string) => (jwt.decode(token) as { exp: number }).exp;
const versaoNoBanco = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).tokenVersion;

const login = (username: string, password: string, rememberMe = false) =>
  request(app).post('/api/auth/login').send({ identifier: username, password, rememberMe });

async function entrar(username: string, senha: string, rememberMe = false) {
  const res = await login(username, senha, rememberMe);
  expect(res.status).toBe(200);
  const linha = cookiesDe(res, 'lumi_session')[0];
  expect(linha).toBeDefined();
  return { token: valorDe(linha), cookie: `lumi_session=${valorDe(linha)}`, linha, corpo: res.body };
}

const comCookie = (cookie: string) => ({ Cookie: cookie, Origin: ORIGEM() });
const eu = (cabecalhos: Record<string, string>) => request(app).get('/api/auth/me').set(cabecalhos);

beforeAll(() => {
  pushTestSchema();
}, 120000);

afterEach(async () => {
  delete process.env.LOG_ACCESS_DIR;
  await resetDb();
});

afterAll(async () => {
  await disconnectDb();
});

describe('emissão do cookie (critério 1)', () => {
  it.each([
    ['sessão padrão', false, DIA],
    ['"lembrar-me"', true, 30 * DIA],
  ])('login, %s: HttpOnly, Path=/, SameSite=Strict, sem Domain, Max-Age igual ao prazo', async (_nome, lembrar, prazo) => {
    const ana = await contaComSenha('ana');
    const { linha, token, corpo } = await entrar('ana', ana.senha, lembrar);

    expect(linha).toContain('HttpOnly');
    expect(linha).toContain('Path=/;');
    expect(linha).toContain('SameSite=Strict');
    expect(linha).not.toMatch(/Domain=/i);
    expect(maxAgeDe(linha)).toBeGreaterThanOrEqual(prazo - 2);
    expect(maxAgeDe(linha)).toBeLessThanOrEqual(prazo);
    expect(corpo.data.token).toBe(token); // o corpo de hoje continua: a tela antiga usa o token dele
    expect(JSON.stringify(corpo)).not.toContain('tokenVersion');
  });

  it('cadastro grava o mesmo cookie, e o cookie abre a sessão', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bia', username: 'bia', email: 'bia@teste.co', password: novaSenha(), recoveryPhone: '11988887777' });
    expect(res.status).toBe(201);
    const linha = cookiesDe(res, 'lumi_session')[0];
    expect(valorDe(linha)).toBe(res.body.data.token);
    expect((await eu({ Cookie: `lumi_session=${valorDe(linha)}` })).status).toBe(200);
  });

  it('login que falha não grava cookie', async () => {
    const ana = await contaComSenha('ana');
    const res = await login(ana.username, novaSenha());
    expect(res.status).toBe(401);
    expect(res.headers['set-cookie']).toBeUndefined();
  });
});

describe('a tela antiga segue (Authorization)', () => {
  it('login pelo corpo + Authorization lê e escreve sem Origin', async () => {
    const ana = await contaComSenha('ana');
    const { corpo } = await entrar('ana', ana.senha);
    const bearer = { Authorization: `Bearer ${corpo.data.token}` };
    expect((await eu(bearer)).status).toBe(200);
    const res = await request(app).put(`/api/users/${ana.id}`).set(bearer).send({ name: 'Ana Nova' });
    expect(res.status).toBe(200);
  });
});

describe('adoção do cookie antigo (critério 3)', () => {
  it('GET com auth_token responde 200, grava lumi_session com o mesmo prazo e não muda a versão', async () => {
    const ana = await contaComSenha('ana');
    const { token } = await entrar('ana', ana.senha);
    const antes = await versaoNoBanco(ana.id);

    const res = await eu({ Cookie: `auth_token=${token}` });

    expect(res.status).toBe(200);
    const linha = cookiesDe(res, 'lumi_session')[0];
    expect(valorDe(linha)).toBe(token);
    expect(linha).toContain('HttpOnly');
    expect(maxAgeDe(linha)).toBeGreaterThanOrEqual(exp(token) - Math.floor(Date.now() / 1000) - 2);
    expect(maxAgeDe(linha)).toBeLessThanOrEqual(exp(token) - Math.floor(Date.now() / 1000) + 2);
    expect(await versaoNoBanco(ana.id)).toBe(antes);
  });

  it('cookie novo e Authorization não regravam nada', async () => {
    const ana = await contaComSenha('ana');
    const { token, cookie } = await entrar('ana', ana.senha);
    expect((await eu({ Cookie: cookie })).headers['set-cookie']).toBeUndefined();
    expect((await eu({ Authorization: `Bearer ${token}`, Cookie: `auth_token=${token}` })).headers['set-cookie']).toBeUndefined();
  });

  it('logout pelo cookie antigo termina apagando o novo (a adoção vem antes, a limpeza vence)', async () => {
    const ana = await contaComSenha('ana');
    const { token } = await entrar('ana', ana.senha);
    const res = await request(app).post('/api/auth/logout').set(comCookie(`auth_token=${token}`));
    expect(res.status).toBe(200);
    expect(apagado(cookiesDe(res, 'lumi_session').at(-1) as string)).toBe(true);
    expect(cookiesDe(res, 'auth_token').length).toBeGreaterThan(0);
  });
});

describe('401 e o cookie (critério 4 e item 6, emendados em 23/12/2026)', () => {
  it.each(['lumi_session', 'auth_token'])('logout em outro aparelho (%s): 401 sem apagar o cookie, e o login seguinte funciona com o velho gravado', async (nome) => {
    const ana = await contaComSenha('ana');
    const aqui = await entrar('ana', ana.senha);
    const outro = await entrar('ana', ana.senha);
    expect((await eu({ Cookie: aqui.cookie })).status).toBe(200);

    const saiu = await request(app).post('/api/auth/logout').set(comCookie(outro.cookie));
    expect(saiu.status).toBe(200);
    expect(apagado(cookiesDe(saiu, 'lumi_session')[0])).toBe(true);

    const velho = `${nome}=${aqui.token}`;
    const res = await eu({ Cookie: velho });
    expect(res.status).toBe(401);
    expect(res.headers['set-cookie']).toBeUndefined(); // o cookie guardado pode já ser o novo

    const denovo = await login('ana', ana.senha).set(comCookie(velho));
    expect(denovo.status).toBe(200);
    expect((await eu({ Cookie: `lumi_session=${valorDe(cookiesDe(denovo, 'lumi_session')[0])}` })).status).toBe(200);
  });

  it('token vencido e conta apagada continuam apagando', async () => {
    const ana = await contaComSenha('ana');
    const vencido = jwt.sign({ id: ana.id, username: 'ana', role: 'USER', exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET as string);
    const { cookie } = await entrar('ana', ana.senha);
    const expirado = await eu({ Cookie: `lumi_session=${vencido}` });
    expect(expirado.status).toBe(401);
    expect(apagado(cookiesDe(expirado, 'lumi_session')[0])).toBe(true);

    await prisma.user.delete({ where: { id: ana.id } });
    const orfa = await eu({ Cookie: cookie });
    expect(orfa.status).toBe(401);
    expect(apagado(cookiesDe(orfa, 'lumi_session')[0])).toBe(true);
  });

  it.each([
    ['cookie que não é token', 'lumi_session=lixo'],
    ['cookie com codificação quebrada', 'lumi_session=%E0%A4%A'],
    ['cookie antigo inválido', 'auth_token=lixo'],
  ])('%s: 401 e limpeza', async (_nome, cookie) => {
    const res = await eu({ Cookie: cookie });
    expect(res.status).toBe(401);
    expect(apagado(cookiesDe(res, 'lumi_session')[0])).toBe(true);
  });

  it('banco falhando no logout: 503 sem apagar o cookie, e a sessão continua a mesma quando ele volta', async () => {
    const ana = await contaComSenha('ana');
    const { cookie } = await entrar('ana', ana.senha);
    const antes = await versaoNoBanco(ana.id);

    const leitura = jest.spyOn(UserRepository.prototype, 'getAuthState').mockRejectedValue(new Error('banco fora'));
    try {
      const sair = await request(app).post('/api/auth/logout').set(comCookie(cookie));
      expect(sair.status).toBe(503);
      expect(sair.body.code).toBe('SESSION_CHECK_UNAVAILABLE');
      expect(sair.headers['set-cookie']).toBeUndefined();
      expect((await eu({ Cookie: cookie })).status).toBe(503);
      expect(leitura).toHaveBeenCalledTimes(2);
    } finally {
      leitura.mockRestore();
    }

    expect(await versaoNoBanco(ana.id)).toBe(antes);
    expect((await eu({ Cookie: cookie })).status).toBe(200);
    expect((await request(app).post('/api/auth/logout').set(comCookie(cookie))).status).toBe(200);
    expect((await request(app).post('/api/auth/logout').set(comCookie(cookie))).status).toBe(401);
  });

  it('Authorization inválido responde 401 sem mexer em cookie', async () => {
    const res = await eu({ Authorization: 'Bearer lixo' });
    expect(res.status).toBe(401);
    expect(res.headers['set-cookie']).toBeUndefined();
  });
});

describe('troca da própria senha (critério 7)', () => {
  it('regrava o cookie com o mesmo prazo; os outros aparelhos recebem 401', async () => {
    const ana = await contaComSenha('ana');
    const aqui = await entrar('ana', ana.senha, true);
    const outro = await entrar('ana', ana.senha);

    const res = await request(app)
      .put(`/api/users/${ana.id}`)
      .set(comCookie(aqui.cookie))
      .send({ password: novaSenha(), currentPassword: ana.senha });
    expect(res.status).toBe(200);

    const linha = cookiesDe(res, 'lumi_session').at(-1) as string;
    const novo = valorDe(linha);
    expect(novo).toBe(res.body.session.token);
    expect(exp(novo)).toBe(exp(aqui.token));
    expect(linha).toContain('HttpOnly');
    expect((await eu({ Cookie: `lumi_session=${novo}` })).status).toBe(200);
    expect((await eu({ Cookie: outro.cookie })).status).toBe(401);
    expect((await eu({ Cookie: aqui.cookie })).status).toBe(401);
  });
});

describe('transporte no registro de acesso', () => {
  it('grava bearer, legacy-cookie e cookie conforme o caminho usado', async () => {
    const ana = await contaComSenha('ana');
    const { token, cookie } = await entrar('ana', ana.senha);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luminaris-transporte-'));
    process.env.LOG_ACCESS_DIR = dir;
    try {
      await eu({ Authorization: `Bearer ${token}` });
      await eu({ Cookie: `auth_token=${token}` });
      await eu({ Cookie: cookie });
      await new Promise((r) => setImmediate(r));

      const linhas: AccessLogRecord[] = fs
        .readdirSync(dir)
        .flatMap((n) => fs.readFileSync(path.join(dir, n), 'utf8').split('\n').filter(Boolean))
        .map((l) => AccessLogRecordSchema.parse(JSON.parse(l)));
      expect(linhas.map((l) => l.transport)).toEqual(['bearer', 'legacy-cookie', 'cookie']);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('linha antiga, sem o campo, continua válida', () => {
    const antiga = {
      timestamp: '2026-12-01T00:00:00.000Z', ip: '127.0.0.1', port: null, userId: 'u', method: 'GET', route: '/api', requestId: 'r',
    };
    expect(AccessLogRecordSchema.safeParse(antiga).success).toBe(true);
  });
});
