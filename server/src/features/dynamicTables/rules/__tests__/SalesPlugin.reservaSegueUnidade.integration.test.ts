/**
 * L-20261223-040740-e5d6: a reserva do item em rascunho segue a unidade da venda, seja trocando a unidade no
 * cabeçalho, seja movendo o item para o rascunho de outra unidade. Pela API real.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';

const app = makeApp();

type Actor = { id: string; username: string };
let user: Actor;
let unitId: string;
let filialId: string;
let tables: Record<'products' | 'productUnits' | 'stockMovements' | 'sales' | 'saleItems' | 'units', string>;
let seq = 0;

const post = (tableId: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(user)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user)).send({ data });
const del = (tableId: string, dataId: string) =>
  request(app).delete(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user));
const transition = (action: 'cancel' | 'return', saleId: string) =>
  request(app).post(`/api/sales/${action}`).set(authHeader(user)).send({ tableId: tables.sales, saleId });

/** Produto com `naMatriz` e `naFilial` unidades em estoque. */
async function newProduct(naMatriz = 10, naFilial = 10): Promise<string> {
  const product = await post(tables.products, { name: `Produto ${++seq}`, usageType: 'Sale' });
  expect(product.status).toBe(201);
  const productId = product.body.data.id as string;
  // A linha de estoque da Filial nasce com o produto (ProductAutoStockPlugin); a entrada é por unidade.
  for (const [unit, quantity] of [[unitId, naMatriz], [filialId, naFilial]] as const) {
    if (quantity === 0) continue;
    expect((await post(tables.stockMovements, { productId, unitId: unit, type: 'In', quantity, reason: 'Adjustment' })).status).toBe(201);
  }
  return productId;
}

async function newSale(unit: string = unitId): Promise<string> {
  const sale = await post(tables.sales, { unitId: unit, date: '2026-10-19', status: 'Draft', simpleCustomer: true, simpleCustomerName: 'Ana Souza' });
  expect(sale.status).toBe(201);
  return sale.body.data.id;
}

const itemData = (saleId: string, productId: string, quantity: number) =>
  ({ saleId, type: 'Product', productId, description: 'Item', quantity, unitPrice: 50 });

async function addItem(saleId: string, productId: string, quantity: number): Promise<string> {
  const item = await post(tables.saleItems, itemData(saleId, productId, quantity));
  expect(item.status).toBe(201);
  return item.body.data.id;
}

async function stockOf(productId: string, unit: string): Promise<{ stock: number; reserved: number }> {
  const rows = await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tables.productUnits, deletedAt: null } });
  const row = rows.find((r) => {
    const d = r.data as Record<string, unknown>;
    return d.productId === productId && d.unitId === unit;
  });
  if (!row) throw new Error(`productUnits sem linha para (${productId}, ${unit})`);
  const d = row.data as Record<string, unknown>;
  return { stock: Number(d.stock ?? 0), reserved: Number(d.reserved ?? 0) };
}

const reserved = async (productId: string) => ({
  matriz: (await stockOf(productId, unitId)).reserved,
  filial: (await stockOf(productId, filialId)).reserved,
});
const unitOfSale = async (saleId: string) =>
  ((await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: saleId } })).data as Record<string, unknown>).unitId;
const saleOfItem = async (itemId: string) =>
  ((await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: itemId } })).data as Record<string, unknown>).saleId;

/** Rascunho na Matriz com um item de 3 unidades. */
async function draft(productId: string) {
  const saleId = await newSale();
  const itemId = await addItem(saleId, productId, 3);
  return { saleId, itemId };
}

/** O erro que a inclusão do mesmo item dá na unidade. */
async function inclusionError(productId: string, unit: string) {
  const res = await post(tables.saleItems, itemData(await newSale(unit), productId, 3));
  expect(res.status).toBe(400);
  return res.body.error ?? res.body.message;
}

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'Dona', username: 'segue', email: 'segue@test.local', password: 'x', role: 'USER' } });
  user = { id: u.id, username: u.username };
  const created = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
  expect(created.status).toBe(201);
  unitId = created.body.data.unitId;
  const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
  tables = {
    products: await byName('products'),
    productUnits: await byName('productUnits'),
    stockMovements: await byName('stockMovements'),
    sales: await byName('sales'),
    saleItems: await byName('saleItems'),
    units: await byName('units'),
  };
  const filial = await post(tables.units, { name: 'Filial' });
  expect(filial.status).toBe(201);
  filialId = filial.body.data.id;
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('reserva segue a unidade — troca no cabeçalho', () => {
  it('PUT unitId: solta na Matriz e reserva na Filial; apagar o item solta na Filial', async () => {
    const productId = await newProduct();
    const { saleId, itemId } = await draft(productId);
    expect((await put(tables.sales, saleId, { unitId: filialId })).status).toBe(200);
    expect(await reserved(productId)).toEqual({ matriz: 0, filial: 3 });
    expect((await del(tables.saleItems, itemId)).status).toBe(204);
    expect(await reserved(productId)).toEqual({ matriz: 0, filial: 0 });
  });

  it('unidade nova sem saldo: o mesmo erro da inclusão do item, e nada muda', async () => {
    const productId = await newProduct(10, 0);
    const { saleId } = await draft(productId);
    const esperado = await inclusionError(productId, filialId);
    const res = await put(tables.sales, saleId, { unitId: filialId });
    expect(res.status).toBe(400);
    expect(res.body.error ?? res.body.message).toBe(esperado);
    expect(await unitOfSale(saleId)).toBe(unitId);
    expect(await reserved(productId)).toEqual({ matriz: 3, filial: 0 });
  });

  it('dois produtos, o segundo sem saldo: o primeiro não se move', async () => {
    const primeiro = await newProduct();
    const segundo = await newProduct(10, 0);
    const { saleId } = await draft(primeiro);
    await addItem(saleId, segundo, 3);
    expect((await put(tables.sales, saleId, { unitId: filialId })).status).toBe(400);
    expect(await reserved(primeiro)).toEqual({ matriz: 3, filial: 0 });
    expect(await reserved(segundo)).toEqual({ matriz: 3, filial: 0 });
  });

  it('trocar a unidade e finalizar no mesmo PUT: baixa na Filial e não sobra reserva', async () => {
    const productId = await newProduct();
    const { saleId } = await draft(productId);
    expect((await put(tables.sales, saleId, { unitId: filialId, status: 'Finalized' })).status).toBe(200);
    expect(await stockOf(productId, unitId)).toEqual({ stock: 10, reserved: 0 });
    expect(await stockOf(productId, filialId)).toEqual({ stock: 7, reserved: 0 });
  });

  it('trocar a unidade e cancelar no mesmo PUT: solta a reserva mesmo sem saldo no destino, sem comer a de outra venda', async () => {
    const productId = await newProduct(10, 2);
    const outra = await newSale(filialId);
    await addItem(outra, productId, 2);
    const { saleId } = await draft(productId);
    expect((await put(tables.sales, saleId, { unitId: filialId, status: 'Cancelled' })).status).toBe(200);
    expect(await reserved(productId)).toEqual({ matriz: 0, filial: 2 });
  });

  it('PUT sem mudar a unidade não mexe na reserva', async () => {
    const productId = await newProduct();
    const { saleId } = await draft(productId);
    expect((await put(tables.sales, saleId, { unitId, notes: 'x' })).status).toBe(200);
    expect((await put(tables.sales, saleId, { notes: 'y' })).status).toBe(200);
    expect(await reserved(productId)).toEqual({ matriz: 3, filial: 0 });
  });

  it('venda finalizada: trocar a unidade não mexe em reserva nem estoque', async () => {
    const productId = await newProduct();
    const { saleId } = await draft(productId);
    expect((await put(tables.sales, saleId, { status: 'Finalized' })).status).toBe(200);
    const res = await put(tables.sales, saleId, { unitId: filialId });
    expect(res.status).toBe(400);
    expect(await unitOfSale(saleId)).toBe(unitId);
    expect(await stockOf(productId, unitId)).toEqual({ stock: 7, reserved: 0 });
    expect(await stockOf(productId, filialId)).toEqual({ stock: 10, reserved: 0 });
  });
});

describe('reserva segue a unidade — item movido para outro rascunho', () => {
  it('move a reserva para a unidade do rascunho de destino; apagar solta lá', async () => {
    const productId = await newProduct();
    const { itemId } = await draft(productId);
    const destino = await newSale(filialId);
    expect((await put(tables.saleItems, itemId, { saleId: destino })).status).toBe(200);
    expect(await reserved(productId)).toEqual({ matriz: 0, filial: 3 });
    expect((await del(tables.saleItems, itemId)).status).toBe(204);
    expect(await reserved(productId)).toEqual({ matriz: 0, filial: 0 });
  });

  it('destino sem saldo: o mesmo erro da inclusão, e o item fica onde estava', async () => {
    const productId = await newProduct(10, 0);
    const { saleId, itemId } = await draft(productId);
    const esperado = await inclusionError(productId, filialId);
    const res = await put(tables.saleItems, itemId, { saleId: await newSale(filialId) });
    expect(res.status).toBe(400);
    expect(res.body.error ?? res.body.message).toBe(esperado);
    expect(await saleOfItem(itemId)).toBe(saleId);
    expect(await reserved(productId)).toEqual({ matriz: 3, filial: 0 });
  });

  it('entre rascunhos da mesma unidade a reserva não muda', async () => {
    const productId = await newProduct();
    const { itemId } = await draft(productId);
    expect((await put(tables.saleItems, itemId, { saleId: await newSale() })).status).toBe(200);
    expect(await reserved(productId)).toEqual({ matriz: 3, filial: 0 });
  });
});

describe('reserva segue a unidade — o que não controla estoque', () => {
  it('rascunho com item de serviço troca de unidade e não mexe em reserva', async () => {
    const productId = await newProduct();
    await draft(productId);
    const servicesId = (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: 'services' } })).id;
    const service = await post(servicesId, { name: 'Corte', category: 'Cabelo', duration: 30, price: 50 });
    expect(service.status).toBe(201);
    const saleId = await newSale();
    const item = await post(tables.saleItems, { saleId, type: 'Service', serviceId: service.body.data.id, description: 'Corte', quantity: 1, unitPrice: 50 });
    expect(item.status).toBe(201);
    expect((await put(tables.sales, saleId, { unitId: filialId })).status).toBe(200);
    expect(await reserved(productId)).toEqual({ matriz: 3, filial: 0 });
  });

  // Por último: desliga a tabela de estoque (o "sem controle de estoque" do motor é não haver Product Units).
  it('sem tabela de estoque, o rascunho com produto troca de unidade', async () => {
    const productId = await newProduct();
    const { saleId } = await draft(productId);
    const { internalName, schema } = await prisma.dynamicTable.findUniqueOrThrow({ where: { id: tables.productUnits } });
    await prisma.dynamicTable.update({ where: { id: tables.productUnits }, data: { internalName: null, schema: { fields: [] } } });
    try {
      expect((await put(tables.sales, saleId, { unitId: filialId })).status).toBe(200);
      expect(await unitOfSale(saleId)).toBe(filialId);
    } finally {
      await prisma.dynamicTable.update({ where: { id: tables.productUnits }, data: { internalName, schema: schema as object } });
    }
  });
});
