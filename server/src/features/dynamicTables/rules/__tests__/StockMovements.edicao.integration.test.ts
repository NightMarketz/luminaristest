/**
 * Teste-guarda da lacuna L-20261222-123506-d3aa — editar ou apagar movimentação pela API corrompia o saldo.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { systemStockEntry } from '@test/helpers/stockEntry';

const app = makeApp();

type Actor = { id: string; username: string };
let user: Actor;
let unitId: string;
let tables: Record<'products' | 'productUnits' | 'stockMovements', string>;
let seq = 0;

const post = (tableId: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(user)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user)).send({ data });
const del = (tableId: string, dataId: string) => request(app).delete(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user));

async function stockOf(productId: string, unit: string = unitId): Promise<number> {
  const rows = await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tables.productUnits, deletedAt: null } });
  const row = rows.map((r) => r.data as Record<string, unknown>).find((d) => d.productId === productId && d.unitId === unit);
  if (!row) throw new Error(`productUnits sem linha para (${productId}, ${unit})`);
  return Number(row.stock ?? 0);
}

const movement = (productId: string, type: 'In' | 'Out', quantity: number) =>
  post(tables.stockMovements, { productId, unitId, type, quantity, reason: 'Adjustment' });

/** Produto com estoque 10. Uso interno: a movimentação manual dele segue editável (EV-22). */
async function newProduct(usageType: 'Sale' | 'Internal Use' = 'Internal Use'): Promise<string> {
  const product = await post(tables.products, { name: `Produto ${++seq}`, usageType });
  expect(product.status).toBe(201);
  const productId = product.body.data.id as string;
  await systemStockEntry(user.id, tables.stockMovements, { productId, unitId, type: 'In', quantity: 10 });
  return productId;
}

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'Dona', username: 'mov-edicao', email: 'mov-edicao@test.local', password: 'x', role: 'USER' } });
  user = { id: u.id, username: u.username };
  const created = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
  expect(created.status).toBe(201);
  unitId = created.body.data.unitId;
  const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
  tables = { products: await byName('products'), productUnits: await byName('productUnits'), stockMovements: await byName('stockMovements') };
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('L-20261222-123506-d3aa — editar e apagar movimentação não corrompem o saldo', () => {
  it('trocar o produto: a linha antiga volta e a nova recebe', async () => {
    const a = await newProduct();
    const b = await newProduct();
    const entrada = await movement(a, 'In', 5);
    expect([await stockOf(a), await stockOf(b)]).toEqual([15, 10]);

    expect((await put(tables.stockMovements, entrada.body.data.id, { productId: b })).status).toBe(200);

    expect([await stockOf(a), await stockOf(b)]).toEqual([10, 15]);
  });

  it('trocar a unidade: a linha antiga volta e a nova recebe', async () => {
    const units = (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: 'units' } })).id;
    const filial = await post(units, { name: 'Filial' });
    expect(filial.status).toBe(201);
    const productId = await newProduct();
    const entrada = await movement(productId, 'In', 5);

    expect((await put(tables.stockMovements, entrada.body.data.id, { unitId: filial.body.data.id })).status).toBe(200);

    expect([await stockOf(productId), await stockOf(productId, filial.body.data.id)]).toEqual([10, 5]);
  });

  it('apagar movimentação gerada por venda é recusado e o saldo não muda', async () => {
    const productId = await newProduct('Sale');
    const sales = (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: 'sales' } })).id;
    const items = (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: 'saleItems' } })).id;
    const sale = await post(sales, { unitId, date: '2026-10-19', status: 'Draft', simpleCustomer: true, simpleCustomerName: 'Ana Souza' });
    const saleId = sale.body.data.id as string;
    expect((await post(items, { saleId, type: 'Product', productId, description: 'Item', quantity: 3, unitPrice: 50 })).status).toBe(201);
    expect((await put(sales, saleId, { status: 'Finalized' })).status).toBe(200);
    const rows = await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tables.stockMovements, deletedAt: null } });
    const saida = rows.find((r) => (r.data as Record<string, unknown>).sourceId === saleId)!;

    const res = await del(tables.stockMovements, saida.id);

    expect([res.status, await stockOf(productId)]).toEqual([400, 7]);
    expect(JSON.stringify(res.body)).toContain('cancele ou devolva a venda');
  });

  it('controle: apagar movimentação manual desfaz o saldo', async () => {
    const productId = await newProduct();
    const saida = await movement(productId, 'Out', 3);

    expect((await del(tables.stockMovements, saida.body.data.id)).status).toBe(204);

    expect(await stockOf(productId)).toBe(10);
  });
});
