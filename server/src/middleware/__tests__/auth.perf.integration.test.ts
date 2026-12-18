/**
 * USUARIOS-DO-TENANT UT-1.2c (aceite não funcional da UT-1) — custo do `authMiddleware` com funcionário: 1 consulta
 * ao Prisma por requisição (contada de verdade, por `$extends`, em QUALQUER modelo) e p95 do overhead de auth ≤ 5 ms com 5 papéis, 200 grants e 500 requisições (SQLite real).
 */
import express from 'express';
import request from 'supertest';
import prisma from '@/lib/prisma';
import { authMiddleware } from '@/middleware/auth';
import { pushTestSchema, resetDb, disconnectDb, seedUser, authHeader } from '@test/helpers';

// Cliente de teste que conta toda operação do Prisma (qualquer modelo, inclusive raw). `prisma.user.findUnique` espionado
// deixaria passar uma segunda consulta por `prisma.tenantMembership`.
const mockOps: string[] = [];
jest.mock('@/lib/prisma', () => {
  const { PrismaClient } = jest.requireActual('../../../generated/prisma');
  const client = new PrismaClient().$extends({
    query: {
      async $allOperations({ model, operation, args, query }: any) {
        mockOps.push(`${model ?? 'raw'}.${operation}`);
        return query(args);
      },
    },
  });
  return { __esModule: true, default: client };
});

const app = express();
app.use(authMiddleware);
app.get('/api/__ping', (_req, res) => res.json({ ok: true }));

beforeAll(() => pushTestSchema(), 120000);
afterEach(async () => {
  jest.restoreAllMocks();
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

async function seedHeavyMember() {
  const dono = await seedUser({ username: 'dono' });
  const ana = await seedUser({ username: 'ana' });
  const membership = await prisma.tenantMembership.create({
    data: { tenantUserId: dono.id, memberUserId: ana.id, status: 'ACTIVE', invitedById: dono.id },
  });
  for (let r = 0; r < 5; r++) {
    const role = await prisma.tenantRole.create({
      data: {
        tenantUserId: dono.id,
        key: `papel-${r}`,
        label: `Papel ${r}`,
        capabilities: ['accounting.read', 'accounting.post'],
        tableGrants: Array.from({ length: 40 }, (_, i) => ({ tableId: `t${r}-${i}`, access: 'WRITE', origin: 'OWNER' })),
      },
    });
    await prisma.tenantMemberRole.create({
      data: { membershipId: membership.id, roleId: role.id, assignedById: dono.id },
    });
  }
  return ana;
}

describe('auth com funcionário: custo', () => {
  it('1 chamada ao Prisma por requisição', async () => {
    const ana = await seedHeavyMember();
    mockOps.length = 0;
    const res = await request(app).get('/api/__ping').set(authHeader({ id: ana.id, username: ana.username }));
    expect(res.status).toBe(200);
    expect(mockOps).toEqual(['User.findUnique']);
  });

  it('p95 do overhead de auth ≤ 5 ms (500 requisições, 5 papéis, 200 grants)', async () => {
    const ana = await seedHeavyMember();
    const headers = authHeader({ id: ana.id, username: ana.username });
    // O custo que a UT-1.2 acrescenta é o do funcionário sobre o do dono (mesma leitura de `getAuthState`, JWT e
    // supertest iguais nos dois). Os dois lados são medidos em pares, intercalados, para a carga da máquina valer igual.
    const solo = await seedUser({ username: 'solo' });
    const ownerHeaders = authHeader({ id: solo.id, username: solo.username });
    const owner: number[] = [];
    const member: number[] = [];
    for (let i = 0; i < 50; i++) {
      await request(app).get('/api/__ping').set(headers); // aquecimento
      await request(app).get('/api/__ping').set(ownerHeaders);
    }
    for (let i = 0; i < 500; i++) {
      let t = process.hrtime.bigint();
      await request(app).get('/api/__ping').set(ownerHeaders);
      owner.push(Number(process.hrtime.bigint() - t) / 1e6);
      t = process.hrtime.bigint();
      await request(app).get('/api/__ping').set(headers);
      member.push(Number(process.hrtime.bigint() - t) / 1e6);
    }
    const p95 = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.95)];
    expect(p95(member) - p95(owner)).toBeLessThanOrEqual(5);
  }, 120000);
});
