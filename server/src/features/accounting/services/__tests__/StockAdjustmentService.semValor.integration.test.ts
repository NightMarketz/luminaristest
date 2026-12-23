/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-7: "sem valor" = físico + vendido sem custo − valorado, e o ajuste `VALUATION` valora no
 * máximo essa quantidade, sem mexer no físico. Vendas pela API real (critérios 4, 5, 6 e a parte de leitura do 8).
 */
import { randomUUID } from 'crypto';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { makeApp, pushTestSchema } from '@test/helpers';
import { abrirSalao, entreOPreChequeEATransacao, type Salao } from '@test/helpers/stockAdjustment';
import { ReconcilePendingRepository } from '@/features/accounting/repositories/ReconcilePendingRepository';
import { retryOneReconcilePendingItem } from '@/jobs/accountingSyncReconcile.job';

let s: Salao;
const app = makeApp();
const pendente = (saleId: string, salao = s) =>
  new ReconcilePendingRepository().upsertPending(salao.scope(), { sourceType: 'sale.cogs', sourceId: saleId, reasonCode: 'STOCK_NOT_VALUED', reasonDetail: 'sem valor' });
/** Venda finalizada cujo CMV não achou valor: o que o reconcile encontra e registra. */
const venderSemCusto = async (productId: string, qty: number) => {
  const saleId = await s.vender(productId, qty);
  expect(await prisma.stockMovement.count({ where: { sourceId: saleId } })).toBe(0);
  await pendente(saleId);
  return saleId;
};
const semValor = async (productRef: string, salao = s) =>
  (await getFactory().getStockAdjustmentService().listUnvalued(salao.scope())).find((i) => i.productRef === productRef) ?? null;

beforeAll(async () => {
  pushTestSchema();
  s = await abrirSalao(app, 'aj-sem-valor');
}, 120_000);
afterAll(() => prisma.$disconnect());

it('critério 4: 10 por ajuste manual e 2 vendidas sem custo listam 10; valorar as 10 não mexe no físico e a venda custeia R$ 24,00', async () => {
  const p = await s.produto('Shampoo');
  await s.entradaManual(p, 10);
  const saleId = await venderSemCusto(p, 2);
  expect(await semValor(p)).toEqual({ productRef: p, physicalQty: 8, soldWithoutCostQty: 2, valuedQty: 0, unvaluedQty: 10 });

  const r = await s.ajustar(s.corpo('VALUATION', [[p, 10, 1_200]]));
  expect(r).toMatchObject({ kind: 'VALUATION', valueCents: 12_000 });
  expect(await s.fisico(p)).toBe(8);
  expect(await s.valorado(p)).toMatchObject({ qty: 10, cents: 12_000 });
  // A mesma chamada retomar a venda é o EV-14 (PR-3); aqui o caminho que já existe prova que o valor basta para o custo.
  await expect(retryOneReconcilePendingItem(s.scope(), { sourceType: 'sale.cogs', sourceId: saleId })).resolves.toMatchObject({ outcome: 'resolved' });
  expect(await s.lancamentos('sale.cogs', saleId)).toHaveLength(1);
  expect(await s.valorado(p)).toMatchObject({ qty: 8, cents: 9_600 });
  expect(await semValor(p)).toBeNull();
});

it('critério 5: esgotado (físico 0) com 3 vendidas sem custo aparece com 3 e pode ser valorado', async () => {
  const p = await s.produto('Esgotado');
  await s.entradaManual(p, 3);
  await venderSemCusto(p, 3);
  expect(await semValor(p)).toEqual({ productRef: p, physicalQty: 0, soldWithoutCostQty: 3, valuedQty: 0, unvaluedQty: 3 });
  // Carga inicial não: o vendido já consumiu unidades que ela não veria.
  await expect(s.ajustar(s.corpo('OPENING', [[p, 3, 500]]))).rejects.toMatchObject({ errorCode: 'OPENING_NOT_ALLOWED', details: { products: [{ productRef: p, reason: 'HAS_SALES_WITHOUT_COST' }] } });
  await s.ajustar(s.corpo('VALUATION', [[p, 3, 500]]));
  expect(await s.valorado(p)).toMatchObject({ qty: 3, cents: 1_500 });
});

it('critério 6: venda que já baixou o subrazão e parou no lançamento não conta; VALUATION de 2 é 400 NOTHING_TO_VALUE', async () => {
  const p = await s.produto('Mês fechado');
  await s.entradaManual(p, 10);
  await s.ajustar(s.corpo('VALUATION', [[p, 10, 1_200]]));
  const saleId = await s.linha('sales', { unitId: s.unitId, date: '2026-10-19', status: 'Draft', simpleCustomer: true, simpleCustomerName: 'Bia' });
  await s.linha('saleItems', { saleId, type: 'Product', productId: p, description: 'item', quantity: 2, unitPrice: 50 });
  await getFactory().getInventoryService().recordSaleCogs(s.scope(), { saleId, unitId: s.unitId, occurredAt: new Date('2026-10-19T12:00:00Z'), lines: [{ productRef: p, qty: 2 }] });
  const row = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: saleId } });
  await prisma.dynamicTableData.update({ where: { id: saleId }, data: { data: { ...(row.data as object), status: 'Finalized' } } });
  await prisma.dynamicTableData.updateMany({ where: { dynamicTableId: s.tabelas.productUnits, data: { path: '$.productId', equals: p } }, data: { data: { productId: p, unitId: s.unitId, stock: 8 } } });
  await pendente(saleId);

  expect(await semValor(p)).toBeNull();
  await expect(s.ajustar(s.corpo('VALUATION', [[p, 2, 1_200]]))).rejects.toMatchObject({ statusCode: 400, errorCode: 'NOTHING_TO_VALUE', details: { products: [{ productRef: p, unvaluedQty: 0 }] } });
  expect(await s.valorado(p)).toMatchObject({ qty: 8, cents: 9_600 });
});

it('acima do que há sem valor: 400 NOTHING_TO_VALUE com a quantidade, e o produto válido do mesmo pedido não entra', async () => {
  const [p, ok] = [await s.produto('Passou'), await s.produto('Cabe')];
  await s.entradaManual(p, 4);
  await s.entradaManual(ok, 1);
  const antes = await s.ajustes();
  await expect(s.ajustar(s.corpo('VALUATION', [[ok, 1, 100], [p, 5, 100]]))).rejects.toMatchObject({ errorCode: 'NOTHING_TO_VALUE', details: { products: [{ productRef: p, unvaluedQty: 4 }] } });
  expect(await s.valorado(ok)).toBeNull();
  expect(await s.ajustes()).toBe(antes);
});

it('dois pedidos simultâneos para as mesmas 10 unidades valoram uma vez só', async () => {
  const p = await s.produto('Dois pedidos');
  await s.entradaManual(p, 10);
  const rs = await Promise.allSettled([1, 2].map(() => s.ajustar(s.corpo('VALUATION', [[p, 10, 1_000]]))));
  expect(rs.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  expect(rs.find((r) => r.status === 'rejected')).toMatchObject({ reason: { errorCode: 'NOTHING_TO_VALUE' } });
  expect(await s.valorado(p)).toEqual({ qty: 10, cents: 10_000, movimentos: 1 });
});

it('pendência resolvida depois do pré-cheque: a transação relê as vendas e não valora a unidade que saiu da conta', async () => {
  const p = await s.produto('Mudou no meio');
  await s.entradaManual(p, 5);
  const venda = await venderSemCusto(p, 2);
  entreOPreChequeEATransacao(() => new ReconcilePendingRepository().resolvePending(s.scope(), 'sale.cogs', venda));
  await expect(s.ajustar(s.corpo('VALUATION', [[p, 5, 100]]))).rejects.toMatchObject({ errorCode: 'NOTHING_TO_VALUE', details: { products: [{ productRef: p, unvaluedQty: 3 }] } });
  expect(await s.valorado(p)).toBeNull();
});

it('venda devolvida, pendência resolvida, venda de outra unidade e insumo não entram na conta', async () => {
  const p = await s.produto('Devolvido');
  await s.entradaManual(p, 5);
  const devolvida = await venderSemCusto(p, 2);
  await s.devolver(devolvida);
  await pendente(devolvida);
  expect(await semValor(p)).toMatchObject({ physicalQty: 5, soldWithoutCostQty: 0, unvaluedQty: 5 });

  const resolvida = await venderSemCusto(p, 1);
  await new ReconcilePendingRepository().resolvePending(s.scope(), 'sale.cogs', resolvida);
  expect(await semValor(p)).toMatchObject({ physicalQty: 4, soldWithoutCostQty: 0 });

  const outraUnidade = await venderSemCusto(p, 1);
  const row = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: outraUnidade } });
  await prisma.dynamicTableData.update({ where: { id: outraUnidade }, data: { data: { ...(row.data as object), unitId: 'outra' } } });
  expect(await semValor(p)).toMatchObject({ soldWithoutCostQty: 0 });

  const interno = await s.produto('Toalha', 'Internal Use');
  await s.entradaManual(interno, 5);
  expect(await semValor(interno)).toBeNull();
});

it('volume: 1.000 pendências de sale.cogs respondem em até 2 s, com a conta certa', async () => {
  const cheio = await abrirSalao(app, 'aj-volume');
  const p = await cheio.produto('Volume');
  const ids = Array.from({ length: 1_000 }, () => randomUUID());
  await prisma.dynamicTableData.createMany({ data: ids.map((id) => ({ id, dynamicTableId: cheio.tabelas.sales!, data: { unitId: cheio.unitId, status: 'Finalized', date: '2026-10-19' } })) });
  await prisma.dynamicTableData.createMany({ data: ids.flatMap((saleId) => [1, 2].map((quantity) => ({ dynamicTableId: cheio.tabelas.saleItems!, data: { saleId, type: 'Product', productId: p, quantity } }))) });
  await prisma.reconcilePendingItem.createMany({ data: ids.map((sourceId) => ({ userId: cheio.user.id, unitId: cheio.unitId, sourceType: 'sale.cogs', sourceId, reasonCode: 'STOCK_NOT_VALUED', reasonDetail: 'sem valor' })) });
  const inicio = Date.now();
  expect(await semValor(p, cheio)).toMatchObject({ soldWithoutCostQty: 3_000, unvaluedQty: 3_000 });
  const ms = Date.now() - inicio;
  expect(ms).toBeLessThan(2_000);
  console.info(`listUnvalued com 1.000 pendências: ${ms} ms`);
}, 120_000);
