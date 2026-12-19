/**
 * Sessão sem linha de usuário e gestão de contas privilegiadas (endurecimento de autenticação).
 * Cada caso passa pelo caminho real (middleware + rota + serviço + banco de teste), não só pela policy.
 *
 * Run via `npm run test:integration`.
 */
import request from 'supertest';
import bcrypt from 'bcryptjs';
import prisma from '@/lib/prisma';
import { UserService } from '../services/UserService';
import { UserRepository } from '../repositories/UserRepository';
import { UserPolicy } from '../policies/UserPolicy';
import { Role } from '../models/User.model';
import { ForbiddenError } from '@/lib/errors';
import { grantPlatformAdmin } from '@/jobs/grantPlatformAdminCli';
import type { IChunkVectorRepository } from '@/features/documents/repositories/IChunkVectorRepository';
import { pushTestSchema, resetDb, disconnectDb, seedUser, ctxFor, makeApp, authHeader } from '@test/helpers';

const app = makeApp();
const repo = new UserRepository();
const PLATFORM = 'PLATFORM_ADMIN' as unknown as Role; // fora do enum do domínio de propósito (só o CLI concede)

function makeService() {
  const vectors = { deleteByUser: jest.fn().mockResolvedValue(undefined) } as unknown as IChunkVectorRepository;
  return new UserService(repo, new UserPolicy(), vectors);
}

async function roleInDb(id: string): Promise<string | undefined> {
  return (await prisma.user.findUnique({ where: { id } }))?.role;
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

describe('sessão de usuário que não existe mais', () => {
  it('um token válido de usuário existente passa; depois de o usuário ser apagado, o mesmo token dá 401', async () => {
    const u = await seedUser({ username: 'fantasma', role: Role.ADMIN });
    const header = authHeader({ id: u.id, username: u.username, role: Role.ADMIN });

    const antes = await request(app).get('/api/dynamic-tables').set(header);
    expect(antes.status).not.toBe(401);

    await prisma.user.delete({ where: { id: u.id } });

    const depois = await request(app).get('/api/dynamic-tables').set(header);
    expect(depois.status).toBe(401);
    expect(depois.body.code).toBe('UNAUTHORIZED');
  });

  it('o papel dentro do token não vale sem a linha do usuário: rota só de ADMIN também dá 401 (não 200)', async () => {
    const u = await seedUser({ username: 'root', role: Role.ADMIN });
    const header = authHeader({ id: u.id, username: u.username, role: Role.ADMIN });
    await prisma.user.delete({ where: { id: u.id } });

    const res = await request(app).get('/api/users').set(header);
    expect(res.status).toBe(401);
  });

  it('um id que nunca existiu (token assinado com a chave certa) dá 401', async () => {
    const res = await request(app)
      .get('/api/dynamic-tables')
      .set(authHeader({ id: 'nunca-existiu', username: 'x', role: Role.USER }));
    expect(res.status).toBe(401);
  });
});

describe('PUT/DELETE /api/users/:id — conta PLATFORM_ADMIN', () => {
  async function cenario() {
    const admin = await seedUser({ username: 'root', role: Role.ADMIN });
    const plat = await seedUser({ username: 'plataforma', name: 'Plataforma', role: PLATFORM });
    const comum = await seedUser({ username: 'comum', name: 'Comum', role: Role.USER });
    const adminHeader = authHeader({ id: admin.id, username: admin.username, role: Role.ADMIN });
    return { admin, plat, comum, adminHeader };
  }

  it('ADMIN não edita nome, e-mail nem senha de um PLATFORM_ADMIN (403, nada muda no banco)', async () => {
    const { plat, adminHeader } = await cenario();
    const antes = await prisma.user.findUnique({ where: { id: plat.id } });

    for (const body of [{ name: 'Outro' }, { email: 'outro@test.co' }, { password: 'Novasenha1' }]) {
      const res = await request(app).put(`/api/users/${plat.id}`).set(adminHeader).send(body);
      expect(res.status).toBe(403);
    }

    const depois = await prisma.user.findUnique({ where: { id: plat.id } });
    expect(depois?.name).toBe(antes?.name);
    expect(depois?.email).toBe(antes?.email);
    expect(depois?.password).toBe(antes?.password);
    expect(depois?.role).toBe('PLATFORM_ADMIN');
  });

  it('ADMIN não rebaixa um PLATFORM_ADMIN (403, papel intacto)', async () => {
    const { plat, adminHeader } = await cenario();
    for (const role of [Role.USER, Role.ADMIN]) {
      const res = await request(app).put(`/api/users/${plat.id}`).set(adminHeader).send({ role });
      expect(res.status).toBe(403);
    }
    expect(await roleInDb(plat.id)).toBe('PLATFORM_ADMIN');
  });

  it('ADMIN não apaga um PLATFORM_ADMIN (403, a linha continua no banco)', async () => {
    const { plat, adminHeader } = await cenario();
    const res = await request(app).delete(`/api/users/${plat.id}`).set(adminHeader);
    expect(res.status).toBe(403);
    expect(await roleInDb(plat.id)).toBe('PLATFORM_ADMIN');
  });

  it('o PLATFORM_ADMIN continua editando a si mesmo (200)', async () => {
    const { plat } = await cenario();
    const res = await request(app)
      .put(`/api/users/${plat.id}`)
      .set(authHeader({ id: plat.id, username: plat.username, role: PLATFORM }))
      .send({ name: 'Plataforma 2' });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Plataforma 2');
    expect(await roleInDb(plat.id)).toBe('PLATFORM_ADMIN');
  });

  it('o PLATFORM_ADMIN não muda o próprio papel pela API (403)', async () => {
    const { plat } = await cenario();
    const res = await request(app)
      .put(`/api/users/${plat.id}`)
      .set(authHeader({ id: plat.id, username: plat.username, role: PLATFORM }))
      .send({ role: Role.USER });
    expect(res.status).toBe(403);
    expect(await roleInDb(plat.id)).toBe('PLATFORM_ADMIN');
  });

  it('ADMIN segue gerindo USER: edita, promove a ADMIN e apaga (200)', async () => {
    const { comum, adminHeader } = await cenario();
    const edit = await request(app).put(`/api/users/${comum.id}`).set(adminHeader).send({ name: 'Comum 2' });
    expect(edit.status).toBe(200);
    const promove = await request(app).put(`/api/users/${comum.id}`).set(adminHeader).send({ role: Role.ADMIN });
    expect(promove.status).toBe(200);
    expect(await roleInDb(comum.id)).toBe('ADMIN');
    const apaga = await request(app).delete(`/api/users/${comum.id}`).set(adminHeader);
    expect(apaga.status).toBe(200);
    expect(await prisma.user.findUnique({ where: { id: comum.id } })).toBeNull();
  });

  it('ADMIN segue editando outro ADMIN (200)', async () => {
    const { adminHeader } = await cenario();
    const outro = await seedUser({ username: 'outro-admin', role: Role.ADMIN });
    const res = await request(app).put(`/api/users/${outro.id}`).set(adminHeader).send({ name: 'Outro Admin' });
    expect(res.status).toBe(200);
  });

  it('o ADMIN que edita a si mesmo continua precisando da senha atual para trocar a senha', async () => {
    const hash = await bcrypt.hash('Senha123', 4);
    const admin = await seedUser({ username: 'adm', role: Role.ADMIN, password: hash });
    const header = authHeader({ id: admin.id, username: admin.username, role: Role.ADMIN });
    const semAtual = await request(app).put(`/api/users/${admin.id}`).set(header).send({ password: 'Nova12345' });
    expect(semAtual.status).toBe(400);
    const comAtual = await request(app)
      .put(`/api/users/${admin.id}`)
      .set(header)
      .send({ password: 'Nova12345', currentPassword: 'Senha123' });
    expect(comAtual.status).toBe(200);
  });
});

describe('UserService — promoção a PLATFORM_ADMIN e caminho do alvo lido do banco', () => {
  it('ADMIN não promove outro usuário nem a si mesmo a PLATFORM_ADMIN (Forbidden, papel intacto)', async () => {
    const admin = await seedUser({ username: 'root', role: Role.ADMIN });
    const comum = await seedUser({ username: 'comum', role: Role.USER });
    const actor = ctxFor({ id: admin.id, username: admin.username, role: Role.ADMIN });
    const service = makeService();

    await expect(service.updateUser(comum.id, { role: PLATFORM }, actor)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.updateUser(admin.id, { role: PLATFORM }, actor)).rejects.toBeInstanceOf(ForbiddenError);

    expect(await roleInDb(comum.id)).toBe('USER');
    expect(await roleInDb(admin.id)).toBe('ADMIN');
  });

  it('o papel do alvo vem do banco: ADMIN é barrado no serviço mesmo sem passar pela rota', async () => {
    const admin = await seedUser({ username: 'root', role: Role.ADMIN });
    const plat = await seedUser({ username: 'plataforma', role: PLATFORM });
    const actor = ctxFor({ id: admin.id, username: admin.username, role: Role.ADMIN });
    const service = makeService();

    await expect(service.updateUser(plat.id, { name: 'X' }, actor)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.deleteUser(plat.id, actor)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await roleInDb(plat.id)).toBe('PLATFORM_ADMIN');
  });

  it('a ordem de respostas não muda: alvo inexistente continua NotFound para ADMIN e Forbidden para USER', async () => {
    const admin = await seedUser({ username: 'root', role: Role.ADMIN });
    const comum = await seedUser({ username: 'comum', role: Role.USER });
    const service = makeService();
    const adminCtx = ctxFor({ id: admin.id, username: admin.username, role: Role.ADMIN });
    const userCtx = ctxFor({ id: comum.id, username: comum.username, role: Role.USER });

    await expect(service.updateUser('nao-existe', { name: 'X' }, adminCtx)).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.updateUser('nao-existe', { name: 'X' }, userCtx)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('o CLI grantPlatformAdmin continua concedendo o papel (não passa pelo serviço)', async () => {
    const comum = await seedUser({ username: 'comum', email: 'comum@test.co', role: Role.USER });
    const code = await grantPlatformAdmin(['--email', 'comum@test.co']);
    expect(code).toBe(0);
    expect(await roleInDb(comum.id)).toBe('PLATFORM_ADMIN');
  });
});
