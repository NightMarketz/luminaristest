/**
 * BE-INCR-SEGUNDO-FATOR-LOGIN PR-8 (itens 45 a 51) — critérios 18, 20 a 23, 25 e 27: o pedido de liberação com espera,
 * pelo comando (relógio injetado) e, nas rotas, pelo app real sobre o banco de teste.
 */
import bcrypt from 'bcryptjs';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import * as totp from '@/lib/totp';
import { resetSecondFactorCli } from '@/jobs/resetSecondFactorCli';
import type { UserContext } from '@/types/UserContext';
import { Role } from '@/features/users/models/User.model';

const PASSWORD = 'Passw0rd!';
const PHONE = '11988887777';
const PHONE_2 = '21977776666';
const HOUR = 3600 * 1000;
const service = () => getFactory().getSecondFactorService();

let out: string[] = [];
let seq = 0;
beforeAll(() => {
  pushTestSchema();
}, 120000);
beforeEach(() => {
  process.env.AUTH_TOTP_KEYS = `1:${Buffer.alloc(32, 7).toString('base64')}`;
  process.env.AUTH_TOTP_KEY_ACTIVE = '1';
  out = [];
  const keep = (...args: unknown[]) => void out.push(args.join(' '));
  jest.spyOn(console, 'log').mockImplementation(keep);
  jest.spyOn(console, 'error').mockImplementation(keep);
});
afterEach(async () => {
  jest.restoreAllMocks();
  await resetDb();
});
afterAll(async () => {
  delete process.env.AUTH_TOTP_KEYS;
  delete process.env.AUTH_TOTP_KEY_ACTIVE;
  await disconnectDb();
});

async function account(boss?: string): Promise<UserContext> {
  const user = await seedUser({ username: `pedido-${(seq += 1)}`, password: await bcrypt.hash(PASSWORD, 4) });
  if (boss) {
    await prisma.tenantMembership.create({
      data: { tenantUserId: boss, memberUserId: user.id, status: 'ACTIVE', invitedById: boss },
    });
  }
  return {
    userId: user.id,
    id: user.id,
    name: user.name ?? user.username,
    username: user.username,
    email: user.email,
    userEmail: user.email,
    role: Role.USER,
    userRole: Role.USER,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    tenantUserId: boss ?? user.id,
    actorKind: boss ? 'MEMBER' : 'OWNER',
    access: null,
  };
}

/** Liga o fator pelo serviço. */
async function protectedAccount() {
  const actor = await account();
  const setup = await service().start(actor, PASSWORD, PHONE);
  const words = setup.confirmPositions.map((position) => ({ position, word: setup.recoveryPhrase[position - 1] }));
  await service().confirm(actor, codeFor(setup.secret), words);
  await prisma.userSecondFactor.updateMany({ where: { userId: actor.userId }, data: { lastCounter: null } });
  return { actor };
}

const codeFor = (secret: string) => totp.totpCode(secret, Math.floor(Date.now() / 30000));

const CHECKS = [
  ...['--operador', 'Operadora Um', '--conferente', 'Conferente Dois', '--documento', 'CNH'],
  ...['--video', '--cnpj-confere', '--avisei-email', '--avisei-telefone'],
];
const run = resetSecondFactorCli;
const open = (email: string, extra: string[] = [], now?: Date) => run(['abrir', '--email', email, ...CHECKS, ...extra], now);
const requests = (userId: string) =>
  prisma.secondFactorResetRequest.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
const events = async (userId: string, prefix = 'second_factor.reset') =>
  (await prisma.auditEvent.findMany({ where: { targetId: userId }, orderBy: { seq: 'asc' } })).filter((e) =>
    e.eventType.startsWith(prefix),
  );
const enabled = (userId: string) => service().isEnabled(userId);
const version = async (userId: string) => (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).tokenVersion;

describe('abrir (item 46; critérios 18, 23 e 27)', () => {
  it('só com --email mostra e-mail e telefones, sai 0 e não escreve', async () => {
    const { actor } = await protectedAccount();
    await getFactory().getRecoveryContactService().change(actor.userId, PHONE_2);

    expect(await run(['abrir', '--email', actor.email])).toBe(0);
    const shown = out.join('\n');
    expect(shown).toContain(actor.email);
    expect(shown).toContain(PHONE_2);
    expect(shown).toContain(PHONE);
    expect(await requests(actor.userId)).toHaveLength(0);
    expect(await events(actor.userId)).toHaveLength(0);
  });

  it('grava PENDING a 86 400 s, com a trilha SYSTEM sem telefone nem e-mail, e o fator segue ligado', async () => {
    const { actor } = await protectedAccount();
    const now = new Date();

    expect(await open(actor.email, [], now)).toBe(0);

    const [row] = await requests(actor.userId);
    expect(row).toMatchObject({
      status: 'PENDING',
      slot: 'open',
      requestedBy: 'Operadora Um',
      verifiedBy: 'Conferente Dois',
      documentType: 'CNH',
      checks: 'video,documento_com_foto,cnpj_confere,aviso_email,aviso_telefone',
    });
    expect(row.availableAt.getTime() - now.getTime()).toBe(24 * HOUR);
    expect(row.expiresAt.getTime() - row.availableAt.getTime()).toBe(168 * HOUR);
    expect(await enabled(actor.userId)).toBe(true);
    const [event] = await events(actor.userId);
    expect(event).toMatchObject({ eventType: 'second_factor.reset_requested', actorType: 'SYSTEM', actorUserId: null, unitId: 'conta-seguranca' });
    expect(event.payload).toContain('Conferente Dois');
    const stored = JSON.stringify(row) + event.payload + out.join('\n');
    expect(stored).not.toContain(PHONE);
    expect(stored).not.toContain(actor.email);
  });

  it.each(['--video', '--cnpj-confere', '--avisei-email', '--avisei-telefone', '--operador', '--conferente', '--documento'])(
    'sem %s: sai 2 e nada é escrito',
    async (flag) => {
      const { actor } = await protectedAccount();
      const at = CHECKS.indexOf(flag);
      const takesValue = !CHECKS[at + 1]?.startsWith('--') && at + 1 < CHECKS.length;
      const argv = CHECKS.filter((_v, i) => i !== at && !(takesValue && i === at + 1));

      expect(await run(['abrir', '--email', actor.email, ...argv])).toBe(2);
      expect(await requests(actor.userId)).toHaveLength(0);
      expect(await events(actor.userId)).toHaveLength(0);
    },
  );

  it.each([
    ['flag desconhecida', ['--forcar']],
    ['tipo de documento fora da lista', ['--documento', 'CRACHA']],
    ['e-mail no nome do operador', ['--operador', 'fulano@exemplo.com']],
    ['número de documento no nome do conferente', ['--conferente', 'RG 12.345.678-9']],
  ])('%s: sai 2 e não grava', async (_n, extra) => {
    const { actor } = await protectedAccount();
    expect(await open(actor.email, extra)).toBe(2);
    expect(await requests(actor.userId)).toHaveLength(0);
  });

  it('conta inexistente sai 1; funcionário sai 5; sem fator sai 0; nada gravado', async () => {
    const boss = await account();
    const member = await account(boss.userId);
    expect(await open('ninguem@exemplo.com')).toBe(1);
    expect(await open(member.email)).toBe(5);
    expect(await run(['abrir', '--email', member.email])).toBe(5);
    expect(await open(boss.email)).toBe(0);
    expect(await prisma.secondFactorResetRequest.count()).toBe(0);
  });

  it('telefone trocado entre a leitura e o abrir: sai 2, mostra a lista nova e não grava', async () => {
    const { actor } = await protectedAccount();
    expect(await run(['abrir', '--email', actor.email])).toBe(0);
    await getFactory().getRecoveryContactService().change(actor.userId, PHONE_2);
    out = [];

    expect(await open(actor.email)).toBe(2);
    expect(out.join('\n')).toContain(PHONE_2);
    expect(out.join('\n')).not.toContain(actor.email);
    expect(await open(actor.email, ['--avisei-telefones-anteriores', '2'])).toBe(2);
    expect(await requests(actor.userId)).toHaveLength(0);

    expect(await open(actor.email, ['--avisei-telefones-anteriores', '1'])).toBe(0);
    const [row] = await requests(actor.userId);
    expect(row.checks).toContain('aviso_telefones_anteriores');
  });

  it('abrir de novo não cria outro pedido nem muda o prazo; dois ao mesmo tempo deixam um só', async () => {
    const { actor } = await protectedAccount();
    expect(await Promise.all([open(actor.email), open(actor.email)])).toEqual([0, 0]);
    const [first, ...rest] = await requests(actor.userId);
    expect(rest).toHaveLength(0);

    expect(await open(actor.email, [], new Date(Date.now() + HOUR))).toBe(0);
    const after = await requests(actor.userId);
    expect(after).toHaveLength(1);
    expect(after[0].availableAt).toEqual(first.availableAt);
    expect(await events(actor.userId)).toHaveLength(1);
  });

  it('pedido vencido solta a vaga: o velho vira EXPIRED e o novo nasce na mesma transação', async () => {
    const { actor } = await protectedAccount();
    const past = new Date(Date.now() - (24 + 168) * HOUR - 1000);
    expect(await open(actor.email, [], past)).toBe(0);
    const now = new Date();

    expect(await Promise.all([open(actor.email, [], now), open(actor.email, [], now)])).toEqual([0, 0]);

    const rows = await requests(actor.userId);
    expect(rows.map((r) => r.status)).toEqual(['EXPIRED', 'PENDING']);
    expect(rows[0].slot).toBe(`closed:${rows[0].id}`);
    expect(rows[1].availableAt.getTime() - now.getTime()).toBe(24 * HOUR);
    expect((await events(actor.userId)).map((e) => e.eventType)).toEqual([
      'second_factor.reset_requested',
      'second_factor.reset_expired',
      'second_factor.reset_requested',
    ]);
  });

  it('--help sai 0 e comando desconhecido sai 2', async () => {
    expect(await run(['--help'])).toBe(0);
    expect(await run(['apagar'])).toBe(2);
    expect(await run([])).toBe(2);
  });
});

/** Pedido aberto há `ago` milissegundos sobre uma conta protegida. */
async function requested(ago = 0) {
  const who = await protectedAccount();
  const openedAt = new Date(Date.now() - ago);
  expect(await open(who.actor.email, [], openedAt)).toBe(0);
  const [request] = await requests(who.actor.userId);
  return { ...who, openedAt, id: request.id };
}
const execute = (id: string, now?: Date) => run(['efetivar', '--pedido', id, '--operador', 'Operador Três'], now);
const after = (from: Date, ms: number) => new Date(from.getTime() + ms);

describe('efetivar (item 47; critérios 20, 22 e 27)', () => {
  it('1 ms antes das 24 h sai 4 e nada muda; com 24 h completas desliga, sobe a versão e grava via CLI', async () => {
    const { actor, id, openedAt } = await requested();
    const before = await version(actor.userId);

    expect(await execute(id, after(openedAt, 24 * HOUR - 1))).toBe(4);
    expect(await enabled(actor.userId)).toBe(true);
    expect(await version(actor.userId)).toBe(before);
    expect((await requests(actor.userId))[0].status).toBe('PENDING');

    expect(await execute(id, after(openedAt, 24 * HOUR))).toBe(0);
    expect(await enabled(actor.userId)).toBe(false);
    expect(await version(actor.userId)).toBe(before + 1);
    expect((await requests(actor.userId))[0]).toMatchObject({ status: 'EXECUTED', closedBy: 'Operador Três' });
    const event = (await events(actor.userId)).at(-1)!;
    expect(event).toMatchObject({ eventType: 'second_factor.reset', actorType: 'SYSTEM', actorUserId: null });
    expect(JSON.parse(event.payload)).toMatchObject({ via: 'CLI', operator: 'Operador Três', requestId: id });

    expect(await execute(id, after(openedAt, 25 * HOUR))).toBe(0);
    expect(await version(actor.userId)).toBe(before + 1);
    expect(await events(actor.userId)).toHaveLength(2);
  });

  it('dois efetivar ao mesmo tempo: exatamente um grava', async () => {
    const { actor, id } = await requested(25 * HOUR);
    const before = await version(actor.userId);
    expect(await Promise.all([execute(id), execute(id)])).toEqual([0, 0]);
    expect(await version(actor.userId)).toBe(before + 1);
    expect((await events(actor.userId)).filter((e) => e.eventType === 'second_factor.reset')).toHaveLength(1);
  });

  it('vencido não efetiva e diz que venceu; pedido inexistente sai 1; sem --operador sai 2', async () => {
    const { actor, id } = await requested((24 + 168) * HOUR + 1000);
    expect(await execute(id)).toBe(0);
    expect(out.at(-1)).toContain('venceu');
    expect(await enabled(actor.userId)).toBe(true);
    expect(await execute('nao-existe')).toBe(1);
    expect(await run(['efetivar', '--pedido', id])).toBe(2);
  });
});

describe('cancelar pela equipe (item 48)', () => {
  const cancel = (id: string, motivo = 'cliente achou o aparelho') =>
    run(['cancelar', '--pedido', id, '--operador', 'Operadora Um', '--motivo', motivo]);

  it('efetivar e cancelar ao mesmo tempo deixam um só vencedor, e o fator acompanha; cancelado não efetiva', async () => {
    const { actor, id } = await requested(25 * HOUR);
    expect(await Promise.all([execute(id), cancel(id)])).toEqual([0, 0]);
    const [row] = await requests(actor.userId);
    expect(['EXECUTED', 'CANCELLED']).toContain(row.status);
    expect(await enabled(actor.userId)).toBe(row.status === 'CANCELLED');
    expect(await events(actor.userId)).toHaveLength(2);

    const other = await requested(25 * HOUR);
    expect(await cancel(other.id)).toBe(0);
    expect(await execute(other.id)).toBe(0);
    expect(await enabled(other.actor.userId)).toBe(true);
    const event = (await events(other.actor.userId)).at(-1)!;
    expect(event).toMatchObject({ eventType: 'second_factor.reset_cancelled', actorType: 'SYSTEM' });
    expect(JSON.parse(event.payload)).toMatchObject({ via: 'CLI', operator: 'Operadora Um' });
    expect(event.payload).not.toContain('aparelho'); // o motivo fica só no pedido
  });

  it('motivo com telefone ou ausente sai 2 e não cancela', async () => {
    const { actor, id } = await requested();
    expect(await cancel(id, 'ligou do 11 98888-7777')).toBe(2);
    expect(await run(['cancelar', '--pedido', id, '--operador', 'Operadora Um'])).toBe(2);
    expect((await requests(actor.userId))[0].status).toBe('PENDING');
  });
});
