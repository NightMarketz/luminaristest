/** BE-INCR-ESTOQUE-COM-VALOR EV-25, critério 22: a planilha de estoque inicial vira UM ajuste de carga inicial. */
import prisma from '@/lib/prisma';
import { pushTestSchema } from '@test/helpers';
import { abrirLoja, type Loja } from './stockImportFixtures';

let s: Loja;
beforeAll(async () => {
  pushTestSchema();
  s = await abrirLoja('estoque-planilha');
}, 120_000);
afterAll(() => prisma.$disconnect());

it('critério 22: 2 produtos sem físico, um sku desconhecido e um com 4 no físico; confirmar cria um OPENING de R$ 160,00, uma vez', async () => {
  const [shampoo, creme, comFisico] = [await s.comSku('SH-300'), await s.comSku('CR-200'), await s.comSku('OL-100')];
  await s.entradaManual(comFisico, 4);

  const job = await s.previa(['SH-300;10;12,00', 'CR-200;5;8,00', 'NAO-EXISTE;1;1,00', 'OL-100;4;9,90']);
  expect(job).toMatchObject({
    kind: 'IMPORT_STOCK', status: 'VALIDATED', totalRows: 4, validRows: 2, invalidRows: 2, toCreate: 2, committedRows: 0,
    stock: { date: '2026-10-15', totalCents: 16_000, adjustmentId: null, adjustmentStatus: null, blockedReason: null },
  });
  const linhas = await s.linhasDoJob(job.id);
  expect(linhas.map((l) => [l.rowNumber, l.status, l.errors.map((e) => [e.field, e.code])])).toEqual([
    [2, 'VALID', []],
    [3, 'VALID', []],
    [4, 'INVALID', [['sku_ou_codigo', 'PRODUCT_NOT_FOUND']]],
    [5, 'INVALID', [['sku_ou_codigo', 'HAS_PHYSICAL_STOCK']]],
  ]);
  expect(linhas[3].errors[0].message).toMatch(/dar valor ao que já existe/);
  expect(await s.ajustes()).toBe(0);

  const confirmado = await s.confirmar(job.id);
  expect([confirmado.status, confirmado.body.data]).toMatchObject([
    200, { status: 'PARTIAL', committedRows: 2, remaining: 0, stock: { totalCents: 16_000, adjustmentStatus: 'APPLIED', blockedReason: null } },
  ]);
  const [ajuste, ...outros] = await s.ajustesDoJob(job.id);
  expect(outros).toEqual([]);
  expect(ajuste).toMatchObject({ id: confirmado.body.data.stock.adjustmentId, kind: 'OPENING', status: 'APPLIED', occurredOn: '2026-10-15', valueCents: 16_000n });
  expect(ajuste.lines.map((l) => [l.productRef, l.qtyDelta, l.valueCents]).sort()).toEqual([[shampoo, 10, 12_000n], [creme, 5, 4_000n]].sort());
  expect(await s.valorado(shampoo)).toEqual({ qty: 10, cents: 12_000, movimentos: 1 });
  expect([await s.fisico(shampoo), await s.fisico(creme), await s.fisico(comFisico)]).toEqual([10, 5, 4]);
  const [pernas] = await s.lancamentos('inventory.adjustment', ajuste.id);
  expect(pernas.reduce((t, [, debito]) => t + Number(debito), 0)).toBe(16_000);
  expect(await s.saldo('1.1.3.01')).toBe(16_000);

  const deNovo = await s.confirmar(job.id);
  expect([deNovo.status, deNovo.body.data]).toEqual([200, confirmado.body.data]);
  expect(await s.ajustes()).toBe(1);
  expect(await s.fisico(shampoo)).toBe(10);
}, 60_000);
