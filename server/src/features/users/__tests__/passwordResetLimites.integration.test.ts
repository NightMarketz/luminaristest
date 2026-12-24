/**
 * BE-INCR-RECUPERAR-SENHA, item 19 (critérios 16 e 17): os contadores do pedido de link. SQLite real, relógio injetado,
 * transporte falso. No serviço, e não por HTTP, para o limite de rota em memória não entrar na conta.
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { digest } from '@/lib/authDigest';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import { EmailMessageRepository } from '@/features/email/repositories/EmailMessageRepository';
import { EmailDeliveryService } from '@/features/email/services/EmailDeliveryService';
import { renderEmail } from '@/features/email/domain/templates';
import { UserRepository } from '../repositories/UserRepository';
import { PasswordResetTokenRepository } from '../repositories/PasswordResetTokenRepository';
import { AuthThrottleRepository } from '../repositories/AuthThrottleRepository';
import { AuthThrottleService } from '../services/AuthThrottleService';
import { PasswordResetService } from '../services/PasswordResetService';

const START = Date.parse('2026-12-23T00:10:00.000Z');
const HOUR = 3_600_000;
let clock = START;
const at = (hour: number) => (clock = START + hour * HOUR);

const service = () => {
  const now = () => new Date(clock);
  const transport = { send: jest.fn(async () => ({ ok: true as const, providerMessageId: 'p' })) };
  return new PasswordResetService({
    users: new UserRepository(),
    tokens: new PasswordResetTokenRepository(),
    throttle: new AuthThrottleService(new AuthThrottleRepository()),
    mail: new EmailDeliveryService(new EmailMessageRepository(), transport, { now }),
    audit: getFactory().getAuditService(),
    releases: getFactory().getPasswordReleaseService(),
    renderEmail,
    now,
  });
};

async function ask(loginId: string, ip = '10.0.0.1'): Promise<void> {
  const { done } = await service().request(loginId, ip);
  await done;
}
const sentTo = (userId: string) => prisma.emailMessage.count({ where: { userId } });
const counted = async (key: string) => (await prisma.authThrottle.findMany({ where: { key } })).map((r) => r.count);
const account = (username: string) => seedUser({ username });

beforeAll(() => pushTestSchema());
beforeEach(async () => {
  await resetDb();
  at(0);
});
afterAll(() => disconnectDb());

it('16: o 4º pedido da conta na hora não envia, por usuário ou por e-mail; na hora seguinte volta', async () => {
  const ana = await account('ana');
  for (let i = 0; i < 3; i++) await ask('ana');
  await ask('ana@test.co');
  expect(await sentTo(ana.id)).toBe(3);
  expect(await counted(`pwd:user:${ana.id}`)).toEqual([4]);

  at(1);
  await ask('ana');
  expect(await sentTo(ana.id)).toBe(4);
});

it('o 4º pedido com o mesmo texto para antes da resposta: a conta nem é contada', async () => {
  const ana = await account('ana');
  for (let i = 0; i < 4; i++) await ask('ana');

  expect(await counted(`pwd:id:${digest('throttle-id', 'ana')}`)).toEqual([4]);
  expect(await counted(`pwd:user:${ana.id}`)).toEqual([3]);
});

it('17: o 11º pedido do mesmo endereço de rede na hora não envia, e o texto é contado assim mesmo', async () => {
  const contas = [];
  for (let i = 0; i < 11; i++) contas.push(await account(`conta${i}`));
  for (let i = 0; i < 11; i++) await ask(`conta${i}`);

  expect(await prisma.emailMessage.count()).toBe(10);
  expect(await sentTo(contas[10].id)).toBe(0);
  expect(await counted(`pwd:id:${digest('throttle-id', 'conta10')}`)).toEqual([1]);

  await ask('conta10', '10.0.0.2');
  expect(await sentTo(contas[10].id)).toBe(1);
});

it('16: 10 envios da conta em 24 janelas, o 11º não; outra conta recebe; a janela mais velha sai da soma', async () => {
  const ana = await account('ana');
  const bia = await account('bia');
  for (const [hour, vezes] of [[0, 3], [1, 3], [2, 3], [3, 1]]) {
    at(hour);
    for (let i = 0; i < vezes; i++) await ask('ana');
  }
  expect(await sentTo(ana.id)).toBe(10);

  at(23);
  await ask('ana');
  expect(await sentTo(ana.id)).toBe(10);
  await ask('bia');
  expect(await sentTo(bia.id)).toBe(1);

  // 24 h depois: a janela da hora 0 saiu (soma 7 + 1 recusado + este = 9).
  at(24);
  await ask('ana');
  expect(await sentTo(ana.id)).toBe(11);
});

it('quem chama recebe o controle antes de qualquer leitura de conta', async () => {
  await account('ana');
  const read = jest.spyOn(UserRepository.prototype, 'getUserByUsername');

  const { done } = await service().request('ana', '10.0.0.1');
  // O que o controller faz aqui (responder) roda antes de `done` começar.
  await Promise.resolve();
  expect(read).not.toHaveBeenCalled();

  await done;
  expect(read).toHaveBeenCalledTimes(1);
  read.mockRestore();
});
