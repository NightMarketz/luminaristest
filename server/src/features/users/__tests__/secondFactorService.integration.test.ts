/**
 * BE-INCR-SEGUNDO-FATOR-LOGIN PR-2 (itens 4 a 13) — critérios 1, 5, 12, 19 e 24, pelo serviço (sem rota: é o PR-3).
 */
import bcrypt from 'bcryptjs';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { logger } from '@/lib/logger';
import * as totp from '@/lib/totp';
import { hashPhrase } from '@/lib/recoveryPhrase';
import { purgeOldDeletedRecords } from '@/jobs/PurgeDeletedRecords';
import type { UserContext } from '@/types/UserContext';
import { Role } from '@/features/users/models/User.model';

// A conferência do código de verdade, contada: com a conta bloqueada ela não pode ser chamada.
jest.mock('@/lib/totp', () => {
  const real = jest.requireActual('@/lib/totp');
  return { ...real, matchCounter: jest.fn(real.matchCounter) };
});

const PASSWORD = 'Passw0rd!';
const PHONE = '11988887777';
const MINUTE = 60 * 1000;
const service = () => getFactory().getSecondFactorService();

let seq = 0;
beforeAll(() => {
  pushTestSchema();
}, 120000);
beforeEach(() => {
  process.env.AUTH_TOTP_KEYS = `1:${Buffer.alloc(32, 7).toString('base64')}`;
  process.env.AUTH_TOTP_KEY_ACTIVE = '1';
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

async function account(member?: { boss: UserContext }): Promise<UserContext> {
  const user = await seedUser({ username: `fator-${(seq += 1)}`, password: await bcrypt.hash(PASSWORD, 4) });
  if (member) {
    await prisma.tenantMembership.create({
      data: { tenantUserId: member.boss.userId, memberUserId: user.id, status: 'ACTIVE', invitedById: member.boss.userId },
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
    tenantUserId: member?.boss.userId ?? user.id,
    actorKind: member ? 'MEMBER' : 'OWNER',
    access: null,
  };
}

const row = (actor: UserContext) => prisma.userSecondFactor.findFirstOrThrow({ where: { userId: actor.userId, slot: 'active' } });
const events = async (ownerUserId: string) =>
  (await prisma.auditEvent.findMany({ where: { scopeUserId: ownerUserId }, orderBy: { seq: 'asc' } })).map((e) => e.eventType);
const tokenVersion = async (actor: UserContext) =>
  (await prisma.user.findUniqueOrThrow({ where: { id: actor.userId } })).tokenVersion;
/** `offset` passos à frente: a tolerância é de um passo, e o mesmo contador não vale duas vezes. */
const codeFor = (secret: string, offset = 0) => totp.totpCode(secret, Math.floor(Date.now() / 30000) + offset);
const wrongCode = (secret: string) => {
  const valid = [-1, 0, 1, 2].map((o) => codeFor(secret, o));
  return ['000000', '111111', '222222', '333333', '444444'].find((c) => !valid.includes(c))!;
};
const answers = (setup: { recoveryPhrase: string[]; confirmPositions: number[] }) =>
  setup.confirmPositions.map((position) => ({ position, word: setup.recoveryPhrase[position - 1] }));
const lock = (actor: UserContext) =>
  prisma.userSecondFactor.updateMany({ where: { userId: actor.userId }, data: { failedCount: 5, failedSince: new Date() } });
const codeOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => {
      throw new Error('esperava recusa');
    },
    (e) => e,
  );
  return { status: error.statusCode, code: error.errorCode };
};

async function enabled(member?: { boss: UserContext }) {
  const actor = await account(member);
  const setup = await service().start(actor, PASSWORD, member ? undefined : PHONE);
  await service().confirm(actor, codeFor(setup.secret, -1), answers(setup));
  return { actor, setup };
}

describe('ligar (itens 7 e 8, critério 1)', () => {
  it('liga, sobe a versão do token, grava só o resumo da frase e apaga a cifra pendente', async () => {
    const actor = await account();
    const setup = await service().start(actor, PASSWORD, '(11) 98888-7777');
    expect(setup.recoveryPhrase).toHaveLength(12);
    expect(setup.otpauthUri).toContain(setup.secret);
    expect(await service().status(actor)).toEqual({
      enabled: false, enabledAt: null, recoveryPhraseCreatedAt: null, setupPending: true, phoneLast4: '7777', resetRequest: null,
    });

    const pending = await row(actor);
    const raw = Buffer.concat([Buffer.from(pending.secret), Buffer.from(pending.pendingRecovery!)]).toString('utf8');
    expect(raw).not.toContain(setup.secret);
    expect(raw).not.toContain(setup.recoveryPhrase.join(' '));

    const result = await service().confirm(actor, codeFor(setup.secret), answers(setup));

    expect(result.tokenVersion).toBe(1);
    expect(await tokenVersion(actor)).toBe(1);
    const after = await row(actor);
    expect(after).toMatchObject({
      recoveryHash: hashPhrase(setup.recoveryPhrase),
      pendingRecovery: null,
      pendingRecoveryKeyVersion: null,
      pendingRecoveryHash: null,
      pendingPositions: null,
      pendingRecoveryAt: null,
      failedCount: 0,
    });
    expect((await service().status(actor)).enabled).toBe(true);
    expect(await events(actor.userId)).toEqual(['recovery_phone.set', 'second_factor.enabled']);
  });

  it('dono sem telefone: 400 PHONE_REQUIRED; inválido: 400 PHONE_INVALID; nada é gravado', async () => {
    const actor = await account();
    expect(await codeOf(service().start(actor, PASSWORD))).toEqual({ status: 400, code: 'PHONE_REQUIRED' });
    expect(await codeOf(service().start(actor, PASSWORD, '123'))).toEqual({ status: 400, code: 'PHONE_INVALID' });
    expect(await prisma.userSecondFactor.count()).toBe(0);
  });

  it('não liga se o telefone sumiu entre o start e o confirm: 409 PHONE_NOT_SET', async () => {
    const actor = await account();
    const setup = await service().start(actor, PASSWORD, PHONE);
    await prisma.userRecoveryContact.deleteMany({ where: { userId: actor.userId } });
    expect(await codeOf(service().confirm(actor, codeFor(setup.secret), answers(setup)))).toEqual({
      status: 409, code: 'PHONE_NOT_SET',
    });
    expect((await row(actor)).enabledAt).toBeNull();
  });

  it('funcionário liga sem telefone, o evento vai ao escopo do dono e telefone é recusado', async () => {
    const boss = await account();
    const { actor } = await enabled({ boss });
    expect((await service().status(actor)).phoneLast4).toBeNull();
    expect(await events(boss.userId)).toEqual(['second_factor.enabled']);

    const other = await account({ boss });
    expect(await codeOf(service().start(other, PASSWORD, PHONE))).toEqual({ status: 400, code: 'PHONE_NOT_ALLOWED' });
    expect(await prisma.userRecoveryContact.count()).toBe(0);
  });

  it('start repetido troca segredo e frase sem zerar a contagem; já ligado: 409', async () => {
    const actor = await account();
    const first = await service().start(actor, PASSWORD, PHONE);
    await codeOf(service().confirm(actor, wrongCode(first.secret), answers(first)));
    expect(await codeOf(service().start(actor, PASSWORD, PHONE))).toEqual({ status: 409, code: 'PHONE_ALREADY_SET' });
    const second = await service().start(actor, PASSWORD);
    expect(second.secret).not.toBe(first.secret);
    expect((await row(actor)).failedCount).toBe(1);

    await service().confirm(actor, codeFor(second.secret), answers(second));
    expect(await codeOf(service().start(actor, PASSWORD))).toEqual({ status: 409, code: 'SECOND_FACTOR_ALREADY_ENABLED' });
    expect(await codeOf(service().confirm(actor, codeFor(second.secret, 1), answers(second)))).toEqual({
      status: 409, code: 'SECOND_FACTOR_ALREADY_ENABLED',
    });
  });

  it('senha errada: 400; palavra errada: 400 sem gastar o código; pendente vencida: 409 e a cifra some', async () => {
    const actor = await account();
    expect(await codeOf(service().start(actor, 'outra', PHONE))).toEqual({ status: 400, code: 'CURRENT_PASSWORD_INVALID' });
    const setup = await service().start(actor, PASSWORD, PHONE);
    const bad = answers(setup).map((a) => ({ ...a, word: 'zzz' }));
    expect(await codeOf(service().confirm(actor, codeFor(setup.secret), bad))).toEqual({
      status: 400, code: 'RECOVERY_PHRASE_MISMATCH',
    });
    expect((await row(actor)).lastCounter).toBeNull();

    await prisma.userSecondFactor.updateMany({ data: { pendingRecoveryAt: new Date(Date.now() - 16 * MINUTE) } });
    expect(await codeOf(service().confirm(actor, codeFor(setup.secret), answers(setup)))).toEqual({
      status: 409, code: 'SECOND_FACTOR_SETUP_EXPIRED',
    });
    expect((await row(actor)).pendingRecovery).toBeNull();
  });

  it('a purga apaga a frase pendente vencida que ninguém voltou a tocar', async () => {
    const actor = await account();
    await service().start(actor, PASSWORD, PHONE);
    await prisma.userSecondFactor.updateMany({ data: { pendingRecoveryAt: new Date(Date.now() - 16 * MINUTE) } });
    await purgeOldDeletedRecords();
    expect(await row(actor)).toMatchObject({ pendingRecovery: null, pendingRecoveryHash: null });
  });
});

describe('contagem antes da conferência (item 9, critérios 5 e 12)', () => {
  it('bloqueada: nenhum caminho confere o código, mesmo certo, e o erro traz retryAfterSeconds', async () => {
    const actor = await account();
    const setup = await service().start(actor, PASSWORD, PHONE);
    await lock(actor);
    const match = jest.mocked(totp.matchCounter);
    const locked = { status: 400, code: 'SECOND_FACTOR_LOCKED' };

    expect(await codeOf(service().confirm(actor, codeFor(setup.secret), answers(setup)))).toEqual(locked);
    await prisma.userSecondFactor.updateMany({ data: { failedCount: 0, failedSince: null } });
    await service().confirm(actor, codeFor(setup.secret, -1), answers(setup));
    const pending = await service().startPhraseChange(actor, PASSWORD, codeFor(setup.secret));
    await lock(actor);
    match.mockClear();

    expect(await codeOf(service().startPhraseChange(actor, PASSWORD, codeFor(setup.secret, 1)))).toEqual(locked);
    expect(await codeOf(service().confirmPhraseChange(actor, answers(pending)))).toEqual(locked);
    expect(await codeOf(service().changePhone(actor, '11900000001', codeFor(setup.secret, 1)))).toEqual(locked);
    expect(match).not.toHaveBeenCalled();
    const error = await service().startPhraseChange(actor, PASSWORD, codeFor(setup.secret, 1)).catch((e) => e);
    expect(error.retryAfterSeconds).toBeGreaterThan(3500);
  });

  it('10 conferências erradas ao mesmo tempo: 5 conferem, 5 são bloqueadas, failedCount termina em 5', async () => {
    const { actor, setup } = await enabled();
    const wrong = wrongCode(setup.secret);
    const results = await Promise.all(
      Array.from({ length: 10 }, () => codeOf(service().startPhraseChange(actor, PASSWORD, wrong))),
    );
    expect(results.filter((r) => r.code === 'SECOND_FACTOR_INVALID')).toHaveLength(5);
    expect(results.filter((r) => r.code === 'SECOND_FACTOR_LOCKED')).toHaveLength(5);
    expect((await row(actor)).failedCount).toBe(5);
  });

  it('a tentativa errada continua contada, o acerto zera e a janela vencida recomeça', async () => {
    const { actor, setup } = await enabled();
    await codeOf(service().startPhraseChange(actor, PASSWORD, wrongCode(setup.secret)));
    await codeOf(service().startPhraseChange(actor, 'outra', codeFor(setup.secret)));
    expect((await row(actor)).failedCount).toBe(2);
    await service().startPhraseChange(actor, PASSWORD, codeFor(setup.secret));
    expect(await row(actor)).toMatchObject({ failedCount: 0, failedSince: null });

    await prisma.userSecondFactor.updateMany({
      data: { failedCount: 5, failedSince: new Date(Date.now() - 61 * MINUTE) },
    });
    await codeOf(service().startPhraseChange(actor, PASSWORD, wrongCode(setup.secret)));
    expect((await row(actor)).failedCount).toBe(1);
  });

  it('o mesmo código não vale duas vezes', async () => {
    const { actor, setup } = await enabled();
    const code = codeFor(setup.secret);
    await service().startPhraseChange(actor, PASSWORD, code);
    expect(await codeOf(service().startPhraseChange(actor, PASSWORD, code))).toEqual({
      status: 400, code: 'SECOND_FACTOR_INVALID',
    });
  });
});

describe('desligar, trocar a frase e o telefone (itens 10, 11 e 11a, critérios 19 e 24)', () => {
  it('a frase antiga vale até confirmar a nova; depois inverte', async () => {
    const { actor, setup } = await enabled();
    const next = await service().startPhraseChange(actor, PASSWORD, codeFor(setup.secret));
    expect((await row(actor)).recoveryHash).toBe(hashPhrase(setup.recoveryPhrase));

    await service().confirmPhraseChange(actor, answers(next));
    expect(await row(actor)).toMatchObject({ recoveryHash: hashPhrase(next.recoveryPhrase), pendingRecovery: null });
    expect((await events(actor.userId)).at(-1)).toBe('second_factor.recovery_phrase_changed');
    expect(await codeOf(service().confirmPhraseChange(actor, answers(next)))).toEqual({
      status: 409, code: 'RECOVERY_PHRASE_EXPIRED',
    });
  });

  it('desligar apaga segredo e resumo, sobe a versão do token e mantém o telefone; ligar de novo não o pede', async () => {
    const { actor } = await enabled();
    const id = (await row(actor)).id;
    const result = await service().disable(actor, PASSWORD);

    expect(result.tokenVersion).toBe(2);
    const gone = await prisma.userSecondFactor.findUniqueOrThrow({ where: { id } });
    expect(gone).toMatchObject({ slot: `deleted:${id}`, recoveryHash: null, pendingRecovery: null });
    expect(gone.deletedAt).not.toBeNull();
    expect(Buffer.from(gone.secret)).toHaveLength(0);
    expect((await getFactory().getRecoveryContactService().read(actor.userId))?.phone).toBe(PHONE);
    expect(await codeOf(service().disable(actor, PASSWORD))).toEqual({ status: 409, code: 'SECOND_FACTOR_NOT_ENABLED' });
    await expect(service().start(actor, PASSWORD)).resolves.toHaveProperty('secret');
    expect((await events(actor.userId)).at(-1)).toBe('second_factor.disabled');
  });

  it('trocar o telefone pede o código com o fator ligado e a senha sem ele', async () => {
    const { actor, setup } = await enabled();
    const phone = () => getFactory().getRecoveryContactService().read(actor.userId).then((c) => c?.phone);
    expect(await codeOf(service().changePhone(actor, '11900000001', PASSWORD))).toEqual({
      status: 400, code: 'SECOND_FACTOR_INVALID',
    });
    expect(await codeOf(service().changePhone(actor, PHONE, codeFor(setup.secret)))).toEqual({
      status: 409, code: 'PHONE_UNCHANGED',
    });
    expect((await row(actor)).failedCount).toBe(0);
    await service().changePhone(actor, '11900000001', codeFor(setup.secret)); // o mesmo código: não foi gasto
    expect(await phone()).toBe('11900000001');

    await service().disable(actor, PASSWORD);
    expect(await codeOf(service().changePhone(actor, '11900000002', 'outra'))).toEqual({
      status: 400, code: 'CURRENT_PASSWORD_INVALID',
    });
    await service().changePhone(actor, '11900000002', PASSWORD);
    expect(await phone()).toBe('11900000002');
  });
});

describe('sem keyring e sem vazamento', () => {
  it('sem AUTH_TOTP_KEYS: 503 ao ligar e ao conferir, nada gravado; desligar funciona', async () => {
    const { actor, setup } = await enabled();
    const fresh = await account();
    delete process.env.AUTH_TOTP_KEYS;
    const missing = { status: 503, code: 'second_factor_key_missing' };

    expect(await codeOf(service().start(fresh, PASSWORD, PHONE))).toEqual(missing);
    expect(await prisma.userSecondFactor.count({ where: { userId: fresh.userId } })).toBe(0);
    expect(await prisma.userRecoveryContact.count({ where: { userId: fresh.userId } })).toBe(0);
    expect(await codeOf(service().startPhraseChange(actor, PASSWORD, codeFor(setup.secret)))).toEqual(missing);
    expect(await codeOf(service().changePhone(actor, '11900000001', codeFor(setup.secret)))).toEqual(missing);
    expect((await row(actor)).failedCount).toBe(0);
    await expect(service().disable(actor, PASSWORD)).resolves.toHaveProperty('tokenVersion');
  });

  it('segredo, código e frase não vão a log, trilha nem mensagem de erro', async () => {
    const lines: unknown[] = [];
    for (const level of ['info', 'warn', 'error', 'debug', 'event'] as const) {
      jest.spyOn(logger, level).mockImplementation(((...args: unknown[]) => void lines.push(args)) as never);
    }
    const actor = await account();
    const setup = await service().start(actor, PASSWORD, PHONE);
    const code = codeFor(setup.secret);
    const errors = [await service().confirm(actor, wrongCode(setup.secret), answers(setup)).catch((e) => e.message)];
    await service().confirm(actor, code, answers(setup));
    errors.push(await service().startPhraseChange(actor, PASSWORD, code).catch((e) => e.message));
    await service().disable(actor, PASSWORD);
    await purgeOldDeletedRecords();

    const trail = await prisma.auditEvent.findMany({ where: { scopeUserId: actor.userId } });
    const dump = JSON.stringify([lines, errors, trail.map((e) => e.payload)]);
    for (const value of [setup.secret, code, setup.recoveryPhrase.join(' '), PHONE, PASSWORD]) {
      expect(dump).not.toContain(value);
    }
  });

  it('sem sessão: 403; apagar a conta apaga a linha do fator', async () => {
    expect((await codeOf(service().status(null as unknown as UserContext))).status).toBe(403);
    const { actor } = await enabled();
    await prisma.user.delete({ where: { id: actor.userId } });
    expect(await prisma.userSecondFactor.count()).toBe(0);
  });
});
