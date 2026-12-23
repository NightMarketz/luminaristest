/**
 * BE-INCR-ESTOQUE-COM-VALOR, EV-3 — a venda com produto sem valor deixa pendência com motivo próprio e o nome dos
 * produtos. InventoryService e tabela de pendências reais (SQLite); só o razão (`sync`) é de mentira.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, seedUnit, seedUser } from '@test/helpers';
import { getFactory } from '@/lib/factory';
import { AccountingPeriodNotOpenError } from '@/lib/errors';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { reconcileSaleCogs, type SaleCogsReconcileDeps } from '@/jobs/accountingSyncReconcile.job';
import { ReconcilePendingRepository } from '@/features/accounting/repositories/ReconcilePendingRepository';

const UNIT = 'unit-cmv-sem-valor';
const DIA = '2026-06-15T12:00:00.000Z';
let donoId: string;

const scope = () => resolveAccountingScopeInternal({ userId: donoId }, UNIT);
const estoque = () => getFactory().getInventoryService();
const carregar = (productRef: string, description: string, qty: number, valueCents: number, sourceId: string) =>
  prisma.$transaction((tx) =>
    estoque().applyAdjustmentInTx(scope(), tx, { productRef, description, kind: 'INBOUND', qtyDelta: qty, valueCents, sourceId, occurredAt: new Date(DIA) }),
  );
const pendencia = (saleId: string) => prisma.reconcilePendingItem.findFirst({ where: { userId: donoId, unitId: UNIT, sourceType: 'sale.cogs', sourceId: saleId } });
const movimentosDe = (saleId: string) => prisma.stockMovement.count({ where: { sourceType: 'sale.cogs', sourceId: saleId } });

function passar(saleId: string, productLines: Array<{ productRef: string; qty: number }>, sync: SaleCogsReconcileDeps['sync']) {
  const repo = new ReconcilePendingRepository();
  return reconcileSaleCogs({
    listCogsSales: async () => [{ ownerUserId: donoId, saleId, unitId: UNIT, currency: 'BRL', occurredAt: DIA, productLines }],
    hasExistingEntry: async () => false,
    recordSaleCogs: (s, params) => estoque().recordSaleCogs(s, params),
    sync,
    reportPending: async ({ ownerUserId: _o, unitId: _u, ...item }) => void (await repo.upsertPending(scope(), item)),
  });
}
const lancou = (async () => ({ entryId: 'e1' })) as unknown as SaleCogsReconcileDeps['sync'];

beforeAll(async () => {
  pushTestSchema();
  donoId = (await seedUser({ username: 'dono-cmv' })).id;
  await seedUnit({ userId: donoId, id: UNIT });
  await carregar('com-valor', 'Condicionador', 10, 5_000, 'aj-1');
  await carregar('parcial', 'Shampoo 300ml', 1, 1_000, 'aj-2');
}, 60_000);

afterAll(() => prisma.$disconnect());

const LINHAS = [{ productRef: 'com-valor', qty: 2 }, { productRef: 'parcial', qty: 3 }, { productRef: 'nunca-valorado', qty: 1 }];

it('grava STOCK_NOT_VALUED com todos os produtos sem valor e não baixa nem o que tinha valor', async () => {
  const resumo = await passar('venda-1', LINHAS, lancou);
  expect(resumo).toMatchObject({ synced: 0, failed: 0, blocked: 1 });
  const p = await pendencia('venda-1');
  expect(p).toMatchObject({ reasonCode: 'STOCK_NOT_VALUED', resolvedAt: null });
  expect(p?.reasonDetail).toContain('Shampoo 300ml');
  expect(p?.reasonDetail).toContain('nunca-valorado');
  expect(p?.reasonDetail).not.toContain('Condicionador');
  expect(await movimentosDe('venda-1')).toBe(0);
  await expect(estoque().recordSaleCogs(scope(), { saleId: 'venda-1', unitId: UNIT, occurredAt: new Date(DIA), lines: LINHAS })).rejects.toMatchObject({
    statusCode: 400,
    errorCode: 'STOCK_NOT_VALUED',
    productRefs: ['parcial', 'nunca-valorado'],
  });
});

it('depois de valorar o que faltava, a mesma venda baixa uma vez só, também na repetição', async () => {
  await carregar('parcial', 'Shampoo 300ml', 2, 2_000, 'aj-3');
  await carregar('nunca-valorado', 'Máscara', 1, 700, 'aj-4');
  expect(await passar('venda-1', LINHAS, lancou)).toMatchObject({ synced: 1, failed: 0 });
  expect(await passar('venda-1', LINHAS, lancou)).toMatchObject({ synced: 1, failed: 0 });
  expect(await movimentosDe('venda-1')).toBe(3);
  const saldos = await prisma.inventoryItem.findMany({ where: { userId: donoId, unitId: UNIT }, orderBy: { productRef: 'asc' } });
  expect(saldos.map((i) => [i.productRef, i.qtyOnHand, i.totalValueCents])).toEqual([['com-valor', 8, 4_000n], ['nunca-valorado', 0, 0n], ['parcial', 0, 0n]]);
});

it('mês fechado vira ACCOUNTING_PERIOD_NOT_OPEN, não FAILED', async () => {
  const resumo = await passar('venda-2', [{ productRef: 'com-valor', qty: 1 }], async () => {
    throw new AccountingPeriodNotOpenError(2026, 6);
  });
  expect(resumo).toMatchObject({ synced: 0, failed: 0, blocked: 1 });
  expect(await pendencia('venda-2')).toMatchObject({ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN' });
});

it('erro sem código conhecido continua FAILED', async () => {
  const resumo = await passar('venda-3', [{ productRef: 'com-valor', qty: 1 }], async () => {
    throw new Error('banco fora do ar');
  });
  expect(resumo).toMatchObject({ synced: 0, failed: 1 });
  expect(await pendencia('venda-3')).toMatchObject({ reasonCode: 'FAILED', reasonDetail: 'banco fora do ar' });
});
