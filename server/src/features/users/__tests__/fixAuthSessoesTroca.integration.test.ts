/**
 * Troca de senha ou de papel encerra as sessões abertas da conta (endurecimento de autenticação).
 * Cada caso passa pelo caminho real: login → app (middleware + rota + serviço) → banco de teste.
 *
 * Run via `npm run test:integration`.
 */
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'crypto';
import prisma from '@/lib/prisma';
import { Role } from '../models/User.model';
import { grantPlatformAdmin } from '@/jobs/grantPlatformAdminCli';
import { UserRepository } from '@/features/users/repositories/UserRepository';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';

const app = makeApp();

/** Senha gerada na hora (maiúscula + minúscula + dígito, como o DTO exige): nada fixo no repositório. */
const novaSenha = () => `Aa1${randomBytes(6).toString('hex')}`;

async function contaComSenha(username: string, role: Role = Role.USER) {
  const senha = novaSenha();
  const u = await seedUser({ username, role, password: await bcrypt.hash(senha, 4) });
  return { id: u.id, username, senha };
}

async function entrar(username: string, senha: string, rememberMe = false): Promise<string> {
  const res = await request(app).post('/api/auth/login').send({ identifier: username, password: senha, rememberMe });
  expect(res.status).toBe(200);
  return res.body.data.token as string;
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const statusDe = async (token: string) => (await request(app).get('/api/auth/me').set(bearer(token))).status;
const versaoNoBanco = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).tokenVersion;
const exp = (token: string) => (jwt.decode(token) as { exp: number }).exp;
const atualiza = (token: string, id: string, body: Record<string, unknown>) =>
  request(app).put(`/api/users/${id}`).set(bearer(token)).send(body);

beforeAll(() => {
  pushTestSchema();
}, 120000);

afterEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await disconnectDb();
});

describe('trocar a própria senha', () => {
  it('derruba as outras sessões e as antigas; o aparelho atual recebe sessão nova com o mesmo prazo', async () => {
    const ana = await contaComSenha('ana');
    const aparelho = await entrar('ana', ana.senha);
    const outroAparelho = await entrar('ana', ana.senha);
    expect(await statusDe(aparelho)).toBe(200);
    expect(await statusDe(outroAparelho)).toBe(200);

    const nova = novaSenha();
    const res = await atualiza(aparelho, ana.id, { password: nova, currentPassword: ana.senha });
    expect(res.status).toBe(200);

    expect(await statusDe(aparelho)).toBe(401); // o token antigo do próprio aparelho também caiu
    expect(await statusDe(outroAparelho)).toBe(401);

    const sessao = res.body.session as { token: string; expiresAt: string };
    expect(sessao.token).toEqual(expect.any(String));
    expect(await statusDe(sessao.token)).toBe(200); // a sessão nova funciona
    expect(JSON.stringify(res.body)).not.toContain(nova); // a senha não volta na resposta
    expect((await request(app).post('/api/auth/login').send({ identifier: 'ana', password: nova })).status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ identifier: 'ana', password: ana.senha })).status).toBe(401);
  });

  it.each([
    ['sessão curta (padrão)', false],
    ['sessão "lembrar-me"', true],
  ])('a sessão nova mantém o prazo da antiga (%s): não vira mais longa nem mais curta', async (_nome, lembrar) => {
    const bia = await contaComSenha(lembrar ? 'bia-lembra' : 'bia');
    const antigo = await entrar(bia.username, bia.senha, lembrar);

    const res = await atualiza(antigo, bia.id, { password: novaSenha(), currentPassword: bia.senha });
    expect(res.status).toBe(200);

    const sessao = res.body.session as { token: string; expiresAt: string };
    expect(exp(sessao.token)).toBe(exp(antigo));
    expect(new Date(sessao.expiresAt).getTime()).toBe(exp(antigo) * 1000);
  });

  it('a sessão nova carrega a versão e o papel que estão no banco', async () => {
    const cris = await contaComSenha('cris', Role.ADMIN);
    const antigo = await entrar('cris', cris.senha);
    const res = await atualiza(antigo, cris.id, { password: novaSenha(), currentPassword: cris.senha });
    const claims = jwt.decode(res.body.session.token) as { id: string; role: string; tokenVersion: number };
    expect(claims).toMatchObject({ id: cris.id, role: Role.ADMIN, tokenVersion: await versaoNoBanco(cris.id) });
  });

  it('conta de plataforma que troca a própria senha segue com o papel de plataforma na sessão nova', async () => {
    const pat = await contaComSenha('plataforma', 'PLATFORM_ADMIN' as unknown as Role);
    const antigo = await entrar('plataforma', pat.senha);
    const res = await atualiza(antigo, pat.id, { password: novaSenha(), currentPassword: pat.senha });
    expect(res.status).toBe(200);
    expect((jwt.decode(res.body.session.token) as { role: string }).role).toBe('PLATFORM_ADMIN');
    expect(await statusDe(res.body.session.token)).toBe(200);
    expect(await statusDe(antigo)).toBe(401);
  });

  it('senha atual errada: 400, nada muda, a sessão segue valendo', async () => {
    const dani = await contaComSenha('dani');
    const token = await entrar('dani', dani.senha);
    const antes = await versaoNoBanco(dani.id);

    const res = await atualiza(token, dani.id, { password: novaSenha(), currentPassword: 'errada-Aa1' });
    expect(res.status).toBe(400);
    expect(res.body.session).toBeUndefined();
    expect(await statusDe(token)).toBe(200);
    expect(await versaoNoBanco(dani.id)).toBe(antes);
    expect((await request(app).post('/api/auth/login').send({ identifier: 'dani', password: dani.senha })).status).toBe(200);
  });

  it('a escrita é uma só: se a troca falha no meio (nome de usuário já em uso), a senha e as sessões ficam como estavam', async () => {
    const edu = await contaComSenha('edu');
    await contaComSenha('ocupado');
    const token = await entrar('edu', edu.senha);
    const antes = await versaoNoBanco(edu.id);

    const res = await atualiza(token, edu.id, { password: novaSenha(), currentPassword: edu.senha, username: 'ocupado' });
    expect(res.status).toBe(409);
    expect(await versaoNoBanco(edu.id)).toBe(antes);
    expect(await statusDe(token)).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ identifier: 'edu', password: edu.senha })).status).toBe(200);
  });

  it('a versão sobe uma vez só por troca, na mesma escrita da senha', async () => {
    const fabi = await contaComSenha('fabi');
    const token = await entrar('fabi', fabi.senha);
    const antes = await versaoNoBanco(fabi.id);
    const hashAntes = (await prisma.user.findUniqueOrThrow({ where: { id: fabi.id } })).password;

    expect((await atualiza(token, fabi.id, { password: novaSenha(), currentPassword: fabi.senha })).status).toBe(200);

    const depois = await prisma.user.findUniqueOrThrow({ where: { id: fabi.id } });
    expect(depois.tokenVersion).toBe(antes + 1);
    expect(depois.password).not.toBe(hashAntes);
  });
});

describe('administrador troca a senha ou o papel de outra conta', () => {
  it('senha: as sessões da conta caem, a do administrador segue, outra conta não é afetada; sem sessão nova na resposta', async () => {
    const admin = await contaComSenha('admin-a', Role.ADMIN);
    const alvo = await contaComSenha('alvo');
    const vizinha = await contaComSenha('vizinha');
    const tokenAdmin = await entrar('admin-a', admin.senha);
    const tokenAlvo = await entrar('alvo', alvo.senha);
    const tokenVizinha = await entrar('vizinha', vizinha.senha);

    const nova = novaSenha();
    const res = await atualiza(tokenAdmin, alvo.id, { password: nova });
    expect(res.status).toBe(200);
    expect(res.body.session).toBeUndefined(); // a sessão nova é só de quem trocou a própria senha

    expect(await statusDe(tokenAlvo)).toBe(401);
    expect(await statusDe(tokenAdmin)).toBe(200);
    expect(await statusDe(tokenVizinha)).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ identifier: 'alvo', password: nova })).status).toBe(200);
  });

  it('papel realmente alterado (USER → ADMIN): as sessões da conta caem; entrar de novo traz o papel novo', async () => {
    const admin = await contaComSenha('admin-b', Role.ADMIN);
    const alvo = await contaComSenha('promovida');
    const tokenAdmin = await entrar('admin-b', admin.senha);
    const tokenAlvo = await entrar('promovida', alvo.senha);

    expect((await atualiza(tokenAdmin, alvo.id, { role: Role.ADMIN })).status).toBe(200);

    expect(await statusDe(tokenAlvo)).toBe(401);
    expect(await statusDe(tokenAdmin)).toBe(200);
    const novo = await entrar('promovida', alvo.senha);
    expect((jwt.decode(novo) as { role: string }).role).toBe(Role.ADMIN);
  });

  it('rebaixar um ADMIN (há outro) também derruba as sessões dele', async () => {
    const admin = await contaComSenha('admin-c', Role.ADMIN);
    const outro = await contaComSenha('admin-d', Role.ADMIN);
    const tokenAdmin = await entrar('admin-c', admin.senha);
    const tokenOutro = await entrar('admin-d', outro.senha);

    expect((await atualiza(tokenAdmin, outro.id, { role: Role.USER })).status).toBe(200);
    expect(await statusDe(tokenOutro)).toBe(401);
    expect(await statusDe(tokenAdmin)).toBe(200);
  });

  it('enviar o mesmo papel, ou mudar só o nome, não derruba ninguém e não mexe na versão', async () => {
    const admin = await contaComSenha('admin-e', Role.ADMIN);
    const alvo = await contaComSenha('estavel');
    const tokenAdmin = await entrar('admin-e', admin.senha);
    const tokenAlvo = await entrar('estavel', alvo.senha);
    const antes = await versaoNoBanco(alvo.id);

    expect((await atualiza(tokenAdmin, alvo.id, { role: Role.USER })).status).toBe(200); // mesmo papel
    expect((await atualiza(tokenAdmin, alvo.id, { name: 'Outro Nome' })).status).toBe(200);
    expect((await atualiza(tokenAlvo, alvo.id, { name: 'Nome Próprio' })).status).toBe(200);

    expect(await statusDe(tokenAlvo)).toBe(200);
    expect(await statusDe(tokenAdmin)).toBe(200);
    expect(await versaoNoBanco(alvo.id)).toBe(antes);
  });

  it('pedido recusado (sem permissão) não derruba a sessão do alvo', async () => {
    const a = await contaComSenha('conta-a');
    const b = await contaComSenha('conta-b');
    const tokenA = await entrar('conta-a', a.senha);
    const tokenB = await entrar('conta-b', b.senha);

    expect((await atualiza(tokenA, b.id, { password: novaSenha() })).status).toBe(403);
    expect(await statusDe(tokenB)).toBe(200);
  });
});

describe('outros caminhos', () => {
  it('comando de concessão de PLATFORM_ADMIN: a mudança de papel derruba as sessões antigas; repetir é no-op e não derruba', async () => {
    const gil = await contaComSenha('gil', Role.ADMIN);
    const vizinho = await contaComSenha('vizinho-gil');
    const token = await entrar('gil', gil.senha);
    const tokenVizinho = await entrar('vizinho-gil', vizinho.senha);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);

    expect(await grantPlatformAdmin(['--email', 'gil@test.co'])).toBe(0);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: gil.id } })).role).toBe('PLATFORM_ADMIN');
    expect(await statusDe(token)).toBe(401);
    expect(await statusDe(tokenVizinho)).toBe(200);

    const novo = await entrar('gil', gil.senha);
    const versao = await versaoNoBanco(gil.id);
    expect(await grantPlatformAdmin(['--email', 'gil@test.co'])).toBe(0); // já é: nada a fazer
    expect(await versaoNoBanco(gil.id)).toBe(versao);
    expect(await statusDe(novo)).toBe(200);
    jest.restoreAllMocks();
  });

  it('login emite sessão válida; sair derruba só as sessões daquela conta; entrar de novo funciona', async () => {
    const hana = await contaComSenha('hana');
    const vizinha = await contaComSenha('vizinha-hana');
    const token = await entrar('hana', hana.senha);
    const tokenVizinha = await entrar('vizinha-hana', vizinha.senha);
    expect(await statusDe(token)).toBe(200);

    expect((await request(app).post('/api/auth/logout').set(bearer(token))).status).toBe(200);
    expect(await statusDe(token)).toBe(401);
    expect(await statusDe(tokenVizinha)).toBe(200);

    expect(await statusDe(await entrar('hana', hana.senha))).toBe(200);
  });
});

/**
 * Outra escrita na mesma conta ENTRE a gravação da senha e a emissão da sessão nova (logout, redefinição por
 * administrador, rebaixamento): a sessão nova não pode nascer válida por ter lido a versão depois. Cada caso força a
 * escrita concorrente no ponto exato e confere que nenhum token entregue à pessoa funciona.
 */
describe('escrita concorrente na mesma conta durante a troca da própria senha', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  /** Executa `antes`/`depois` em volta da gravação real do repositório. */
  function emVoltaDaGravacao(opcoes: { antes?: () => Promise<void>; depois?: () => Promise<void> }) {
    const original = UserRepository.prototype.updateUser;
    return jest.spyOn(UserRepository.prototype, 'updateUser').mockImplementation(async function (this: UserRepository, ...args) {
      await opcoes.antes?.();
      const resultado = await original.apply(this, args);
      await opcoes.depois?.();
      return resultado;
    });
  }

  const sobeVersao = (id: string, extra: Record<string, unknown> = {}) =>
    prisma.user.update({ where: { id }, data: { tokenVersion: { increment: 1 }, ...extra } });

  async function trocaESessoesValidas(id: string, token: string, senha: string): Promise<string[]> {
    const res = await atualiza(token, id, { password: novaSenha(), currentPassword: senha });
    expect(res.status).toBe(200);
    const entregues = [res.body.session?.token].filter(Boolean) as string[];
    const validos: string[] = [];
    for (const t of entregues) if ((await statusDe(t)) === 200) validos.push(t);
    return validos;
  }

  it('logout gravado logo depois da escrita: a sessão nova não vale', async () => {
    const gil = await contaComSenha('gil');
    const token = await entrar('gil', gil.senha);
    emVoltaDaGravacao({ depois: async () => void (await sobeVersao(gil.id)) });
    expect(await trocaESessoesValidas(gil.id, token, gil.senha)).toEqual([]);
  });

  it('administrador redefine a senha da conta logo depois da escrita: a sessão nova não vale', async () => {
    const hana = await contaComSenha('hana');
    const token = await entrar('hana', hana.senha);
    emVoltaDaGravacao({
      depois: async () => void (await sobeVersao(hana.id, { password: await bcrypt.hash(novaSenha(), 4) })),
    });
    expect(await trocaESessoesValidas(hana.id, token, hana.senha)).toEqual([]);
  });

  it('papel rebaixado logo depois da escrita: a sessão nova não vale', async () => {
    const ivo = await contaComSenha('ivo', Role.ADMIN);
    await contaComSenha('outro-admin', Role.ADMIN);
    const token = await entrar('ivo', ivo.senha);
    emVoltaDaGravacao({ depois: async () => void (await sobeVersao(ivo.id, { role: Role.USER })) });
    expect(await trocaESessoesValidas(ivo.id, token, ivo.senha)).toEqual([]);
  });

  it('logout gravado ANTES da escrita, com o pedido já autenticado: a troca vale, mas não sai sessão nova', async () => {
    const jana = await contaComSenha('jana');
    const token = await entrar('jana', jana.senha);
    const nova = novaSenha();
    emVoltaDaGravacao({ antes: async () => void (await sobeVersao(jana.id)) });

    const res = await atualiza(token, jana.id, { password: nova, currentPassword: jana.senha });

    expect(res.status).toBe(200);
    expect(res.body.session).toBeUndefined();
    expect(await statusDe(token)).toBe(401);
    jest.restoreAllMocks();
    expect((await request(app).post('/api/auth/login').send({ identifier: 'jana', password: nova })).status).toBe(200);
  });

  it('sem concorrência o caso normal segue entregando a sessão nova, com o mesmo prazo', async () => {
    const kleo = await contaComSenha('kleo');
    const token = await entrar('kleo', kleo.senha);
    const res = await atualiza(token, kleo.id, { password: novaSenha(), currentPassword: kleo.senha });
    expect(await statusDe(res.body.session.token)).toBe(200);
    expect(exp(res.body.session.token)).toBe(exp(token));
  });
});

describe('login com a senha trocada no meio', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('senha trocada entre a conferência da senha e a emissão do token: o token do login não vale', async () => {
    const lia = await contaComSenha('lia');
    const original = UserRepository.prototype.getUserByUsername;
    jest.spyOn(UserRepository.prototype, 'getUserByUsername').mockImplementation(async function (this: UserRepository, ...args) {
      const lido = await original.apply(this, args); // a senha antiga foi lida aqui
      if (lido) {
        await prisma.user.update({
          where: { id: lido.id },
          data: { password: await bcrypt.hash(novaSenha(), 4), tokenVersion: { increment: 1 } },
        });
      }
      return lido;
    });

    const res = await request(app).post('/api/auth/login').send({ identifier: 'lia', password: lia.senha });

    if (res.status === 200) expect(await statusDe(res.body.data.token)).toBe(401);
  });
});

describe('o que a API devolve', () => {
  it('a versão do token nunca aparece nas respostas (login, troca de senha, preferências)', async () => {
    const mel = await contaComSenha('mel');
    const login = await request(app).post('/api/auth/login').send({ identifier: 'mel', password: mel.senha });
    expect(login.status).toBe(200);
    const troca = await atualiza(login.body.data.token, mel.id, { password: novaSenha(), currentPassword: mel.senha });
    expect(troca.status).toBe(200);
    const prefs = await request(app)
      .patch('/api/users/me/preferences')
      .set(bearer(troca.body.session.token))
      .send({ currency: 'USD' });
    expect(prefs.status).toBe(200);
    for (const corpo of [login.body, troca.body, prefs.body]) {
      expect(JSON.stringify(corpo)).not.toContain('tokenVersion');
    }
  });

  it('sessão nova só sai quando há troca de senha: nome, e-mail ou idioma não entregam sessão e não mexem na versão', async () => {
    const noa = await contaComSenha('noa');
    const token = await entrar('noa', noa.senha);
    const antes = await versaoNoBanco(noa.id);

    const nome = await atualiza(token, noa.id, { name: 'Noa Nova' });
    const email = await atualiza(token, noa.id, { email: 'noa-nova@exemplo.test', currentPassword: noa.senha });

    expect(nome.status).toBe(200);
    expect(email.status).toBe(200);
    expect(nome.body.session).toBeUndefined();
    expect(email.body.session).toBeUndefined();
    expect(await versaoNoBanco(noa.id)).toBe(antes);
    expect(await statusDe(token)).toBe(200);
  });
});
