/**
 * L-20261222-144336-fb39 (dono, 25/12/2026: "Não lançar") — a pendência de custo de venda que não está mais
 * finalizada é encerrada no rescan sem lançamento e sem baixa. Estoque, pendência e venda reais (SQLite).
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, seedUnit, seedUser } from '@test/helpers';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import { ReconcilePendingRepository } from '@/features/accounting/repositories/ReconcilePendingRepository';

const UNIT = 'unit-cogs-cancelada';
const DIA = '2026-06-15T12:00:00.000Z';
let donoId: string;
let tabelaId: string;
let itensId: string;

const scope = () => resolveAccountingScopeInternal({ userId: donoId }, UNIT);
const estoque = () => getFactory().getInventoryService();

/** Venda no estado pedido, item de estoque com 10 un. / R$ 50,00 e a pendência de custo dela. */
async function cenario(status: string, { baixada }: { baixada: boolean }) {
  const venda = await prisma.dynamicTableData.create({
    data: { dynamicTableId: tabelaId, data: { unitId: UNIT, status, date: DIA, currency: 'BRL', totalAmount: 100 } },
  });
  const productRef = `p-${venda.id}`;
  await prisma.dynamicTableData.create({ data: { dynamicTableId: itensId, data: { saleId: venda.id, type: 'Product', productId: productRef, quantity: 2, unitPrice: 50 } } });
  await prisma.$transaction((tx) =>
    estoque().applyAdjustmentInTx(scope(), tx, { productRef, description: 'Shampoo', kind: 'INBOUND', qtyDelta: 10, valueCents: 5_000, sourceId: `aj-${venda.id}`, occurredAt: new Date(DIA) }),
  );
  // Baixa gravada sem lançamento: o 1º commit passou e o lançamento falhou.
  if (baixada) await estoque().recordSaleCogs(scope(), { saleId: venda.id, unitId: UNIT, occurredAt: new Date(DIA), lines: [{ productRef, qty: 2 }] });
  await new ReconcilePendingRepository().upsertPending(scope(), { sourceType: 'sale.cogs', sourceId: venda.id, reasonCode: 'FAILED', reasonDetail: 'x' });
  return { saleId: venda.id, productRef };
}

const rescan = () => getFactory().getReconcilePendingService().rescan(scope(), { unitId: UNIT });
const saldo = async (productRef: string) => {
  const i = await prisma.inventoryItem.findFirstOrThrow({ where: { userId: donoId, unitId: UNIT, productRef } });
  return [i.qtyOnHand, i.totalValueCents];
};
const pendencia = (sourceId: string) => prisma.reconcilePendingItem.findFirstOrThrow({ where: { userId: donoId, sourceType: 'sale.cogs', sourceId } });
const lancamentos = (sourceId: string) => prisma.journalEntry.count({ where: { userId: donoId, sourceType: 'sale.cogs', sourceId } });

beforeAll(async () => {
  pushTestSchema();
  donoId = (await seedUser({ username: 'dono-cogs-cancelada' })).id;
  await seedUnit({ userId: donoId, id: UNIT });
  const tabela = async (name: string, internalName: string) =>
    (await prisma.dynamicTable.create({ data: { userId: donoId, name, internalName, category: 'finance', schema: { fields: [] } } })).id;
  tabelaId = await tabela('Vendas', 'sales');
  itensId = await tabela('Itens', 'saleItems');
}, 60_000);

afterAll(() => prisma.$disconnect());

describe.each(['Cancelled', 'Returned'])('venda %s com custo pendente', (status) => {
  it('sem baixa: encerra com o motivo, sem lançamento e sem mexer no estoque', async () => {
    const { saleId, productRef } = await cenario(status, { baixada: false });
    expect(await rescan()).toMatchObject({ resolved: 1, stillPending: 0 });
    expect(await saldo(productRef)).toEqual([10, 5_000n]);
    expect(await lancamentos(saleId)).toBe(0);
    const p = await pendencia(saleId);
    expect(p.resolvedAt).not.toBeNull();
    expect(p.reasonDetail).toBe('Venda cancelada ou devolvida: custo não lançado.');
  });

  it('com baixa sem lançamento: a quantidade e o valor voltam, uma vez só', async () => {
    const { saleId, productRef } = await cenario(status, { baixada: true });
    expect(await saldo(productRef)).toEqual([8, 4_000n]);
    expect(await rescan()).toMatchObject({ resolved: 1, stillPending: 0 });
    expect(await saldo(productRef)).toEqual([10, 5_000n]);
    expect(await lancamentos(saleId)).toBe(0);
    // Mesma pendência reaberta: o segundo encerramento não credita de novo.
    await prisma.reconcilePendingItem.updateMany({ where: { sourceId: saleId }, data: { resolvedAt: null } });
    expect(await rescan()).toMatchObject({ resolved: 1 });
    expect(await saldo(productRef)).toEqual([10, 5_000n]);
    // O estorno do cancelamento/devolução (BRIEF E1-DEVOLUCAO-PRODUTO) usa a mesma chave: não devolve de novo.
    await estoque().reverseStockForSale(scope(), { saleId, reversalEventId: `sale.reversed:${saleId}`, reversalDate: new Date(DIA) });
    expect(await saldo(productRef)).toEqual([10, 5_000n]);
  });
});

it('controle: venda finalizada continua baixando o estoque no rescan', async () => {
  const { productRef } = await cenario('Finalized', { baixada: false });
  await rescan(); // o razão deste cenário não tem plano de contas: a pendência segue aberta, mas a baixa é tentada
  expect(await saldo(productRef)).toEqual([8, 4_000n]);
});

it('custo já lançado de venda cancelada: a pendência fecha e o estoque fica como está', async () => {
  const { saleId, productRef } = await cenario('Cancelled', { baixada: true });
  await prisma.journalEntry.create({ data: { userId: donoId, unitId: UNIT, date: new Date(DIA), description: 'CMV', sourceType: 'sale.cogs', sourceId: saleId } });
  expect(await rescan()).toMatchObject({ resolved: expect.any(Number) });
  expect((await pendencia(saleId)).resolvedAt).not.toBeNull();
  expect(await saldo(productRef)).toEqual([8, 4_000n]);
});
