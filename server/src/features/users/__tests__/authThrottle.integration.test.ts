/**
 * BE-INCR-RECUPERAR-SENHA item 18: contador de tentativas por janela de hora cheia. SQLite real.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb } from '@test/helpers';
import { purgeOldDeletedRecords } from '@/jobs/PurgeDeletedRecords';
import { AuthThrottleRepository } from '../repositories/AuthThrottleRepository';
import { AuthThrottleService } from '../services/AuthThrottleService';

const KEY = 'pwd:id:abc';
const NOW = new Date('2026-12-23T10:30:00.000Z');
const service = () => new AuthThrottleService(new AuthThrottleRepository());

beforeAll(() => pushTestSchema());
beforeEach(() => resetDb());
afterAll(() => disconnectDb());

describe('AuthThrottleService.hit', () => {
  it('20 chamadas em paralelo com limite 3 deixam passar exatamente 3, e as 20 ficam contadas', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => service().hit(KEY, 3, NOW)));

    expect(results.filter(Boolean)).toHaveLength(3);
    const rows = await prisma.authThrottle.findMany();
    expect(rows).toEqual([{ key: KEY, windowStart: new Date('2026-12-23T10:00:00.000Z'), count: 20 }]);
  });

  it('a janela é a hora cheia em UTC: o fim da hora ainda conta, a hora seguinte recomeça', async () => {
    await expect(service().hit(KEY, 1, NOW)).resolves.toBe(true);
    await expect(service().hit(KEY, 1, new Date('2026-12-23T10:59:59.999Z'))).resolves.toBe(false);
    await expect(service().hit(KEY, 1, new Date('2026-12-23T11:00:00.000Z'))).resolves.toBe(true);
  });

  it('cada chave conta sozinha', async () => {
    await expect(service().hit(KEY, 1, NOW)).resolves.toBe(true);
    await expect(service().hit('pwd:ip:abc', 1, NOW)).resolves.toBe(true);
  });
});

describe('purga diária das janelas', () => {
  it('apaga a janela começada há mais de 24 h e deixa a mais nova', async () => {
    const hours = (n: number) => new Date(Date.now() - n * 3_600_000);
    await service().hit('velha', 3, hours(26));
    await service().hit('nova', 3, hours(22));

    await purgeOldDeletedRecords({ alert: () => {} });

    expect((await prisma.authThrottle.findMany()).map((r) => r.key)).toEqual(['nova']);
  });
});

describe('resetDb', () => {
  it('limpa o contador e o registro de e-mail, que não têm FK para a conta', async () => {
    await service().hit(KEY, 3, NOW);
    await prisma.emailMessage.create({
      data: {
        userId: 'owner-1', sender: 'PLATFORM', purpose: 'PASSWORD_RESET', idempotencyKey: 'pwd:1',
        recipients: '[]', templateKey: 'password-reset', locale: 'pt', status: 'QUEUED',
      },
    });

    await resetDb();

    await expect(prisma.authThrottle.count()).resolves.toBe(0);
    await expect(prisma.emailMessage.count()).resolves.toBe(0);
  });
});
