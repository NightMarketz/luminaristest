/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-6: a carga inicial só passa para produto de venda sem físico e sem entrada viva no subrazão. Um
 * produto recusado recusa o documento inteiro.
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { makeApp, pushTestSchema } from '@test/helpers';
import { abrirSalao, entreOPreChequeEATransacao, type Salao } from '@test/helpers/stockAdjustment';

let s: Salao;
const app = makeApp();
beforeAll(async () => {
  pushTestSchema();
  s = await abrirSalao(app, 'aj-carga');
}, 120_000);
afterAll(() => prisma.$disconnect());

it('critério 9: produto com 10 no físico recusa com HAS_PHYSICAL_STOCK, o físico fica 10 e o produto válido também não entra', async () => {
  const [comFisico, valido] = [await s.produto('Com físico'), await s.produto('Válido')];
  await s.entradaManual(comFisico, 10);
  const antes = await s.ajustes();
  const erro = await s.ajustar(s.corpo('OPENING', [[valido, 5, 100], [comFisico, 10, 100]])).catch((e) => e);
  expect(erro).toMatchObject({ statusCode: 400, errorCode: 'OPENING_NOT_ALLOWED', details: { products: [{ productRef: comFisico, name: 'Com físico', reason: 'HAS_PHYSICAL_STOCK' }] } });
  expect(erro.message).toMatch(/dar valor ao que já existe.*Com físico/);
  expect(await s.fisico(comFisico)).toBe(10);
  expect(await s.valorado(comFisico)).toBeNull();
  expect(await s.valorado(valido)).toBeNull();
  expect(await s.ajustes()).toBe(antes);
});

const DIA = new Date('2026-10-15T00:00:00Z');
const TEM_ENTRADA = { statusCode: 400, errorCode: 'OPENING_NOT_ALLOWED', details: { products: [{ reason: 'HAS_STOCK_MOVEMENT' }] } };
/** Compra pelo Contas a Pagar, como o título de estoque a grava no subrazão, com o físico dela. */
const comprar = async (p: string, qty: number, cents: number) => {
  await getFactory().getInventoryService().receiveStock(s.scope(), { productRef: p, qty, totalValueCents: cents, occurredAt: DIA, sourceType: 'inventory.inbound', sourceId: `titulo-${p}` });
  await s.entradaManual(p, qty);
};
/** O que o estorno do ajuste grava no subrazão (EV-10, PR-3): o `REVERSAL` da mesma origem, ao valor original. */
const estornarNoSubrazao = (ajusteId: string, p: string, qty: number, cents: number) =>
  prisma.$transaction((tx) =>
    getFactory().getInventoryService().applyAdjustmentInTx(s.scope(), tx, { productRef: p, qtyDelta: -qty, valueCents: cents, kind: 'REVERSAL', sourceId: `${ajusteId}:reversal`, occurredAt: DIA }),
  );

it('produto comprado e todo vendido: saldo zero não basta, a compra é entrada viva e a carga recusa', async () => {
  const p = await s.produto('Esgotado');
  await comprar(p, 3, 900);
  await s.vender(p, 3);
  expect([await s.fisico(p), (await s.valorado(p))?.qty, (await s.valorado(p))?.cents]).toEqual([0, 0, 0]);
  await expect(s.ajustar(s.corpo('OPENING', [[p, 2, 500]]))).rejects.toMatchObject(TEM_ENTRADA);
});

it('carga estornada pode ser refeita com o valor certo; a refeita e vendida volta a recusar', async () => {
  const p = await s.produto('Carga errada');
  const errada = await s.ajustar(s.corpo('OPENING', [[p, 2, 500]]));
  await estornarNoSubrazao(errada.id, p, 2, 1_000);
  await zerarFisico(p);
  await s.ajustar(s.corpo('OPENING', [[p, 2, 700]]));
  expect(await s.valorado(p)).toEqual({ qty: 2, cents: 1_400, movimentos: 3 });
  await zerarFisico(p);
  await s.entradaManual(p, 2);
  await s.vender(p, 2);
  await expect(s.ajustar(s.corpo('OPENING', [[p, 1, 100]]))).rejects.toMatchObject(TEM_ENTRADA);
}, 30_000);

it('devolução de venda não é entrada: carga vendida, devolvida e estornada pode ser refeita', async () => {
  const p = await s.produto('Devolvida');
  const carga = await s.ajustar(s.corpo('OPENING', [[p, 2, 500]]));
  await zerarFisico(p);
  await s.entradaManual(p, 2);
  const saleId = await s.vender(p, 2);
  await getFactory().getInventoryService().reverseStockForSale(s.scope(), { saleId, reversalEventId: `${saleId}:devolucao`, reversalDate: DIA });
  expect(await s.valorado(p)).toMatchObject({ qty: 2, cents: 1_000 });
  await estornarNoSubrazao(carga.id, p, 2, 1_000);
  await zerarFisico(p);
  await s.ajustar(s.corpo('OPENING', [[p, 2, 700]]));
  expect(await s.valorado(p)).toMatchObject({ qty: 2, cents: 1_400 });
}, 30_000);

it('carga estornada não esconde a compra que veio depois', async () => {
  const p = await s.produto('Duas origens');
  const carga = await s.ajustar(s.corpo('OPENING', [[p, 2, 500]]));
  await estornarNoSubrazao(carga.id, p, 2, 1_000);
  await zerarFisico(p);
  await comprar(p, 2, 600);
  await s.vender(p, 2);
  expect(await s.valorado(p)).toMatchObject({ qty: 0, cents: 0 });
  await expect(s.ajustar(s.corpo('OPENING', [[p, 1, 100]]))).rejects.toMatchObject(TEM_ENTRADA);
}, 30_000);

const zerarFisico = (p: string) =>
  prisma.dynamicTableData.updateMany({ where: { dynamicTableId: s.tabelas.productUnits, data: { path: '$.productId', equals: p } }, data: { data: { productId: p, unitId: s.unitId, stock: 0 } } });

it('segunda carga do mesmo produto, com outra chave, recusa com HAS_STOCK_MOVEMENT', async () => {
  const p = await s.produto('Segunda carga');
  await s.ajustar(s.corpo('OPENING', [[p, 2, 500]]));
  // O físico zera por fora; a entrada da primeira carga continua viva.
  await zerarFisico(p);
  await expect(s.ajustar(s.corpo('OPENING', [[p, 2, 500]]))).rejects.toMatchObject(TEM_ENTRADA);
  expect(await s.valorado(p)).toEqual({ qty: 2, cents: 1_000, movimentos: 1 });
});

it('duas cargas do mesmo produto ao mesmo tempo, com chaves diferentes: entra uma só', async () => {
  const p = await s.produto('Corrida');
  const rs = await Promise.allSettled([s.ajustar(s.corpo('OPENING', [[p, 2, 500]])), s.ajustar(s.corpo('OPENING', [[p, 2, 500]]))]);
  expect(rs.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  expect(rs.find((r) => r.status === 'rejected')).toMatchObject({ reason: { errorCode: 'OPENING_NOT_ALLOWED' } });
  expect(await s.valorado(p)).toEqual({ qty: 2, cents: 1_000, movimentos: 1 });
});

it('entrada manual que chega depois do pré-cheque: a transação relê o físico e recusa, sem deixar intenção', async () => {
  const p = await s.produto('Chegou antes');
  const antes = await s.ajustes();
  entreOPreChequeEATransacao(() => s.entradaManual(p, 10));
  await expect(s.ajustar(s.corpo('OPENING', [[p, 10, 100]]))).rejects.toMatchObject({ errorCode: 'OPENING_NOT_ALLOWED', details: { products: [{ reason: 'HAS_PHYSICAL_STOCK' }] } });
  expect(await s.fisico(p)).toBe(10);
  expect(await s.valorado(p)).toBeNull();
  expect(await s.ajustes()).toBe(antes);
});

it('produto de uso interno recusa com NOT_A_SALE_PRODUCT nos dois tipos; Both e sem tipo passam', async () => {
  const interno = await s.produto('Toalha', 'Internal Use');
  for (const kind of ['OPENING', 'VALUATION'] as const) {
    await expect(s.ajustar(s.corpo(kind, [[interno, 1, 100]]))).rejects.toMatchObject({ statusCode: 400, errorCode: 'NOT_A_SALE_PRODUCT', details: { products: [{ productRef: interno, name: 'Toalha' }] } });
  }
  const [ambos, semTipo] = [await s.produto('Ambos', 'Both'), await s.produto('Sem tipo')];
  // O preset exige o tipo; linha antiga ou de outro preset pode não ter.
  await prisma.dynamicTableData.update({ where: { id: semTipo }, data: { data: { name: 'Sem tipo' } } });
  await s.ajustar(s.corpo('OPENING', [[ambos, 1, 100], [semTipo, 1, 100]]));
  expect(await s.valorado(ambos)).toMatchObject({ qty: 1 });
  expect(await s.valorado(semTipo)).toMatchObject({ qty: 1 });
});

it('produto de outro dono recusa sem dizer o nome dele', async () => {
  const outro = await abrirSalao(app, 'aj-carga-outro');
  const alheio = await outro.produto('Segredo do outro');
  const erro = await s.ajustar(s.corpo('OPENING', [[alheio, 1, 100]])).catch((e) => e);
  expect(erro).toMatchObject({ statusCode: 400, errorCode: 'PRODUCT_UNIT_MISSING' });
  expect(JSON.stringify([erro.message, erro.details])).not.toContain('Segredo');
}, 60_000);
