/**
 * USUARIOS-DO-TENANT UT-1.2c (itens 5, 6 e 7; I3, I4, I5) — pilha real: usuário e vínculo no SQLite de teste, JWT
 * assinado, `authMiddleware` + `tenantMemberGate` de verdade e o app completo. Run via `npm run test:integration`.
 */
import express from 'express';
import request from 'supertest';
import prisma from '@/lib/prisma';
import { authMiddleware } from '@/middleware/auth';
import { tenantMemberGate, MEMBER_GATE_TABLE } from '@/middleware/tenantMemberGate';
import { getUserContextFromRequest } from '@/lib/authUtils';
import { pushTestSchema, resetDb, disconnectDb, seedUser, authHeader, makeApp } from '@test/helpers';

// App de sonda: só a cadeia de auth + gate, com rotas que devolvem o que o servidor decidiu.
const probe = express();
probe.use(authMiddleware);
probe.use(tenantMemberGate);
const ctx = (req: express.Request, res: express.Response) => {
  const c = getUserContextFromRequest(req);
  res.json({
    userId: c?.userId,
    tenantUserId: c?.tenantUserId,
    actorKind: c?.actorKind,
    hasAccess: c?.access != null,
  });
};
probe.get('/api/auth/me', ctx);
probe.get('/api/tenant/me', ctx);
probe.get('/api/dynamic-tables', ctx);

const app = makeApp();

beforeAll(() => pushTestSchema(), 120000);
afterEach(async () => {
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

async function seedMember(status: 'ACTIVE' | 'REVOKED' = 'ACTIVE', withRole = true) {
  const dono = await seedUser({ username: 'dono' });
  const ana = await seedUser({ username: 'ana' });
  const role = await prisma.tenantRole.create({
    data: { tenantUserId: dono.id, key: 'caixa', label: 'Caixa', capabilities: ['accounting.read', 'accounting.post', 'sales.operate'], tableGrants: [] },
  });
  await prisma.tenantMembership.create({
    data: {
      tenantUserId: dono.id,
      memberUserId: ana.id,
      status,
      invitedById: dono.id,
      ...(withRole ? { roles: { create: [{ roleId: role.id, assignedById: dono.id }] } } : {}),
    },
  });
  return { dono, ana };
}

describe('dono (I3): nada muda', () => {
  it('tenantUserId igual ao userId, sem acesso de funcionário, e passa pelo gate em rota de dono', async () => {
    const dono = await seedUser({ username: 'solo' });
    const res = await request(probe).get('/api/dynamic-tables').set(authHeader({ id: dono.id, username: dono.username }));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ userId: dono.id, tenantUserId: dono.id, actorKind: 'OWNER', hasAccess: false });
  });

  it('as famílias "só dono" não respondem MEMBER_ROUTE_NOT_ENABLED ao dono (app completo)', async () => {
    const dono = await seedUser({ username: 'solo' });
    for (const entry of MEMBER_GATE_TABLE.filter((e) => e.kind === 'só dono')) {
      const res = await request(app).get(`/api/${entry.family}`).set(authHeader({ id: dono.id, username: dono.username }));
      expect(res.body?.code).not.toBe('MEMBER_ROUTE_NOT_ENABLED');
      expect(res.status).not.toBe(401);
    }
  });
});

describe('app completo: o gate e o auth.ts não podem sumir sem este teste cair', () => {
  // Mata a mutação "tirar `app.use(tenantMemberGate)` do app.ts": funcionário COM papel e capacidade ainda fica de fora.
  it('funcionário com papel e capacidade de contabilidade: 403 em famílias de dono, sem o gate não há 403', async () => {
    const { ana } = await seedMember();
    for (const [method, path] of [
      ['get', '/api/dynamic-tables'],
      ['get', '/api/accounting/entries'],
      ['post', '/api/accounting/tax-assessments'],
      ['get', '/api/teammates'],
    ] as const) {
      const res = await request(app)[method](path).set(authHeader({ id: ana.id, username: ana.username }));
      expect([method, path, res.status, res.body.code]).toEqual([method, path, 403, 'MEMBER_ROUTE_NOT_ENABLED']);
    }
  });

  it('funcionário em rota aberta do app real não leva 403 do gate (GET /api/auth/me)', async () => {
    const { ana } = await seedMember();
    const res = await request(app).get('/api/auth/me').set(authHeader({ id: ana.id, username: ana.username }));
    expect(res.status).toBe(200);
  });

  // `GET`/`PUT /api/users/me` ainda caem em `/:id` (id "me" não é cuid). Passam pelo gate e param no 400 do DTO: o teste
  // fixa o que a rota REAL faz hoje. A rota nova `PUT /api/users/me` (só para si; decisão do dono, 18/12/2026) é da
  // UT-2.1 e troca este 400 pelo perfil; o teste muda junto com ela.
  it('GET/PUT /api/users/me do funcionário: passam pelo gate, mas não são rota de perfil (caem em /:id)', async () => {
    const { ana } = await seedMember();
    const put = await request(app).put('/api/users/me').set(authHeader({ id: ana.id, username: ana.username })).send({});
    expect(put.status).toBe(400);
    expect(put.body.code).not.toBe('MEMBER_ROUTE_NOT_ENABLED');
    // `PUT /api/users/<o próprio id>` o `auth.ts` libera (é o dono do id), mas o gate a fecha ao funcionário: decisão do
    // dono (18/12/2026) é a rota `/me` nova, não uma exceção de id no gate.
    const proprio = await request(app).put(`/api/users/${ana.id}`).set(authHeader({ id: ana.id, username: ana.username })).send({});
    expect(proprio.status).toBe(403);
    expect(proprio.body.code).toBe('MEMBER_ROUTE_NOT_ENABLED');
    const outro = await request(app).put('/api/users/qualquer-id').set(authHeader({ id: ana.id, username: ana.username })).send({});
    expect(outro.status).toBe(403);
    expect(outro.body.code).toBe('FORBIDDEN'); // do `auth.ts` (só edita o próprio cadastro)
    const prefs = await request(app).patch('/api/users/me/preferences').set(authHeader({ id: ana.id, username: ana.username })).send({});
    expect(prefs.body.code).not.toBe('MEMBER_ROUTE_NOT_ENABLED');
  });

  // Mata a mutação "tirar `delete req.tenantAccess` do auth.ts": acesso que já vinha na requisição (outro middleware,
  // bug futuro) não pode sobreviver em rota pública, onde o auth.ts não chega a calcular nada.
  it('req.tenantAccess que já vinha na requisição é apagado pelo authMiddleware', async () => {
    const stale = express();
    stale.use((req, _res, next) => {
      req.tenantAccess = { membershipId: 'x', roleKeys: [], capabilities: new Set(), tableGrants: new Map(), unitIds: null };
      next();
    });
    stale.use(authMiddleware);
    stale.use(tenantMemberGate);
    stale.post('/api/auth/login', (_req, res) => res.json({ reached: true })); // pública no auth.ts, fechada ao funcionário
    const res = await request(stale).post('/api/auth/login').send({});
    expect(res.status).toBe(200);
  });
});

describe('funcionário ativo (I4, I5)', () => {
  it('contexto: tenantUserId do dono, userId da pessoa, acesso presente', async () => {
    const { dono, ana } = await seedMember();
    const res = await request(probe).get('/api/auth/me').set(authHeader({ id: ana.id, username: ana.username }));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ userId: ana.id, tenantUserId: dono.id, actorKind: 'MEMBER', hasAccess: true });
  });

  it('rota aberta responde 200 (auth/me e tenant/me; a rota /api/tenant/me nasce na UT-2.2, aqui é sonda)', async () => {
    const { ana } = await seedMember();
    expect((await request(probe).get('/api/auth/me').set(authHeader({ id: ana.id, username: ana.username }))).status).toBe(200);
    expect((await request(probe).get('/api/tenant/me').set(authHeader({ id: ana.id, username: ana.username }))).status).toBe(200);
  });

  it('sem papel ainda assim fica fora das famílias de dono: 403 MEMBER_ROUTE_NOT_ENABLED', async () => {
    const { ana } = await seedMember('ACTIVE', false);
    for (const path of ['/api/dynamic-tables', '/api/accounting']) {
      const res = await request(app).get(path).set(authHeader({ id: ana.id, username: ana.username }));
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MEMBER_ROUTE_NOT_ENABLED');
    }
  });

  it('x-tenant-user-id forjado pelo cliente é ignorado (vale o do servidor)', async () => {
    const { dono, ana } = await seedMember();
    const res = await request(probe).get('/api/auth/me').set(authHeader({ id: ana.id, username: ana.username })).set('x-tenant-user-id', 'outro-tenant');
    expect(res.body.tenantUserId).toBe(dono.id);
  });
});

describe('vínculo desligado', () => {
  it('REVOKED responde 401 com o mesmo corpo do token inválido', async () => {
    const { ana } = await seedMember('REVOKED');
    const revoked = await request(probe).get('/api/auth/me').set(authHeader({ id: ana.id, username: ana.username }));
    const invalid = await request(probe).get('/api/auth/me').set('Authorization', 'Bearer lixo');
    expect(revoked.status).toBe(401);
    expect(revoked.body).toEqual(invalid.body);
  });

  it('desligar vale na requisição seguinte (sem cache)', async () => {
    const { ana } = await seedMember();
    expect((await request(probe).get('/api/auth/me').set(authHeader({ id: ana.id, username: ana.username }))).status).toBe(200);
    await prisma.tenantMembership.updateMany({ where: { memberUserId: ana.id }, data: { status: 'REVOKED' } });
    expect((await request(probe).get('/api/auth/me').set(authHeader({ id: ana.id, username: ana.username }))).status).toBe(401);
  });
});
