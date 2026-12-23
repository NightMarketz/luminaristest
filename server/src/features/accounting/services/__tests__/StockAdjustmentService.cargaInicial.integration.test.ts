/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-6: a carga inicial só passa para produto de venda sem físico e sem movimento valorado. Um
 * produto recusado recusa o documento inteiro.
 */
import prisma from '@/lib/prisma';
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

it('segunda carga do mesmo produto, com outra chave, recusa com HAS_STOCK_MOVEMENT', async () => {
  const p = await s.produto('Segunda carga');
  await s.ajustar(s.corpo('OPENING', [[p, 2, 500]]));
  // O físico volta a zero por venda ou perda; o movimento valorado continua lá.
  await prisma.dynamicTableData.updateMany({ where: { dynamicTableId: s.tabelas.productUnits, data: { path: '$.productId', equals: p } }, data: { data: { productId: p, unitId: s.unitId, stock: 0 } } });
  await expect(s.ajustar(s.corpo('OPENING', [[p, 2, 500]]))).rejects.toMatchObject({ errorCode: 'OPENING_NOT_ALLOWED', details: { products: [{ reason: 'HAS_STOCK_MOVEMENT' }] } });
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
