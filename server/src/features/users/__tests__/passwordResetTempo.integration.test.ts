/**
 * BE-INCR-RECUPERAR-SENHA, critério 6 e requisito não funcional do pedido: a resposta não espera a leitura da conta nem
 * o envio. App real, relógio de parede, repositório e transporte atrasados.
 */
import request from 'supertest';
import { getFactory } from '@/lib/factory';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';
import { NullMailTransport } from '@/features/email/services/MailTransport';
import { UserRepository } from '../repositories/UserRepository';

const app = makeApp();
let pending: Promise<void>[] = [];
let ips = 0;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

beforeAll(() => pushTestSchema());
beforeEach(async () => {
  await resetDb();
  pending = [];
  const service = getFactory().getPasswordResetService();
  const original = service.request.bind(service);
  jest.spyOn(service, 'request').mockImplementation(async (loginId, ip) => {
    const result = await original(loginId, ip);
    pending.push(result.done);
    return result;
  });
});
afterEach(async () => {
  await Promise.all(pending);
  jest.restoreAllMocks();
});
afterAll(() => disconnectDb());

/** Milissegundos até a resposta. */
async function ask(loginId: string): Promise<number> {
  const start = performance.now();
  await request(app).post('/api/auth/password-reset/request').set('X-Forwarded-For', `10.2.0.${ips++}`).send({ loginId }).expect(200);
  return performance.now() - start;
}

it('6: com a leitura da conta atrasada em 300 ms, conta que existe e que não existe respondem em menos de 100 ms', async () => {
  await seedUser({ username: 'ana' });
  await ask('aquecimento');
  const byUsername = UserRepository.prototype.getUserByUsername;
  const read = jest.spyOn(UserRepository.prototype, 'getUserByUsername').mockImplementation(async function (this: UserRepository, name) {
    await sleep(300);
    return byUsername.call(this, name);
  });

  const existe = await ask('ana');
  const naoExiste = await ask('ninguem');
  await Promise.all(pending);

  expect(existe).toBeLessThan(100);
  expect(naoExiste).toBeLessThan(100);
  expect(read).toHaveBeenCalledTimes(2);
});

it('p95 da resposta em 20 chamadas com o envio atrasado em 5 s: até 500 ms', async () => {
  const send = jest.spyOn(NullMailTransport.prototype, 'send').mockImplementation(async () => {
    await sleep(5_000);
    return { ok: true, providerMessageId: 'p' } as never;
  });
  for (let i = 0; i < 20; i++) await seedUser({ username: `conta${i}` });

  const times: number[] = [];
  for (let i = 0; i < 20; i++) times.push(await ask(`conta${i}`));
  await Promise.all(pending);

  expect(times.sort((a, b) => a - b)[18]).toBeLessThanOrEqual(500);
  expect(send).toHaveBeenCalledTimes(20);
}, 30_000);
