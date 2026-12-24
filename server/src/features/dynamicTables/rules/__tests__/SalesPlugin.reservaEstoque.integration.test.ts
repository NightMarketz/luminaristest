/**
 * Teste-guarda da reserva de estoque e dos itens de venda encerrada, pela API real.
 *
 * Lacunas: L-20261217-213454-b00c (cancelar/devolver venda finalizada baixava a reserva outra vez),
 * L-20261217-213453-5933 (item de venda cancelada/devolvida ainda mudava) e
 * L-20261217-213453-0e91 (item de venda encerrada saía dela por `PUT {saleId}`).
 *
 * Cada caso usa um produto próprio (estoque 10), para a reserva de um não contaminar o outro.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { systemStockEntry } from '@test/helpers/stockEntry';

const app = makeApp();

type Actor = { id: string; username: string };
let user: Actor;
let unitId: string;
let tables: Record<'products' | 'productUnits' | 'stockMovements' | 'sales' | 'saleItems', string>;
let seq = 0;

const post = (tableId: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(user)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user)).send({ data });
const del = (tableId: string, dataId: string) =>
  request(app).delete(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user));
const transition = (action: 'cancel' | 'return', saleId: string) =>
  request(app).post(`/api/sales/${action}`).set(authHeader(user)).send({ tableId: tables.sales, saleId });

async function newProduct(): Promise<string> {
  const product = await post(tables.products, { name: `Produto ${++seq}`, usageType: 'Sale' });
  expect(product.status).toBe(201);
  const productId = product.body.data.id as string;
  await systemStockEntry(user.id, tables.stockMovements, { productId, unitId, type: 'In', quantity: 10 });
  return productId;
}

async function newSale(): Promise<string> {
  const sale = await post(tables.sales, { unitId, date: '2026-10-19', status: 'Draft', simpleCustomer: true, simpleCustomerName: 'Ana Souza' });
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

async function stockOf(productId: string): Promise<{ stock: number; reserved: number }> {
  const rows = await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tables.productUnits, deletedAt: null } });
  const row = rows.find((r) => {
    const d = r.data as Record<string, unknown>;
    return d.productId === productId && d.unitId === unitId;
  });
  if (!row) throw new Error(`productUnits sem linha para (${productId}, ${unitId})`);
  const d = row.data as Record<string, unknown>;
  return { stock: Number(d.stock ?? 0), reserved: Number(d.reserved ?? 0) };
}

/** Total gravado e itens vivos (id + quantidade) de uma venda. */
async function saleState(saleId: string) {
  const sale = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: saleId } });
  const rows = await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tables.saleItems, deletedAt: null } });
  const items = rows
    .map((r) => ({ id: r.id, data: r.data as Record<string, unknown> }))
    .filter((r) => r.data.saleId === saleId)
    .map((r) => ({ id: r.id, quantity: Number(r.data.quantity) }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const data = sale.data as Record<string, unknown>;
  return { status: data.status, totalAmount: data.totalAmount, items };
}

/** Venda com um item, já no estado pedido (pelos fluxos próprios: finalizar, depois cancelar ou devolver). */
async function closedSale(status: 'Finalized' | 'Cancelled' | 'Returned', productId: string, quantity: number) {
  const saleId = await newSale();
  const itemId = await addItem(saleId, productId, quantity);
  expect((await put(tables.sales, saleId, { status: 'Finalized' })).status).toBe(200);
  if (status !== 'Finalized') {
    expect((await transition(status === 'Cancelled' ? 'cancel' : 'return', saleId)).status).toBe(200);
  }
  return { saleId, itemId };
}

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'Dona', username: 'reserva', email: 'reserva@test.local', password: 'x', role: 'USER' } });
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
  };
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('L-20261217-213454-b00c — a reserva de uma venda sai uma vez só', () => {
  it.each(['cancel', 'return'] as const)('%s de venda finalizada devolve o estoque e não toca a reserva alheia', async (action) => {
    const productId = await newProduct();
    await addItem(await newSale(), productId, 5); // rascunho A
    const b = await newSale();
    await addItem(b, productId, 3);
    expect((await put(tables.sales, b, { status: 'Finalized' })).status).toBe(200);
    expect(await stockOf(productId)).toEqual({ stock: 7, reserved: 5 });

    expect((await transition(action, b)).status).toBe(200);

    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 5 });
  });

  it('cancelar venda ainda em rascunho solta a reserva dela uma vez só', async () => {
    const productId = await newProduct();
    await addItem(await newSale(), productId, 5);
    const b = await newSale();
    await addItem(b, productId, 3);

    expect((await put(tables.sales, b, { status: 'Cancelled' })).status).toBe(200);

    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 5 });
  });
});

describe('L-20261217-213453-5933 — venda cancelada ou devolvida não aceita mudança de item', () => {
  it.each(['Cancelled', 'Returned'] as const)('%s: PUT, POST, DELETE e mover rascunho para dentro dão 400 e nada muda', async (status) => {
    const productId = await newProduct();
    const closed = await closedSale(status, productId, 2);
    const draft = await newSale();
    const draftItem = await addItem(draft, productId, 2);
    const before = { closed: await saleState(closed.saleId), draft: await saleState(draft), stock: await stockOf(productId) };

    const statuses = {
      put: (await put(tables.saleItems, closed.itemId, { quantity: 5, unitPrice: 70 })).status,
      post: (await post(tables.saleItems, itemData(closed.saleId, productId, 3))).status,
      moveIn: (await put(tables.saleItems, draftItem, { saleId: closed.saleId })).status,
      delete: (await del(tables.saleItems, closed.itemId)).status,
    };

    expect({
      statuses,
      after: { closed: await saleState(closed.saleId), draft: await saleState(draft), stock: await stockOf(productId) },
    }).toEqual({ statuses: { put: 400, post: 400, moveIn: 400, delete: 400 }, after: before });
  });
});

describe('L-20261217-213453-0e91 — item de venda encerrada não sai dela', () => {
  it.each(['Finalized', 'Cancelled', 'Returned'] as const)('%s: PUT {saleId: rascunho} dá 400 e as duas vendas ficam iguais', async (status) => {
    const productId = await newProduct();
    const closed = await closedSale(status, productId, 2);
    const draft = await newSale();
    await addItem(draft, productId, 4);
    const before = { closed: await saleState(closed.saleId), draft: await saleState(draft), stock: await stockOf(productId) };

    const moveOut = (await put(tables.saleItems, closed.itemId, { saleId: draft })).status;

    expect({
      moveOut,
      after: { closed: await saleState(closed.saleId), draft: await saleState(draft), stock: await stockOf(productId) },
    }).toEqual({ moveOut: 400, after: before });
  });
});

describe('controle — em rascunho o item segue livre e a reserva acompanha', () => {
  it('criar, alterar, mover entre dois rascunhos e apagar', async () => {
    const productId = await newProduct();
    const a = await newSale();
    const b = await newSale();
    const itemId = await addItem(a, productId, 2);
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 2 });

    expect((await put(tables.saleItems, itemId, { quantity: 5 })).status).toBe(200);
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 5 });

    expect((await put(tables.saleItems, itemId, { saleId: b })).status).toBe(200);
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 5 });
    expect((await saleState(a)).items).toEqual([]);
    expect((await saleState(b)).items).toEqual([{ id: itemId, quantity: 5 }]);

    // Venda em rascunho com item não se apaga (RESTRICT): a reserva só sai pelo item.
    expect((await del(tables.sales, b)).status).toBe(400);
    expect((await del(tables.saleItems, itemId)).status).toBe(204);
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 0 });
  });
});
