/**
 * Teste-guarda da lacuna L-20261222-123506-448f — produto sem linha de estoque na unidade da venda era conferido com o
 * saldo de outra unidade: a venda finalizava e nenhuma unidade baixava.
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

async function stockRows(productId: string) {
  const rows = await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tables.productUnits, deletedAt: null } });
  return rows.map((r) => ({ id: r.id, data: r.data as Record<string, unknown> })).filter((r) => r.data.productId === productId);
}

/** Apaga as linhas de estoque do produto nas unidades que `quais` escolher (estado de cadastro antigo). */
async function removeStockRows(productId: string, quais: (unit: string) => boolean) {
  const ids = (await stockRows(productId)).filter((r) => quais(String(r.data.unitId))).map((r) => r.id);
  await prisma.dynamicTableData.updateMany({ where: { id: { in: ids } }, data: { deletedAt: new Date() } });
}

/** Produto com 10 un. na Matriz e venda em rascunho (3 un.) depois movida para a Filial. */
async function saleAtBranch() {
  const product = await post(tables.products, { name: `Produto ${++seq}`, usageType: 'Sale' });
  expect(product.status).toBe(201);
  const productId = product.body.data.id as string;
  expect((await post(tables.stockMovements, { productId, unitId, type: 'In', quantity: 10, reason: 'Adjustment' })).status).toBe(201);
  const sale = await post(tables.sales, { unitId, date: '2026-10-19', status: 'Draft', simpleCustomer: true, simpleCustomerName: 'Ana Souza' });
  const saleId = sale.body.data.id as string;
  expect((await post(tables.saleItems, { saleId, type: 'Product', productId, description: 'Item', quantity: 3, unitPrice: 50 })).status).toBe(201);
  // A troca de unidade leva a reserva e exige saldo no destino (L-20261223-040740-e5d6): entra o saldo, move, e a
  // linha da Filial volta a zero para a finalização ser conferida sem saldo.
  expect((await post(tables.stockMovements, { productId, unitId: filialId, type: 'In', quantity: 3, reason: 'Adjustment' })).status).toBe(201);
  expect((await put(tables.sales, saleId, { unitId: filialId })).status).toBe(200);
  const filial = (await stockRows(productId)).find((r) => r.data.unitId === filialId)!;
  await prisma.dynamicTableData.update({ where: { id: filial.id }, data: { data: { ...filial.data, stock: 0 } as object } });
  return { productId, saleId };
}

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'Dona', username: 'outra-un', email: 'outra-un@test.local', password: 'x', role: 'USER' } });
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

jest.setTimeout(30_000);

describe('L-20261222-123506-448f — estoque de outra unidade não vale', () => {
  it('sem linha de estoque na unidade da venda: recusa dizendo o produto e a unidade', async () => {
    const { productId, saleId } = await saleAtBranch();
    await removeStockRows(productId, (unit) => unit === filialId);

    const res = await put(tables.sales, saleId, { status: 'Finalized' });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain(`Estoque insuficiente para concluir a venda: o produto \\"Produto ${seq}\\" não tem estoque na unidade \\"Filial\\".`);
    expect((await stockRows(productId)).map((r) => Number(r.data.stock))).toEqual([10]);
  });

  it('linha da unidade zerada (unidade nova): recusa pela mesma falta de estoque', async () => {
    const { saleId } = await saleAtBranch();

    const res = await put(tables.sales, saleId, { status: 'Finalized' });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('Estoque insuficiente para concluir a venda');
  });

  it('controle: produto sem nenhuma linha de estoque segue com a mensagem de cadastro', async () => {
    const { productId, saleId } = await saleAtBranch();
    await removeStockRows(productId, () => true);

    const res = await put(tables.sales, saleId, { status: 'Finalized' });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('Produto sem estoque: cadastre o produto no estoque (Product Units) antes de vender.');
  });
});
