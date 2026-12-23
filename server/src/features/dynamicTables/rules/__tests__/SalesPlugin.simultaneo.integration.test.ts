/**
 * Teste-guarda da lacuna L-20261222-123138-a5c1 — duas gravações ao mesmo tempo na mesma venda.
 *
 * A intercalação é forçada: a primeira leitura da venda fica presa até o segundo pedido ler a mesma linha
 * (ou terminar, ou 1 s — o caso em que ele espera o primeiro). Sem isso o SQLite do Windows serializa os
 * pedidos e a corrida não aparece.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { DynamicTableRepository } from '@/features/dynamicTables/repositories/DynamicTableRepository';
import { getFactory } from '@/lib/factory';
import type { UserContext } from '@/lib/authUtils';
import { systemStockEntry } from '@test/helpers/stockEntry';

const app = makeApp();

type Actor = { id: string; username: string };
let user: Actor;
let unitId: string;
let tables: Record<'products' | 'productUnits' | 'stockMovements' | 'sales' | 'saleItems' | 'customers', string>;
let seq = 0;

const post = (tableId: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(user)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user)).send({ data });
const transition = (action: 'cancel' | 'return', saleId: string) =>
  request(app).post(`/api/sales/${action}`).set(authHeader(user)).send({ tableId: tables.sales, saleId });
const pay = (saleId: string) =>
  request(app).post('/api/sales/pay').set(authHeader(user)).send({ tableId: tables.sales, saleId, paymentMethod: 'Cash' });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Dispara `a`, prende a primeira leitura da linha `rowId`, dispara `b` e só então solta `a`. */
async function intercalado(rowId: string, a: () => request.Test, b: () => request.Test, soltar: 'na-segunda-leitura' | 'quando-b-termina') {
  const original = DynamicTableRepository.prototype.findDataById;
  let primeiraPresa!: () => void;
  let segundaLeu!: () => void;
  let liberar!: () => void;
  const presa = new Promise<void>((r) => (primeiraPresa = r));
  const segunda = new Promise<void>((r) => (segundaLeu = r));
  const solta = new Promise<void>((r) => (liberar = r));
  let leituras = 0;
  const spy = jest.spyOn(DynamicTableRepository.prototype, 'findDataById').mockImplementation(async function (this: DynamicTableRepository, id: string) {
    const row = await original.call(this, id);
    if (id === rowId) {
      leituras += 1;
      if (leituras === 1) {
        primeiraPresa();
        await solta;
      } else segundaLeu();
    }
    return row;
  });
  try {
    const pa = a().then((r) => r);
    await presa;
    const pb = b().then((r) => r);
    await Promise.race(soltar === 'na-segunda-leitura' ? [segunda, pb, sleep(1000)] : [pb, sleep(3000)]);
    liberar();
    return await Promise.all([pa, pb]);
  } finally {
    spy.mockRestore();
  }
}

async function dataOf(id: string): Promise<Record<string, unknown>> {
  return (await prisma.dynamicTableData.findUniqueOrThrow({ where: { id } })).data as Record<string, unknown>;
}

async function rowsOf(tableId: string): Promise<Record<string, unknown>[]> {
  const rows = await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tableId, deletedAt: null } });
  return rows.map((r) => r.data as Record<string, unknown>);
}

async function stockOf(productId: string): Promise<{ stock: number; reserved: number }> {
  const d = (await rowsOf(tables.productUnits)).find((r) => r.productId === productId && r.unitId === unitId);
  if (!d) throw new Error(`productUnits sem linha para (${productId}, ${unitId})`);
  return { stock: Number(d.stock ?? 0), reserved: Number(d.reserved ?? 0) };
}

async function customerTotals(customerId: string) {
  const d = await dataOf(customerId);
  return { count: Number(d.totalSalesCount ?? 0), amount: Number(d.totalSalesAmount ?? 0) };
}

/** Produto com estoque 10, cliente novo, um rascunho alheio reservando 2 e a venda sob teste com 3 un. */
async function scenario(finalized: boolean) {
  seq += 1;
  const product = await post(tables.products, { name: `Produto ${seq}`, usageType: 'Sale' });
  expect(product.status).toBe(201);
  const productId = product.body.data.id as string;
  await systemStockEntry(user.id, tables.stockMovements, { productId, unitId, type: 'In', quantity: 10 });
  const customer = await post(tables.customers, { name: `Cliente ${seq}`, mainUnitId: unitId, phone: `1199999000${seq}`, email: `c${seq}@test.local` });
  expect(customer.status).toBe(201);
  const customerId = customer.body.data.id as string;

  const newSale = async (quantity: number) => {
    const sale = await post(tables.sales, { unitId, date: '2026-10-19', status: 'Draft', customerId });
    expect(sale.status).toBe(201);
    const id = sale.body.data.id as string;
    expect((await post(tables.saleItems, { saleId: id, type: 'Product', productId, description: 'Item', quantity, unitPrice: 50 })).status).toBe(201);
    return id;
  };
  await newSale(2);
  const saleId = await newSale(3);
  if (finalized) expect((await put(tables.sales, saleId, { status: 'Finalized' })).status).toBe(200);
  return { productId, customerId, saleId };
}

const journalEntries = (saleId: string) => prisma.journalEntry.count({ where: { sourceId: saleId } });

const movements = async (saleId: string, type: 'In' | 'Out') =>
  (await rowsOf(tables.stockMovements)).filter((m) => m.sourceId === saleId && m.type === type).length;

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'Dona', username: 'simult', email: 'simult@test.local', password: 'x', role: 'USER' } });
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
    customers: await byName('customers'),
  };
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

// A intercalação segura uma leitura por até 3 s: o teto padrão de 5 s estoura com a máquina cheia.
jest.setTimeout(30_000);

describe('L-20261222-123138-a5c1 — duas gravações ao mesmo tempo na mesma venda', () => {
  // Refinalizar em sequência já responde 200 sem efeito (o PUT repete o status que a linha tem): é o que o
  // segundo pedido simultâneo tem de receber.
  it('duas finalizações: uma baixa, uma soma no cliente; a outra responde como uma refinalização', async () => {
    const { productId, customerId, saleId } = await scenario(false);
    const finalize = () => put(tables.sales, saleId, { status: 'Finalized' });

    const res = await intercalado(saleId, finalize, finalize, 'na-segunda-leitura');

    expect({
      respostas: res.map((r) => [r.status, r.body.data?.data?.status]),
      total: (await dataOf(saleId)).totalAmount,
      stock: await stockOf(productId),
      cliente: await customerTotals(customerId),
      saidas: await movements(saleId, 'Out'),
    }).toEqual({
      respostas: [[200, 'Finalized'], [200, 'Finalized']],
      total: 150,
      stock: { stock: 7, reserved: 2 },
      cliente: { count: 1, amount: 150 },
      saidas: 1,
    });
    expect(await journalEntries(saleId)).toBe(await journalEntries((await scenario(true)).saleId));
  });

  it.each([
    ['cancel', 'cancel'],
    ['return', 'return'],
    ['cancel', 'return'],
  ] as const)('%s + %s da mesma venda: um efeito, o outro é recusado', async (first, second) => {
    const { productId, customerId, saleId } = await scenario(true);

    const res = await intercalado(saleId, () => transition(first, saleId), () => transition(second, saleId), 'na-segunda-leitura');

    expect(res.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(JSON.stringify(res.find((r) => r.status === 400)?.body)).toMatch(/Apenas uma venda Finalizada pode ser (cancelada|devolvida) \(estado atual: (Cancelled|Returned)\)/);
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 2 });
    expect(await customerTotals(customerId)).toEqual({ count: 0, amount: 0 });
    expect(await movements(saleId, 'In')).toBe(1);
  });

  it('pagamento que leu a venda antes da devolução não a finaliza de novo', async () => {
    const { productId, saleId } = await scenario(true);

    const [paid, returned] = await intercalado(saleId, () => pay(saleId), () => transition('return', saleId), 'quando-b-termina');

    expect(returned.status).toBe(200);
    expect({ status: paid.status, sale: (await dataOf(saleId)).status, stock: await stockOf(productId) })
      .toEqual({ status: 400, sale: 'Returned', stock: { stock: 10, reserved: 2 } });
  });
});

describe('L-20261223-050027-ea8d — update composto lê dentro da transação', () => {
  it('enxerga a linha criada na mesma tx e o que a tx já gravou nela', async () => {
    const service = getFactory().getDynamicTableService();
    const ctx = { userId: user.id, role: 'USER' } as UserContext;

    const id = await service.runInTransaction(async (tx) => {
      const row = await service.createTableData(ctx, tables.customers, { data: { name: 'Na tx', mainUnitId: unitId, email: 'tx@test.local', phone: '11988887777' } }, { tx });
      await service.updateTableData(ctx, row.id, { data: { name: 'Primeiro' } }, { tx });
      await service.updateTableData(ctx, row.id, { data: { phone: '11977776666' } }, { tx });
      return row.id;
    });

    expect(await dataOf(id)).toMatchObject({ name: 'Primeiro', phone: '11977776666' });
  });
});
