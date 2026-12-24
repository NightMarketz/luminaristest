/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-25: a prévia da carga inicial, que a planilha usa, diz de cada produto a mesma regra que o `create`
 * aplica ao documento. A prova é a comparação: o mesmo produto, sozinho numa carga, é recusado pelo mesmo motivo.
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { ReconcilePendingRepository } from '@/features/accounting/repositories/ReconcilePendingRepository';
import { makeApp, pushTestSchema } from '@test/helpers';
import { abrirSalao, DIA_AJUSTE, type Salao } from '@test/helpers/stockAdjustment';

let s: Salao;
const app = makeApp();
const servico = () => getFactory().getStockAdjustmentService();
beforeAll(async () => {
  pushTestSchema();
  s = await abrirSalao(app, 'aj-previa');
}, 120_000);
afterEach(() => s.periodo('OPEN'));
afterAll(() => prisma.$disconnect());

it('cada produto recebe a regra que o `create` aplicaria a ele, com o texto dela; o livre fica fora, e nada é gravado', async () => {
  const livre = await s.produto('Livre');
  const interno = await s.produto('Interno', 'Internal Use');
  const semLinha = await s.produto('Sem linha');
  await prisma.dynamicTableData.updateMany({
    where: { dynamicTableId: s.tabelas.productUnits, data: { path: '$.productId', equals: semLinha } }, data: { deletedAt: new Date() },
  });
  const comFisico = await s.produto('Com físico');
  await s.entradaManual(comFisico, 4);
  const carregado = await s.produto('Carregado');
  await s.ajustar(s.corpo('OPENING', [[carregado, 2, 500]]));
  const esgotado = await s.produto('Esgotado');
  await s.ajustar(s.corpo('OPENING', [[esgotado, 2, 500]]));
  await s.vender(esgotado, 2);
  const vendidoSemCusto = await s.produto('Vendido sem custo');
  await s.entradaManual(vendidoSemCusto, 1);
  // Venda cujo CMV não achou valor: a pendência que o reconcile registra.
  await new ReconcilePendingRepository().upsertPending(s.scope(), {
    sourceType: 'sale.cogs', sourceId: await s.vender(vendidoSemCusto, 1), reasonCode: 'STOCK_NOT_VALUED', reasonDetail: 'sem valor',
  });

  const produtos = [livre, interno, semLinha, comFisico, carregado, esgotado, vendidoSemCusto];
  const antes = await s.ajustes();
  const previa = new Map((await servico().findOpeningRefusals(s.scope(), produtos)).map((r) => [r.productRef, r]));
  expect(produtos.map((p) => previa.get(p)?.code ?? null)).toEqual([
    null, 'NOT_A_SALE_PRODUCT', 'PRODUCT_UNIT_MISSING', 'HAS_PHYSICAL_STOCK', 'HAS_PHYSICAL_STOCK', 'HAS_STOCK_MOVEMENT', 'HAS_SALES_WITHOUT_COST',
  ]);
  expect(previa.get(comFisico)?.text).toMatch(/dar valor ao que já existe/);
  expect(previa.get(carregado)?.text).toMatch(/estorne a carga/);

  for (const p of produtos.filter((id) => id !== livre)) {
    const erro = await s.ajustar(s.corpo('OPENING', [[p, 1, 100]])).catch((e) => e);
    const { reason } = erro.details.products[0];
    expect([p, reason ?? erro.errorCode]).toEqual([p, previa.get(p)?.code]);
  }
  expect(await s.ajustes()).toBe(antes);
}, 60_000);

it('mês fechado recusa antes dos produtos; quem não lança não vê a prévia', async () => {
  await s.periodo('SOFT_CLOSED');
  await expect(servico().assertOpeningAllowed(s.scope(), DIA_AJUSTE)).rejects.toMatchObject({ errorCode: 'ACCOUNTING_PERIOD_NOT_OPEN' });
  await s.periodo('OPEN');
  await expect(servico().assertOpeningAllowed(s.scope(), DIA_AJUSTE)).resolves.toBeUndefined();
  const leitor = { ...s.scope(), access: { capabilities: new Set(['accounting.read']) } } as never;
  await expect(servico().findOpeningRefusals(leitor, [])).rejects.toMatchObject({ statusCode: 403 });
});

it('acha o ajuste pela chave de quem o criou, só na unidade dele; chave sem ajuste fica fora', async () => {
  const corpo = s.corpo('OPENING', [[await s.produto('Pela chave'), 3, 250]]);
  const { id } = await s.ajustar(corpo);
  const achados = await servico().findByClientKeys(s.scope(), [corpo.clientKey, 'outra-chave']);
  expect([...achados]).toEqual([[corpo.clientKey, expect.objectContaining({ id, status: 'APPLIED', valueCents: 750 })]]);
  expect((await servico().findByClientKeys({ ...s.scope(), unitId: 'outra' }, [corpo.clientKey])).size).toBe(0);
});
