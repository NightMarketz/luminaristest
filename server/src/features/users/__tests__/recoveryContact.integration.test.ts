/**
 * BE-INCR-SEGUNDO-FATOR-LOGIN PR-1b (itens 3a–3c) — telefone de recuperação da conta, parte do dado dos critérios 24–26.
 */
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { pushTestSchema, resetDb, disconnectDb, seedUser, makeApp } from '@test/helpers';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { UserRepository } from '@/features/users/repositories/UserRepository';
import { logger } from '@/lib/logger';
import { purgeOldDeletedRecords } from '@/jobs/PurgeDeletedRecords';

const PHONE = '11988887777';
const MASKED = '(11) 98888-7777';
const DAY = 24 * 60 * 60 * 1000;
/** Números distintos e válidos: 1190000000N. */
const n = (i: number) => `1190000000${i}`;

const app = makeApp();
const service = () => getFactory().getRecoveryContactService();

beforeAll(() => {
  pushTestSchema();
}, 120000);

afterEach(async () => {
  jest.restoreAllMocks();
  await resetDb();
});

afterAll(async () => {
  await disconnectDb();
});

let seq = 0;
const account = () => seedUser({ username: `conta-${(seq += 1)}` });
const owner = account;

async function employee() {
  const boss = await account();
  const member = await account();
  await prisma.tenantMembership.create({
    data: { tenantUserId: boss.id, memberUserId: member.id, status: 'ACTIVE', invitedById: boss.id },
  });
  return member;
}

const history = (userId: string) =>
  prisma.userRecoveryPhoneHistory.findMany({ where: { userId }, orderBy: { replacedAt: 'asc' } });
/** As trocas já gravadas saem da janela de 24 h do limite diário, sem sair da lista de 30 dias. */
const nextDay = async (userId: string) => {
  for (const row of await history(userId)) {
    const replacedAt = new Date(row.replacedAt.getTime() - DAY - 1000);
    await prisma.userRecoveryPhoneHistory.update({ where: { id: row.id }, data: { replacedAt } });
  }
};
const events = (userId: string) => prisma.auditEvent.findMany({ where: { scopeUserId: userId }, orderBy: { seq: 'asc' } });

async function rejection(promise: Promise<unknown>) {
  const error = await promise.then(
    () => {
      throw new Error('esperava recusa');
    },
    (e) => e,
  );
  return { status: error.statusCode, code: error.errorCode, text: `${error.message} ${JSON.stringify(error.details ?? null)}` };
}

describe('set e read (item 3b)', () => {
  it('grava o primeiro número só com dígitos e lê de volta', async () => {
    const user = await owner();
    expect(await service().read(user.id)).toBeNull();
    await service().set(user.id, MASKED);
    expect((await service().read(user.id))?.phone).toBe(PHONE);
  });

  it('segundo set: 409 PHONE_ALREADY_SET, o número não muda e nada vai ao histórico', async () => {
    const user = await owner();
    await service().set(user.id, PHONE);
    expect(await rejection(service().set(user.id, n(1)))).toMatchObject({ status: 409, code: 'PHONE_ALREADY_SET' });
    expect((await service().read(user.id))?.phone).toBe(PHONE);
    expect(await history(user.id)).toHaveLength(0);
  });

  it('número inválido: 400 PHONE_INVALID, sem o valor na mensagem', async () => {
    const user = await owner();
    const out = await rejection(service().set(user.id, '119888877771234'));
    expect(out).toMatchObject({ status: 400, code: 'PHONE_INVALID' });
    expect(out.text).not.toContain('119888877771234');
    expect(await service().read(user.id)).toBeNull();
  });

  it('funcionário: 400 PHONE_NOT_ALLOWED no set e no change, e nada é gravado', async () => {
    const member = await employee();
    expect(await rejection(service().set(member.id, PHONE))).toMatchObject({ status: 400, code: 'PHONE_NOT_ALLOWED' });
    expect(await rejection(service().change(member.id, PHONE))).toMatchObject({ status: 400, code: 'PHONE_NOT_ALLOWED' });
    expect(await prisma.userRecoveryContact.count()).toBe(0);
  });
});

describe('change e números anteriores (item 3b)', () => {
  it('uma segunda troca não apaga o rastro da primeira', async () => {
    const user = await owner();
    await service().set(user.id, PHONE);
    await service().change(user.id, n(1));
    await service().change(user.id, n(2));

    expect((await service().read(user.id))?.phone).toBe(n(2));
    expect((await history(user.id)).map((h) => h.phone)).toEqual([PHONE, n(1)]);
    expect((await service().previousPhones(user.id, new Date())).sort()).toEqual([n(1), PHONE].sort());
  });

  it('mesmo número: 409 PHONE_UNCHANGED, sem linha nova', async () => {
    const user = await owner();
    await service().set(user.id, PHONE);
    expect(await rejection(service().change(user.id, MASKED))).toMatchObject({ status: 409, code: 'PHONE_UNCHANGED' });
    expect(await history(user.id)).toHaveLength(0);
  });

  it('sem primeiro número: 409 PHONE_NOT_SET e nada é gravado', async () => {
    const user = await owner();
    expect(await rejection(service().change(user.id, PHONE))).toMatchObject({ status: 409, code: 'PHONE_NOT_SET' });
    expect(await prisma.userRecoveryContact.count()).toBe(0);
  });

  it('número que faria a lista passar de 5: 409 PHONE_CHANGE_LIMIT; voltar a um número da lista é aceito', async () => {
    const user = await owner();
    await service().set(user.id, PHONE);
    for (let i = 1; i <= 5; i += 1) {
      await service().change(user.id, n(i)); // lista: PHONE, n1..n4
      await nextDay(user.id);
    }
    expect(await service().previousPhones(user.id, new Date())).toHaveLength(5);

    expect(await rejection(service().change(user.id, n(6)))).toMatchObject({ status: 409, code: 'PHONE_CHANGE_LIMIT' });
    expect((await service().read(user.id))?.phone).toBe(n(5));

    await service().change(user.id, PHONE); // o próprio número volta na hora
    expect((await service().read(user.id))?.phone).toBe(PHONE);
    const list = await service().previousPhones(user.id, new Date());
    expect(list.sort()).toEqual([n(1), n(2), n(3), n(4), n(5)]);
  });

  it('a lista vale 30 dias, não repete número e não traz o atual', async () => {
    const user = await owner();
    await service().set(user.id, PHONE);
    await service().change(user.id, n(1));
    await service().change(user.id, PHONE);
    await service().change(user.id, n(1));
    await nextDay(user.id);
    await service().change(user.id, n(2));

    expect((await service().previousPhones(user.id, new Date())).sort()).toEqual([n(1), PHONE].sort());
    expect(await service().previousPhones(user.id, new Date(Date.now() + 31 * DAY))).toEqual([]);
  });

  it('a purga diária apaga só as linhas com mais de 30 dias', async () => {
    const user = await owner();
    await service().set(user.id, PHONE);
    await service().change(user.id, n(1));
    await service().change(user.id, n(2));
    await prisma.userRecoveryPhoneHistory.updateMany({
      where: { userId: user.id, phone: PHONE },
      data: { replacedAt: new Date(Date.now() - 31 * DAY) },
    });

    await purgeOldDeletedRecords();

    expect((await history(user.id)).map((h) => h.phone)).toEqual([n(1)]);
    expect((await service().read(user.id))?.phone).toBe(n(2));
  });
});

describe('simultaneidade e transação de quem chama', () => {
  it('dois set ao mesmo tempo: um grava, o outro leva 409, e há um só contato', async () => {
    const user = await owner();
    const results = await Promise.allSettled([service().set(user.id, n(1)), service().set(user.id, n(2))]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const refused = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(refused.reason).toMatchObject({ statusCode: 409, errorCode: 'PHONE_ALREADY_SET' });
    expect(await prisma.userRecoveryContact.count({ where: { userId: user.id } })).toBe(1);
    expect(await events(user.id)).toHaveLength(1);
  });

  it('duas trocas ao mesmo tempo: o número anterior não se perde', async () => {
    const user = await owner();
    await service().set(user.id, PHONE);
    await Promise.all([service().change(user.id, n(1)), service().change(user.id, n(2))]);

    const current = (await service().read(user.id))!.phone;
    const all = [current, ...(await history(user.id)).map((h) => h.phone)];
    expect(all.sort()).toEqual([PHONE, n(1), n(2)].sort());
    expect(await events(user.id)).toHaveLength(3);
  });

  it('com tx de quem chama, o rollback dele desfaz contato, histórico e trilha (sem transação raiz própria)', async () => {
    const user = await owner();
    await service().set(user.id, PHONE);
    const root = jest.spyOn(prisma, '$transaction');

    await expect(
      prisma.$transaction(async (tx) => {
        await service().change(user.id, n(1), tx);
        throw new Error('rollback do chamador');
      }),
    ).rejects.toThrow('rollback do chamador');

    expect(root).toHaveBeenCalledTimes(1); // só a do chamador
    expect((await service().read(user.id))?.phone).toBe(PHONE);
    expect(await history(user.id)).toHaveLength(0);
    expect(await events(user.id)).toHaveLength(1);
  });
});

describe('o número não vaza (item 3c, critério 24)', () => {
  it('trilha: os dois eventos levam só userId, no escopo da conta', async () => {
    const user = await owner();
    await service().set(user.id, PHONE);
    await service().change(user.id, n(1));

    const trail = await events(user.id);
    expect(trail.map((e) => e.eventType)).toEqual(['recovery_phone.set', 'recovery_phone.changed']);
    for (const event of trail) {
      expect(event.unitId).toBe('conta-seguranca');
      expect(JSON.parse(event.payload as string)).toEqual({ userId: user.id });
    }
    const dump = JSON.stringify(trail, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
    expect(dump).not.toContain(PHONE);
    expect(dump).not.toContain(n(1));
  });

  it('log: nem as recusas nem as gravações escrevem o número', async () => {
    const lines: unknown[] = [];
    for (const level of ['info', 'warn', 'error', 'debug', 'event'] as const) {
      jest.spyOn(logger, level).mockImplementation(((...args: unknown[]) => void lines.push(args)) as never);
    }
    const user = await owner();
    await service().set(user.id, PHONE);
    await rejection(service().set(user.id, PHONE));
    await service().change(user.id, n(1));
    await rejection(service().change(user.id, n(1)));
    await purgeOldDeletedRecords();

    const dump = JSON.stringify(lines);
    expect(dump).not.toContain(PHONE);
    expect(dump).not.toContain(n(1));
  });

  it('nenhuma resposta que devolve o usuário traz o número', async () => {
    const user = await seedUser({ username: 'com-fone', password: await bcrypt.hash('Passw0rd!', 4) });
    await service().set(user.id, PHONE);
    await service().change(user.id, n(1));

    const login = await request(app).post('/api/auth/login').send({ identifier: 'com-fone', password: 'Passw0rd!' });
    expect(login.status).toBe(200);
    const auth = { Authorization: `Bearer ${login.body.data.token}` };
    const me = await request(app).get('/api/auth/me').set(auth);
    expect(me.status).toBe(200);
    const found = await getFactory().getUserService().authenticate('com-fone', 'Passw0rd!');

    const dump = JSON.stringify([login.body, me.body, found]);
    expect(dump).not.toContain(PHONE);
    expect(dump).not.toContain(n(1));
  });
});

describe('apagar a conta (item 3a, critério 24)', () => {
  it('apaga a linha do telefone e o histórico', async () => {
    const user = await owner();
    await service().set(user.id, PHONE);
    await service().change(user.id, n(1));

    await new UserRepository().deleteUser(user.id);

    expect(await prisma.userRecoveryContact.count()).toBe(0);
    expect(await prisma.userRecoveryPhoneHistory.count()).toBe(0);
  });
});
