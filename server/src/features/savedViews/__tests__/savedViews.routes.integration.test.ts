/**
 * Visões salvas pelo app Express real (auth → DTO → controller → serviço → repositório → SQLite): cada conta só lê,
 * muda e apaga as próprias, e a exclusão é lógica.
 *
 * Run: npx jest src/features/savedViews/__tests__/savedViews.routes.integration.test.ts --selectProjects integration --runInBand
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, resetDb, disconnectDb, authHeader } from '@test/helpers';
import { SavedTableViewRepository } from '../repositories/SavedTableViewRepository';

const app = makeApp();
const repo = new SavedTableViewRepository();
const a = { id: 'ownerA', username: 'ownerA' };
const b = { id: 'ownerB', username: 'ownerB' };

beforeAll(() => {
  pushTestSchema();
}, 120000);
afterEach(async () => {
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

async function seed() {
  for (const u of [a, b]) await prisma.user.create({ data: { ...u, email: `${u.id}@t.co`, password: 'x' } });
  // Mesmo tableId nas duas contas: o que separa é só o dono.
  const view = (userId: string, name: string) => repo.create({ userId, tableId: 't1', name, config: { query: name } });
  return { deA: await view(a.id, 'de A'), deB: await view(b.id, 'de B') };
}
const list = async (who: typeof a) => {
  const r = await request(app).get('/api/saved-views').query({ tableId: 't1' }).set(authHeader(who));
  expect(r.status).toBe(200);
  return (r.body.data as Array<{ name: string }>).map((v) => v.name);
};

it('cada conta lista só as próprias visões', async () => {
  await seed();
  expect(await list(a)).toEqual(['de A']);
  expect(await list(b)).toEqual(['de B']);
});

it('uma conta não muda nem apaga a visão de outra: 404 e a visão continua igual', async () => {
  const { deA } = await seed();
  expect((await request(app).patch(`/api/saved-views/${deA.id}`).set(authHeader(b)).send({ name: 'tomada' })).status).toBe(404);
  expect((await request(app).delete(`/api/saved-views/${deA.id}`).set(authHeader(b))).status).toBe(404);
  expect(await list(a)).toEqual(['de A']);
});

it('apagar a própria some da lista e não volta por id; a linha fica marcada, não removida', async () => {
  const { deA } = await seed();
  expect((await request(app).delete(`/api/saved-views/${deA.id}`).set(authHeader(a))).status).toBe(200);
  expect(await list(a)).toEqual([]);
  expect(await repo.findById(deA.id)).toBeNull();
  expect((await prisma.savedTableView.findUniqueOrThrow({ where: { id: deA.id } })).deletedAt).not.toBeNull();
});
