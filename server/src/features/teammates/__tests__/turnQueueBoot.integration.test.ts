/**
 * BE-INCR-TEAMMATES PR-4, item 22 — sem Redis (`REDIS_URL` ausente ou conexão recusada) a aplicação sobe: teammates
 * responde 503 `TEAMMATES_FILA_INDISPONIVEL` e o resto funciona. A conexão recusada é real (porta 1, sem serviço).
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, resetDb } from '@test/helpers';
import { teammateTurnWorker } from '@/jobs/TeammateTurnWorker';
import { getTurnQueue, setTurnQueue } from '../adapters/turnQueueRegistry';

const app = makeApp();

describe('boot sem Redis (item 22)', () => {
  let dono: { id: string; username: string };
  const antes = process.env.REDIS_URL;

  beforeAll(async () => {
    pushTestSchema();
    await resetDb();
    dono = await prisma.user.create({ data: { name: 'fila', username: 'fila', email: 'fila@test.local', password: 'x', role: 'USER' } });
  }, 120000);

  afterEach(async () => {
    await teammateTurnWorker.stop();
    await getTurnQueue().close();
    setTurnQueue(null);
    if (antes === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = antes;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it.each([
    ['ausente', undefined],
    ['conexão recusada', 'redis://127.0.0.1:1'],
  ])('REDIS_URL %s', async (_caso, url) => {
    if (url) process.env.REDIS_URL = url;
    else delete process.env.REDIS_URL;
    teammateTurnWorker.start();
    await new Promise((resolve) => setTimeout(resolve, 300));

    for (const rota of ['/api/teammates', '/api/teammates/credentials']) {
      const res = await request(app).get(rota).set(authHeader(dono));
      expect(res.status).toBe(503);
      expect(JSON.stringify(res.body)).toContain('TEAMMATES_FILA_INDISPONIVEL');
    }
    expect((await request(app).get('/api/teammates')).status).toBe(401);
    expect((await request(app).get('/api/proposals').set(authHeader(dono))).status).toBe(200);
    expect((await request(app).get('/health')).status).toBe(200);
  });
});
