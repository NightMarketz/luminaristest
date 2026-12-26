/**
 * Produto inativo na venda, pela API real (BE-INCR-CADASTRO-PRODUTO, CP-1 e CP-3; critérios 2, 3, 4, 7 e 8).
 * Só a entrada de item novo é recusada: rascunho com reserva finaliza e venda finalizada devolve.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { systemStockEntry } from '@test/helpers/stockEntry';

const app = makeApp();
let user: { id: string; username: string };
let unitId: string;
let tables: Record<'products' | 'productUnits' | 'stockMovements' | 'sales' | 'saleItems', string>;
let seq = 0;

const post = (tableId: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(user)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user)).send({ data });
const setActive = (productId: string, isActive: boolean) => put(tables.products, productId, { isActive });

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
const addItem = (saleId: string, productId: string, quantity = 2) =>
  post(tables.saleItems, { saleId, type: 'Product', productId, description: 'Item', quantity, unitPrice: 50 });

const rowsOf = async (tableId: string) =>
  (await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tableId, deletedAt: null } })).map((r) => ({ ...(r.data as Record<string, unknown>), id: r.id }) as Record<string, unknown>);
const itemsOf = async (productId: string) => (await rowsOf(tables.saleItems)).filter((r) => r.productId === productId);
async function stockOf(productId: string) {
  const row = (await rowsOf(tables.productUnits)).find((r) => r.productId === productId && r.unitId === unitId);
  return { stock: Number(row?.stock ?? 0), reserved: Number(row?.reserved ?? 0) };
}

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'Dona', username: 'inativo', email: 'inativo@test.local', password: 'x', role: 'USER' } });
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

describe('CP-3 — produto inativo na venda', () => {
  it('item novo é recusado com PRODUCT_INACTIVE, sem gravar item nem reserva (critério 2)', async () => {
    const productId = await newProduct();
    const saleId = await newSale();
    expect((await addItem(saleId, await newProduct())).status).toBe(201);
    expect((await setActive(productId, false)).status).toBe(200);

    const res = await addItem(saleId, productId);

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('PRODUCT_INACTIVE');
    expect(await itemsOf(productId)).toEqual([]);
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 0 });
  });

  it('trocar o produto de um item por um inativo é recusado e o item fica como estava', async () => {
    const [bom, inativo] = [await newProduct(), await newProduct()];
    const item = await addItem(await newSale(), bom);
    expect((await setActive(inativo, false)).status).toBe(200);

    const res = await put(tables.saleItems, item.body.data.id, { productId: inativo });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('PRODUCT_INACTIVE');
    expect((await itemsOf(bom)).map((r) => r.id)).toEqual([item.body.data.id]);
    expect(await stockOf(bom)).toEqual({ stock: 10, reserved: 2 });
    expect(await stockOf(inativo)).toEqual({ stock: 10, reserved: 0 });
  });

  it('rascunho com reserva: muda a quantidade e finaliza depois de o produto ser inativado (critério 3)', async () => {
    const productId = await newProduct();
    const saleId = await newSale();
    const item = await addItem(saleId, productId, 1);
    expect((await setActive(productId, false)).status).toBe(200);

    expect((await put(tables.saleItems, item.body.data.id, { quantity: 2 })).status).toBe(200);
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 2 });
    expect((await put(tables.sales, saleId, { status: 'Finalized' })).status).toBe(200);

    expect(await stockOf(productId)).toEqual({ stock: 8, reserved: 0 });
  });

  it('venda finalizada de produto hoje inativo é devolvida e o saldo volta (critério 4)', async () => {
    const productId = await newProduct();
    const saleId = await newSale();
    expect((await addItem(saleId, productId)).status).toBe(201);
    expect((await put(tables.sales, saleId, { status: 'Finalized' })).status).toBe(200);
    expect((await setActive(productId, false)).status).toBe(200);

    const res = await request(app).post('/api/sales/return').set(authHeader(user)).send({ tableId: tables.sales, saleId });

    expect(res.status).toBe(200);
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 0 });
  });

  it('produto gravado antes do campo existir, sem isActive, é vendido como ativo (critério 7)', async () => {
    const productId = await newProduct();
    const row = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: productId } });
    const { isActive, ...antigo } = row.data as Record<string, unknown>;
    expect(isActive).toBe(true);
    await prisma.dynamicTableData.update({ where: { id: productId }, data: { data: antigo as never } });

    expect((await addItem(await newSale(), productId)).status).toBe(201);
  });

  it('editar outro campo do produto inativo não o reativa', async () => {
    const productId = await newProduct();
    expect((await setActive(productId, false)).status).toBe(200);
    expect((await put(tables.products, productId, { brand: 'Marca' })).status).toBe(200);
    expect((await addItem(await newSale(), productId)).status).toBe(400);
  });

  it('inativar e vender ao mesmo tempo: ou recusa, ou grava com reserva e a venda finaliza (critério 8)', async () => {
    for (let i = 0; i < 5; i += 1) {
      const productId = await newProduct();
      const saleId = await newSale();
      expect((await addItem(saleId, await newProduct())).status).toBe(201);

      const [inativou, item] = await Promise.all([setActive(productId, false), addItem(saleId, productId)]);

      expect(inativou.status).toBe(200);
      const gravados = await itemsOf(productId);
      if (item.status === 201) {
        expect(gravados).toHaveLength(1);
        expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 2 });
        expect((await put(tables.sales, saleId, { status: 'Finalized' })).status).toBe(200);
        expect(await stockOf(productId)).toEqual({ stock: 8, reserved: 0 });
      } else {
        expect(JSON.stringify(item.body)).toContain('PRODUCT_INACTIVE');
        expect(gravados).toEqual([]);
        expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 0 });
      }
    }
  }, 60000);
});
