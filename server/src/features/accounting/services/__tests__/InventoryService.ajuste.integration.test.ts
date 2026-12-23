/**
 * BE-INCR-ESTOQUE-COM-VALOR, EV-1 (critérios 15, 16 e 23, parte do subrazão), com SQLite e repositório reais.
 *
 * O que só o banco prova: a baixa confere quantidade E valor na mesma escrita (o valor nunca fica negativo, nem com
 * baixas simultâneas), e `applyAdjustmentInTx` vive na transação de quem chama: se ela desfaz, não sobra nem o item.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, seedUnit } from '@test/helpers';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { INVENTORY_INBOUND_SOURCE_TYPE } from '@/features/accounting/models/Inventory.model';
import { InventoryRepository } from '@/features/accounting/repositories/InventoryRepository';
import type { ApplyAdjustmentParams } from '@/features/accounting/services/InventoryService';

const UNIT = 'unit-ajuste';
const DIA = new Date('2026-06-15T12:00:00Z');
let donoId: string;

const scope = () => resolveAccountingScopeInternal({ userId: donoId }, UNIT);
const estoque = () => getFactory().getInventoryService();
const ajustar = (p: Omit<ApplyAdjustmentParams, 'occurredAt'>) =>
  prisma.$transaction((tx) => estoque().applyAdjustmentInTx(scope(), tx, { ...p, occurredAt: DIA }));
const vender = (productRef: string, saleId: string, qty: number) =>
  estoque().recordSaleCogs(scope(), { saleId, unitId: UNIT, occurredAt: DIA, lines: [{ productRef, qty }] });
const comprar = (productRef: string, sourceId: string, qty: number, totalValueCents: number) =>
  estoque().receiveStock(scope(), { productRef, qty, totalValueCents, occurredAt: DIA, sourceType: INVENTORY_INBOUND_SOURCE_TYPE, sourceId });

/** Saldo do item, com a amarração conferida: Σ movimentos = saldo gravado, e nenhum dos dois abaixo de zero. */
async function saldo(productRef: string) {
  const item = await prisma.inventoryItem.findFirstOrThrow({ where: { userId: donoId, unitId: UNIT, productRef }, include: { movements: true } });
  const qty = item.movements.reduce((s, m) => s + m.qtyDelta, 0);
  const cents = item.movements.reduce((s, m) => s + m.valueCentsDelta, 0n);
  expect({ qty, cents }).toEqual({ qty: item.qtyOnHand, cents: item.totalValueCents });
  expect(item.qtyOnHand).toBeGreaterThanOrEqual(0);
  expect(item.totalValueCents >= 0n).toBe(true);
  return { qty: item.qtyOnHand, cents: Number(item.totalValueCents), movimentos: item.movements.length };
}

beforeAll(async () => {
  pushTestSchema();
  const dono = await prisma.user.create({ data: { name: 'aj', username: 'aj', email: 'aj@test.local', password: 'x', role: 'USER' } });
  donoId = dono.id;
  await seedUnit({ userId: donoId, id: UNIT });
}, 60_000);

afterAll(() => prisma.$disconnect());

describe('applyAdjustmentInTx: entrada, saída pelo custo médio e estorno ao valor original', () => {
  it('entrada cria o item e grava INBOUND com a origem do ajuste', async () => {
    await expect(ajustar({ productRef: 'carga', kind: 'INBOUND', qtyDelta: 10, valueCents: 12_000, sourceId: 'aj-carga' })).resolves.toEqual({ valueCents: 12_000 });
    expect(await saldo('carga')).toEqual({ qty: 10, cents: 12_000, movimentos: 1 });
    const mov = await prisma.stockMovement.findFirstOrThrow({ where: { sourceId: 'aj-carga' } });
    expect(mov).toMatchObject({ kind: 'INBOUND', sourceType: 'inventory.adjustment', qtyDelta: 10, valueCentsDelta: 12_000n });
  });

  it('critério 23: saída de 3 em 10 un. / 10001 vale 3000 (HALF_UP) e deixa 7 un. / 7001', async () => {
    await ajustar({ productRef: 'perda', kind: 'INBOUND', qtyDelta: 10, valueCents: 10_001, sourceId: 'aj-p1' });
    await expect(ajustar({ productRef: 'perda', kind: 'ADJUSTMENT', qtyDelta: -3, sourceId: 'aj-p2' })).resolves.toEqual({ valueCents: 3_000 });
    expect(await saldo('perda')).toEqual({ qty: 7, cents: 7_001, movimentos: 2 });
  });

  it('estorno sem venda devolve o valor original da linha e zera o item', async () => {
    await ajustar({ productRef: 'volta', kind: 'INBOUND', qtyDelta: 10, valueCents: 12_000, sourceId: 'aj-v' });
    await ajustar({ productRef: 'volta', kind: 'REVERSAL', qtyDelta: -10, valueCents: 12_000, sourceId: 'aj-v:reversal' });
    expect(await saldo('volta')).toEqual({ qty: 0, cents: 0, movimentos: 2 });
  });

  it('critério 15: 4 das 10 já vendidas, o estorno é 409 REVERSAL_NEEDS_STOCK com o que falta e nada muda', async () => {
    await ajustar({ productRef: 'vendida', kind: 'INBOUND', qtyDelta: 10, valueCents: 12_000, sourceId: 'aj-s' });
    await vender('vendida', 'venda-s', 4);
    await expect(ajustar({ productRef: 'vendida', kind: 'REVERSAL', qtyDelta: -10, valueCents: 12_000, sourceId: 'aj-s:reversal' })).rejects.toMatchObject({
      statusCode: 409,
      errorCode: 'REVERSAL_NEEDS_STOCK',
      shortage: { productRef: 'vendida', missingQty: 4, missingValueCents: 4_800 },
    });
    expect(await saldo('vendida')).toEqual({ qty: 6, cents: 7_200, movimentos: 2 });
  });

  it('critério 16: 10 un. valendo 9000 não cobrem a linha de 12000; 409 REVERSAL_NEEDS_VALUE e o valor nunca fica negativo', async () => {
    await ajustar({ productRef: 'barato', kind: 'INBOUND', qtyDelta: 10, valueCents: 12_000, sourceId: 'aj-b' });
    await comprar('barato', 'compra-b', 10, 6_000);
    await vender('barato', 'venda-b', 10); // média 900: sobram 10 un. e 9000
    expect(await saldo('barato')).toEqual({ qty: 10, cents: 9_000, movimentos: 3 });
    await expect(ajustar({ productRef: 'barato', kind: 'REVERSAL', qtyDelta: -10, valueCents: 12_000, sourceId: 'aj-b:reversal' })).rejects.toMatchObject({
      statusCode: 409,
      errorCode: 'REVERSAL_NEEDS_VALUE',
      shortage: { productRef: 'barato', missingQty: 0, missingValueCents: 3_000 },
    });
    expect(await saldo('barato')).toEqual({ qty: 10, cents: 9_000, movimentos: 3 });
  });

  it('critério 32: tirar as 10 un. que restam deixando 1500 sem unidade é 409 REVERSAL_LEAVES_VALUE; com unidade sobrando, passa', async () => {
    await ajustar({ productRef: 'resto', kind: 'INBOUND', qtyDelta: 10, valueCents: 12_000, sourceId: 'aj-r' });
    await comprar('resto', 'compra-r', 10, 15_000);
    await vender('resto', 'venda-r', 10); // média 1350: sobram 10 un. e 13500
    await expect(ajustar({ productRef: 'resto', kind: 'REVERSAL', qtyDelta: -10, valueCents: 12_000, sourceId: 'aj-r:reversal' })).rejects.toMatchObject({
      statusCode: 409,
      errorCode: 'REVERSAL_LEAVES_VALUE',
      shortage: { productRef: 'resto', missingQty: 0, missingValueCents: 0, leftValueCents: 1_500 },
    });
    expect(await saldo('resto')).toEqual({ qty: 10, cents: 13_500, movimentos: 3 });

    await comprar('resto', 'compra-r2', 1, 1_000); // sobra 1 un.: o que resta de valor é dela
    await ajustar({ productRef: 'resto', kind: 'REVERSAL', qtyDelta: -10, valueCents: 12_000, sourceId: 'aj-r:reversal' });
    expect(await saldo('resto')).toEqual({ qty: 1, cents: 2_500, movimentos: 5 });
  });

  it('a saída pelo custo médio zera quantidade e valor juntos: a regra do resto não a alcança', async () => {
    await ajustar({ productRef: 'tudo', kind: 'INBOUND', qtyDelta: 3, valueCents: 1_000, sourceId: 'aj-t1' });
    await ajustar({ productRef: 'tudo', kind: 'ADJUSTMENT', qtyDelta: -3, sourceId: 'aj-t2' });
    expect(await saldo('tudo')).toEqual({ qty: 0, cents: 0, movimentos: 2 });
  });
});

describe('applyAdjustmentInTx vive na transação de quem chama', () => {
  it('a recusa de uma linha desfaz as anteriores, inclusive o item que elas criaram', async () => {
    const tx = prisma.$transaction(async (t) => {
      await estoque().applyAdjustmentInTx(scope(), t, { productRef: 'doc-a', kind: 'INBOUND', qtyDelta: 5, valueCents: 500, sourceId: 'doc', occurredAt: DIA });
      await estoque().applyAdjustmentInTx(scope(), t, { productRef: 'doc-b', kind: 'ADJUSTMENT', qtyDelta: -1, sourceId: 'doc', occurredAt: DIA });
    });
    await expect(tx).rejects.toMatchObject({ errorCode: 'ADJUSTMENT_NEEDS_STOCK', shortage: { productRef: 'doc-b', missingQty: 1 } });
    expect(await prisma.inventoryItem.count({ where: { productRef: { in: ['doc-a', 'doc-b'] } } })).toBe(0);
    expect(await prisma.stockMovement.count({ where: { sourceId: 'doc' } })).toBe(0);
  });

  it('não abre transação própria', async () => {
    const abre = jest.spyOn(InventoryRepository.prototype, 'runTransaction');
    await ajustar({ productRef: 'tx', kind: 'INBOUND', qtyDelta: 1, valueCents: 100, sourceId: 'aj-tx' });
    expect(abre).not.toHaveBeenCalled();
    abre.mockRestore();
  });

  it('repetir a mesma linha devolve o valor já gravado sem segundo movimento; outra quantidade na mesma chave é 409', async () => {
    const linha = { productRef: 'rep', kind: 'INBOUND', qtyDelta: 2, valueCents: 500, sourceId: 'aj-rep' } as const;
    await ajustar(linha);
    await expect(ajustar(linha)).resolves.toEqual({ valueCents: 500 });
    await expect(ajustar({ ...linha, qtyDelta: 3 })).rejects.toMatchObject({ statusCode: 409, errorCode: 'ADJUSTMENT_KEY_REUSED' });
    expect(await saldo('rep')).toEqual({ qty: 2, cents: 500, movimentos: 1 });
  });
});

describe('baixas simultâneas do mesmo item', () => {
  it('sobra quantidade e falta valor: de 10 baixas de 1 un. / 3000 em 10 un. / 9000, só 3 passam e o valor para em zero', async () => {
    await comprar('corrida-valor', 'compra-cv', 10, 9_000);
    const item = await prisma.inventoryItem.findFirstOrThrow({ where: { userId: donoId, unitId: UNIT, productRef: 'corrida-valor' } });
    const repo = new InventoryRepository();
    const ganhas = await Promise.all(Array.from({ length: 10 }, () => repo.decrementCoveringValue(scope(), item.id, 1, 3_000)));
    expect(ganhas.filter((n) => n === 1)).toHaveLength(3);
    const depois = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(depois).toMatchObject({ qtyOnHand: 7, totalValueCents: 0n });
  });

  it('dois estornos que juntos passam do valor: no máximo um grava, e o outro, repetido, recebe 409 REVERSAL_NEEDS_VALUE', async () => {
    await comprar('corrida-tx', 'compra-ct', 10, 9_000);
    const estornar = (sourceId: string) => ajustar({ productRef: 'corrida-tx', kind: 'REVERSAL', qtyDelta: -2, valueCents: 6_000, sourceId });
    const juntos = await Promise.allSettled([estornar('ct-1'), estornar('ct-2')]);
    expect(juntos.filter((r) => r.status === 'fulfilled').length).toBeLessThanOrEqual(1);
    // A perdedora pode ter caído no lock do SQLite antes de chegar à baixa: repetir as duas dá o desfecho final.
    const repetidos = await Promise.allSettled([await estornar('ct-1').catch((e) => e), await estornar('ct-2').catch((e) => e)]);
    expect(repetidos.map((r) => (r as PromiseFulfilledResult<unknown>).value)).toEqual(
      expect.arrayContaining([{ valueCents: 6_000 }, expect.objectContaining({ errorCode: 'REVERSAL_NEEDS_VALUE' })]),
    );
    expect(await saldo('corrida-tx')).toMatchObject({ qty: 8, cents: 3_000 });
  });
});
