/**
 * BE-INCR-RECUPERAR-SENHA, itens 19 e 20 (critérios 11 e 18 e "cair entre os passos"): o que dois pedidos ao mesmo tempo
 * e uma queda no meio deixam para trás. SQLite real, transporte falso. A ordem da corrida é forçada, não sorteada.
 */
import bcrypt from 'bcryptjs';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { accountMark } from '@/lib/authDigest';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import { EmailMessageRepository } from '@/features/email/repositories/EmailMessageRepository';
import { EmailDeliveryService } from '@/features/email/services/EmailDeliveryService';
import { renderEmail } from '@/features/email/domain/templates';
import { UserRepository } from '../repositories/UserRepository';
import { PasswordResetTokenRepository } from '../repositories/PasswordResetTokenRepository';
import { AuthThrottleRepository } from '../repositories/AuthThrottleRepository';
import { AuthThrottleService } from '../services/AuthThrottleService';
import { PasswordResetService, type PasswordResetDeps } from '../services/PasswordResetService';

// Poucas conexões: o SQLite tem um escritor, e o pool padrão com dezenas de escritas simultâneas estoura em `database is
// locked` em vez de enfileirar. Três bastam para o segundo `confirm` entrar enquanto o primeiro está na transação.
jest.mock('@/lib/prisma', () => {
  const { PrismaClient } = jest.requireActual('generated/prisma');
  const client = new PrismaClient({ datasources: { db: { url: 'file:./test-integration.db?connection_limit=3&socket_timeout=60' } } });
  globalThis.prisma = client;
  return { __esModule: true, default: client };
});

const OLD = 'SenhaAntiga1';
const transport = { send: jest.fn(async (_message: { to: string[]; text: string }) => ({ ok: true as const, providerMessageId: 'p' })) };
const deps = (over: Partial<PasswordResetDeps> = {}): PasswordResetDeps => ({
  users: new UserRepository(),
  tokens: new PasswordResetTokenRepository(),
  throttle: new AuthThrottleService(new AuthThrottleRepository()),
  mail: new EmailDeliveryService(new EmailMessageRepository(), transport),
  audit: getFactory().getAuditService(),
  releases: getFactory().getPasswordReleaseService(),
  renderEmail,
  ...over,
});
const service = (over: Partial<PasswordResetDeps> = {}) => new PasswordResetService(deps(over));

const account = async (username: string, extra: { email?: string } = {}) =>
  seedUser({ username, password: await bcrypt.hash(OLD, 4), ...extra });

/** Pede o link e devolve o segredo que saiu no e-mail. */
async function linkFor(username: string): Promise<string> {
  const { done } = await service().request(username, '10.0.0.1');
  await done;
  const [message] = transport.send.mock.calls.at(-1)!;
  return /#t=([\w-]{43})/.exec(message.text)![1];
}
const passwordIs = async (id: string, password: string) =>
  bcrypt.compare(password, (await prisma.user.findUniqueOrThrow({ where: { id } })).password);
const notices = () => prisma.emailMessage.count({ where: { purpose: 'PASSWORD_CHANGED_NOTICE' } });
const INVALID = { statusCode: 400, errorCode: 'password_reset_invalid' };

beforeAll(() => pushTestSchema());
beforeEach(async () => {
  await resetDb();
  transport.send.mockClear();
});
afterAll(() => disconnectDb());

it('18: 20 pedidos paralelos da mesma conta, por usuário e por e-mail: 3 mensagens', async () => {
  const ana = await account('ana');
  const pedidos = await Promise.all(
    Array.from({ length: 20 }, (_, i) => service().request(i % 2 ? 'ana' : 'ana@test.co', `10.0.1.${i}`)),
  );
  await Promise.all(pedidos.map((p) => p.done));

  expect(await prisma.emailMessage.count({ where: { userId: ana.id } })).toBe(3);
  expect(transport.send).toHaveBeenCalledTimes(3);
});

it('11: dois confirm com o mesmo link e senhas diferentes: um vence e a senha gravada é a dele', async () => {
  const ana = await account('ana');
  const token = await linkFor('ana');
  // Ordem forçada: o primeiro fica parado dentro da transação, já com o link gasto, enquanto o segundo entra.
  let release!: () => void;
  let inside!: () => void;
  const reached = new Promise<void>((resolve) => (inside = resolve));
  const gate = new Promise<void>((resolve) => (release = resolve));
  const users = new UserRepository();
  const read = users.findAccountSecurity.bind(users);
  users.findAccountSecurity = async (id, tx) => {
    const found = await read(id, tx);
    inside();
    await gate;
    return found;
  };

  const first = service({ users }).confirm(token, 'Primeira1');
  await reached;
  const second = service().confirm(token, 'Segunda1');
  const secondOutcome = expect(second).rejects.toMatchObject(INVALID);
  await new Promise((resolve) => setTimeout(resolve, 300));
  release();

  await expect(first).resolves.toBeUndefined();
  await secondOutcome;
  expect(await passwordIs(ana.id, 'Primeira1')).toBe(true);
  expect(await notices()).toBe(1);
});

it('a senha mudou entre a leitura e a escrita: nada é gravado, nem o uso do link', async () => {
  const ana = await account('ana');
  const token = await linkFor('ana');
  const users = new UserRepository();
  const read = users.findAccountSecurity.bind(users);
  users.findAccountSecurity = async (id, tx) => {
    const found = await read(id, tx);
    await tx!.user.update({ where: { id }, data: { password: 'trocada-no-meio' } });
    return found;
  };

  await expect(service({ users }).confirm(token, 'SenhaNova1')).rejects.toMatchObject(INVALID);

  // O `update` de cima roda na transação do confirm: desfeito junto.
  expect(await passwordIs(ana.id, OLD)).toBe(true);
  expect((await prisma.passwordResetToken.findFirstOrThrow()).usedAt).toBeNull();
});

it.each([
  ['o aviso', { mail: { enqueue: async () => Promise.reject(new Error('caiu')) } as never }],
  ['a trilha', { audit: { append: async () => Promise.reject(new Error('caiu')) } }],
])('falha em %s desfaz a troca inteira, e o mesmo link ainda serve', async (_onde, quebrado) => {
  const ana = await account('ana');
  const token = await linkFor('ana');

  await expect(service(quebrado).confirm(token, 'SenhaNova1')).rejects.toThrow('caiu');

  expect(await passwordIs(ana.id, OLD)).toBe(true);
  expect((await prisma.user.findUniqueOrThrow({ where: { id: ana.id } })).tokenVersion).toBe(0);
  expect((await prisma.passwordResetToken.findFirstOrThrow()).usedAt).toBeNull();
  expect(await notices()).toBe(0);
  await service().confirm(token, 'SenhaNova1');
  expect(await passwordIs(ana.id, 'SenhaNova1')).toBe(true);
});

it('o aviso de senha trocada fica na fila, na mesma transação, e a trilha guarda só ids', async () => {
  const ana = await account('ana');
  const token = await linkFor('ana');

  await service().confirm(token, 'SenhaNova1');

  const aviso = await prisma.emailMessage.findFirstOrThrow({ where: { purpose: 'PASSWORD_CHANGED_NOTICE' } });
  const link = await prisma.passwordResetToken.findFirstOrThrow();
  expect(aviso).toMatchObject({ status: 'QUEUED', transient: false, idempotencyKey: `pwd-changed:${link.id}`, userId: ana.id });
  const trilha = await prisma.auditEvent.findMany({ where: { unitId: 'conta-seguranca' }, orderBy: { seq: 'asc' } });
  expect(trilha.map((e) => e.eventType)).toEqual(['password.reset_requested', 'password.reset_completed']);
  expect(JSON.parse(trilha[1].payload)).toEqual({ userId: ana.id, origin: 'EMAIL' });
  // O segredo não está em tabela nenhuma.
  const tudo = JSON.stringify([trilha.map((e) => [e.payload]), await prisma.emailMessage.findMany(), link]);
  expect(tudo).not.toContain(token);
});

it('link da equipe para conta sem e-mail válido troca a senha, sem aviso', async () => {
  const ana = await account('ana', { email: 'sem-arroba' });
  const user = await prisma.user.findUniqueOrThrow({ where: { id: ana.id } });
  await new PasswordResetTokenRepository().create({
    userId: ana.id,
    secret: 'segredo-da-equipe',
    origin: 'TEAM',
    accountMark: accountMark(user.password, user.email),
    expiresAt: new Date(Date.now() + 60_000),
  });

  await service().confirm('segredo-da-equipe', 'SenhaNova1');

  expect(await passwordIs(ana.id, 'SenhaNova1')).toBe(true);
  expect(await notices()).toBe(0);
});
