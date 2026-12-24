/**
 * Repositório do segundo fator, sem o serviço (BE-INCR-SEGUNDO-FATOR-LOGIN, itens 4 a 6 e 9). SQLite real.
 * Fecha as ressalvas do revisor no PR da tabela: L-20261224-141030-7e52, -141033-5ba0 e -141037-21ab.
 */
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import prisma from '@/lib/prisma';
import { purgeOldDeletedRecords } from '@/jobs/PurgeDeletedRecords';
import { MAX_ATTEMPTS } from '../models/SecondFactor.model';
import { SecondFactorRepository } from '../repositories/SecondFactorRepository';

const DAY = 24 * 60 * 60 * 1000;
const repo = new SecondFactorRepository();
const ago = (ms: number) => new Date(Date.now() - ms);
const row = (id: string) => prisma.userSecondFactor.findUniqueOrThrow({ where: { id } });
const consume = (id: string, counter: number) => repo.runTransaction((tx) => repo.consumeCounter(id, counter, tx));

let seq = 0;
async function factor(data: Partial<Parameters<typeof prisma.userSecondFactor.create>[0]['data']> = {}) {
  const user = await seedUser({ username: `repo-fator-${(seq += 1)}` });
  return prisma.userSecondFactor.create({
    data: {
      userId: user.id, secret: new Uint8Array([1, 2, 3]), keyVersion: 1, enabledAt: new Date(), recoveryHash: 'em-uso',
      ...data,
    } as never,
  });
}

beforeAll(() => pushTestSchema(), 120000);
afterEach(() => resetDb());
afterAll(() => disconnectDb());

describe('leitura', () => {
  it('findActive não entrega o resumo da frase em uso nem a contagem', async () => {
    const { userId } = await factor({ failedCount: 3 });
    const found = await repo.findActive(userId);
    expect(found).toMatchObject({ userId, keyVersion: 1 });
    expect(Object.keys(found as object)).not.toEqual(expect.arrayContaining(['recoveryHash']));
    expect(Object.keys(found as object)).not.toEqual(expect.arrayContaining(['failedCount']));
  });
});

describe('frase pendente', () => {
  it('cadastro ainda não confirmado: a frase pendente não vira a frase em uso, e continua lá para confirmar', async () => {
    const pending = await factor({ enabledAt: null, recoveryHash: null, pendingRecoveryHash: 'nova', pendingPositions: '1,2,3' });
    expect(await repo.runTransaction((tx) => repo.promotePendingRecovery(pending.id, 'nova', new Date(), tx))).toBe(false);
    expect(await row(pending.id)).toMatchObject({ recoveryHash: null, pendingRecoveryHash: 'nova', pendingPositions: '1,2,3' });
  });

  it('fator ligado: vale uma vez, e só com o resumo certo', async () => {
    const { id } = await factor({ pendingRecoveryHash: 'nova' });
    const promote = (hash: string) => repo.runTransaction((tx) => repo.promotePendingRecovery(id, hash, new Date(), tx));
    expect([await promote('outra'), await promote('nova'), await promote('nova')]).toEqual([false, true, false]);
    expect(await row(id)).toMatchObject({ recoveryHash: 'nova', pendingRecoveryHash: null });
  });
});

describe('contador do código', () => {
  it('igual ou menor que o último é recusado; maior é aceito', async () => {
    const { id } = await factor({ lastCounter: 100 });
    expect([await consume(id, 100), await consume(id, 99), await consume(id, 101)]).toEqual([false, false, true]);
    expect((await row(id)).lastCounter).toBe(101);
  });

  it('o mesmo código duas vezes ao mesmo tempo: uma aceita', async () => {
    const { id } = await factor();
    const results = await Promise.all([consume(id, 7), consume(id, 7)]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('transação desfeita: o código volta a valer', async () => {
    const { id } = await factor({ lastCounter: 1 });
    await expect(
      repo.runTransaction(async (tx) => {
        await repo.consumeCounter(id, 2, tx);
        throw new Error('desfaz');
      }),
    ).rejects.toThrow('desfaz');
    expect((await row(id)).lastCounter).toBe(1);
  });
});

describe('tentativas e contas', () => {
  it(`${MAX_ATTEMPTS + 3} tentativas ao mesmo tempo: só ${MAX_ATTEMPTS} contam`, async () => {
    const { id } = await factor({ failedSince: new Date() });
    const results = await Promise.all(Array.from({ length: MAX_ATTEMPTS + 3 }, () => repo.addAttempt(id, MAX_ATTEMPTS)));
    expect(results.filter(Boolean)).toHaveLength(MAX_ATTEMPTS);
    expect((await row(id)).failedCount).toBe(MAX_ATTEMPTS);
  });

  it('desligar o fator de uma conta não toca o da outra', async () => {
    const [ana, bia] = [await factor(), await factor()];
    expect(await repo.runTransaction((tx) => repo.softDeleteEnabled(ana.id, new Date(), tx))).toBe(true);
    expect(await repo.findActive(ana.userId)).toBeNull();
    expect(await row(bia.id)).toEqual(bia);
  });
});

describe('limpeza', () => {
  it('fator desligado: fica até 90 dias e sai depois; o ligado não é tocado', async () => {
    const off = (days: number) => factor({ slot: `deleted:${days}`, deletedAt: ago(days * DAY), secret: new Uint8Array(0), recoveryHash: null });
    const [kept, gone, on] = [await off(89), await off(91), await factor()];
    await purgeOldDeletedRecords();
    const ids = (await prisma.userSecondFactor.findMany({ select: { id: true } })).map((r) => r.id);
    expect(ids.sort()).toEqual([kept.id, on.id].sort());
    expect(ids).not.toContain(gone.id);
  });

  it('frase pendente: fica antes de 15 min e some depois, sem apagar a linha', async () => {
    const waiting = (seconds: number) => factor({ pendingRecoveryHash: 'nova', pendingPositions: '1,2,3', pendingRecoveryAt: ago(seconds * 1000) });
    const [fresh, stale] = [await waiting(840), await waiting(901)];
    await purgeOldDeletedRecords();
    expect((await row(fresh.id)).pendingRecoveryHash).toBe('nova');
    expect(await row(stale.id)).toMatchObject({ pendingRecoveryHash: null, pendingPositions: null, recoveryHash: 'em-uso' });
  });
});
