/**
 * Produto vencido na venda, pela API real (BE-INCR-CADASTRO-PRODUTO, CP-7, CP-9 e CP-11; critérios 12, 14 e 35 a 42).
 * O relógio é o `Date.now()` do processo, trocado por teste; a validade é a da unidade da venda.
 */
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { systemStockEntry } from '@test/helpers/stockEntry';

const app = makeApp();
let user: { id: string; username: string };
let unitId: string;
let otherUnitId: string;
let tables: Record<'products' | 'productUnits' | 'stockMovements' | 'sales' | 'saleItems' | 'units' | 'services' | 'packages', string>;
let seq = 0;

/** Último minuto do dia 31 em São Paulo, e o primeiro do dia 1º. */
const DAY_31 = '2027-02-01T02:59:00.000Z';
const DAY_1 = '2027-02-01T03:00:00.000Z';
const at = (iso: string) => jest.spyOn(Date, 'now').mockReturnValue(new Date(iso).getTime());

const post = (tableId: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(user)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user)).send({ data });
const del = (tableId: string, dataId: string) =>
  request(app).delete(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user));

const rowsOf = async (tableId: string) =>
  (await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tableId, deletedAt: null } })).map((r) => ({ ...(r.data as Record<string, unknown>), id: r.id }) as Record<string, unknown>);
const itemsOf = async (productId: string) => (await rowsOf(tables.saleItems)).filter((r) => r.productId === productId);
const unitRow = async (productId: string, unit = unitId) =>
  (await rowsOf(tables.productUnits)).find((r) => r.productId === productId && r.unitId === unit) as Record<string, unknown>;
const stockOf = async (productId: string) => {
  const row = await unitRow(productId);
  return { stock: Number(row.stock ?? 0), reserved: Number(row.reserved ?? 0) };
};
const saleOf = async (saleId: string) => (await rowsOf(tables.sales)).find((r) => r.id === saleId) as Record<string, unknown>;

const setUnitField = async (productId: string, data: Record<string, unknown>, unit = unitId) =>
  put(tables.productUnits, String((await unitRow(productId, unit)).id), data);
async function newProduct(nextExpiryDate?: string, unit = unitId): Promise<string> {
  const product = await post(tables.products, { name: `Produto ${++seq}`, usageType: 'Sale' });
  expect(product.status).toBe(201);
  const productId = product.body.data.id as string;
  await systemStockEntry(user.id, tables.stockMovements, { productId, unitId: unit, type: 'In', quantity: 10 });
  if (nextExpiryDate) expect((await setUnitField(productId, { nextExpiryDate }, unit)).status).toBe(200);
  return productId;
}
async function newSale(unit = unitId): Promise<string> {
  const sale = await post(tables.sales, { unitId: unit, date: '2027-01-31', status: 'Draft', simpleCustomer: true, simpleCustomerName: 'Ana Souza' });
  expect(sale.status).toBe(201);
  return sale.body.data.id;
}
const addItem = (saleId: string, productId: string, quantity = 2) =>
  post(tables.saleItems, { saleId, type: 'Product', productId, description: 'Item', quantity, unitPrice: 50 });
const finalize = (saleId: string) => put(tables.sales, saleId, { status: 'Finalized' });

function expectExpired(res: request.Response, productId: string) {
  expect(res.status).toBe(400);
  const body = JSON.stringify(res.body);
  for (const part of ['PRODUCT_EXPIRED', productId, unitId, '"nextExpiryDate":"2027-01-31"', '31/01/2027']) expect(body).toContain(part);
}

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'Dona', username: 'vencido', email: 'vencido@test.local', password: 'x', role: 'USER' } });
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
    services: await byName('services'),
    packages: await byName('packages'),
  };
  expect((await put(tables.units, unitId, { timeZone: 'America/Sao_Paulo' })).status).toBe(200);
  const other = await post(tables.units, { name: 'Filial', timeZone: 'America/Sao_Paulo' });
  expect(other.status).toBe(201);
  otherUnitId = other.body.data.id;
}, 120000);
afterEach(() => jest.restoreAllMocks());
afterAll(async () => {
  await prisma.$disconnect();
});

describe('CP-7 e CP-9 — campos da linha de estoque', () => {
  it('mínimo inteiro grava; negativo e decimal dão 400 e o anterior fica; nulo limpa (critério 12)', async () => {
    const productId = await newProduct();
    expect((await setUnitField(productId, { reorderPoint: 3 })).status).toBe(200);
    expect((await setUnitField(productId, { reorderPoint: -1 })).status).toBe(400);
    const decimal = await setUnitField(productId, { reorderPoint: 2.5 });
    expect(decimal.status).toBe(400);
    expect(JSON.stringify(decimal.body)).toContain('REORDER_POINT_INVALID');
    expect((await unitRow(productId)).reorderPoint).toBe(3);
    expect((await setUnitField(productId, { reorderPoint: null })).status).toBe(200);
    expect((await unitRow(productId)).reorderPoint ?? null).toBeNull();
  });

  it('linha que já tinha decimal gravado aceita mudar só a validade', async () => {
    const productId = await newProduct();
    const row = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: String((await unitRow(productId)).id) } });
    await prisma.dynamicTableData.update({ where: { id: row.id }, data: { data: { ...(row.data as object), reorderPoint: 2.5 } } });
    expect((await setUnitField(productId, { nextExpiryDate: '2027-06-30' })).status).toBe(200);
  });

  it('validade em dia que não existe dá 400 e a anterior fica (critério 14)', async () => {
    const productId = await newProduct('2027-01-31');
    expect((await setUnitField(productId, { nextExpiryDate: '2027-02-30' })).status).toBe(400);
    expect(String((await unitRow(productId)).nextExpiryDate).slice(0, 10)).toBe('2027-01-31');
  });
});

describe('CP-11 — produto vencido na venda', () => {
  it('vende no dia da validade e recusa no dia seguinte, sem item nem reserva (critério 35)', async () => {
    const productId = await newProduct('2027-01-31');
    const saleId = await newSale();
    at(DAY_31);
    expect((await addItem(saleId, productId, 1)).status).toBe(201);
    at(DAY_1);
    expectExpired(await addItem(saleId, productId, 1), productId);
    expect(await itemsOf(productId)).toHaveLength(1);
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 1 });
  });

  it('rascunho de antes do vencimento não finaliza; com a validade corrigida, finaliza (critério 36)', async () => {
    const productId = await newProduct('2027-01-31');
    const saleId = await newSale();
    at(DAY_31);
    expect((await addItem(saleId, productId)).status).toBe(201);
    at(DAY_1);
    const [movements, entries] = [(await rowsOf(tables.stockMovements)).length, await prisma.journalEntry.count()];
    expectExpired(await finalize(saleId), productId);
    expect((await saleOf(saleId)).status).toBe('Draft');
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 2 });
    expect([(await rowsOf(tables.stockMovements)).length, await prisma.journalEntry.count()]).toEqual([movements, entries]);

    expect((await setUnitField(productId, { nextExpiryDate: '2027-06-30' })).status).toBe(200);
    expect((await finalize(saleId)).status).toBe(200);
    expect(await stockOf(productId)).toEqual({ stock: 8, reserved: 0 });
  });

  it('aumentar a quantidade ou trocar para o vencido é recusado; diminuir e apagar passam (critério 37)', async () => {
    const [vencido, bom] = [await newProduct('2027-01-31'), await newProduct()];
    const saleId = await newSale();
    at(DAY_31);
    const item = await addItem(saleId, vencido, 1);
    const outro = await addItem(saleId, bom, 1);
    at(DAY_1);
    expectExpired(await put(tables.saleItems, item.body.data.id, { quantity: 3 }), vencido);
    expect((await itemsOf(vencido)).map((r) => r.quantity)).toEqual([1]);
    expectExpired(await put(tables.saleItems, outro.body.data.id, { productId: vencido }), vencido);
    at(DAY_31);
    expect((await put(tables.saleItems, item.body.data.id, { quantity: 3 })).status).toBe(200);
    at(DAY_1);
    expect((await put(tables.saleItems, item.body.data.id, { quantity: 1 })).status).toBe(200);
    expect((await del(tables.saleItems, item.body.data.id)).status).toBe(204);
  });

  it('a validade é a da unidade da venda (critério 38)', async () => {
    const productId = await newProduct('2027-01-31');
    await systemStockEntry(user.id, tables.stockMovements, { productId, unitId: otherUnitId, type: 'In', quantity: 10 });
    expect((await setUnitField(productId, { nextExpiryDate: '2027-12-31' }, otherUnitId)).status).toBe(200);
    const [here, there] = [await newSale(), await newSale(otherUnitId)];
    at(DAY_1);
    expect((await addItem(there, productId)).status).toBe(201);
    expectExpired(await addItem(here, productId), productId);
  });

  it('sem validade ou com a validade limpa, entra e finaliza como antes (critério 39)', async () => {
    const [sem, limpa] = [await newProduct(), await newProduct('2027-01-31')];
    expect((await setUnitField(limpa, { nextExpiryDate: null })).status).toBe(200);
    const saleId = await newSale();
    at(DAY_1);
    for (const p of [sem, limpa]) expect((await addItem(saleId, p)).status).toBe(201);
    expect((await finalize(saleId)).status).toBe(200);
  });

  it('venda finalizada antes do vencimento recebe e devolve depois dele (critério 40)', async () => {
    const productId = await newProduct('2027-01-31');
    const [paga, devolvida] = [await newSale(), await newSale()];
    at(DAY_31);
    for (const s of [paga, devolvida]) {
      expect((await addItem(s, productId)).status).toBe(201);
      expect((await finalize(s)).status).toBe(200);
    }
    at(DAY_1);
    const pay = await request(app).post('/api/sales/pay').set(authHeader(user)).send({ tableId: tables.sales, saleId: paga, paymentMethod: 'Cash' });
    expect([pay.status, (await saleOf(paga)).paymentStatus]).toEqual([200, 'Paid']);
    const back = await request(app).post('/api/sales/return').set(authHeader(user)).send({ tableId: tables.sales, saleId: devolvida, reason: 'Cliente devolveu' });
    expect([back.status, (await saleOf(devolvida)).status]).toEqual([200, 'Returned']);
    expect(await stockOf(productId)).toEqual({ stock: 8, reserved: 0 });
    expect(String((await unitRow(productId)).nextExpiryDate).slice(0, 10)).toBe('2027-01-31');
    expectExpired(await addItem(await newSale(), productId), productId);
  });

  it('corrigir a validade e finalizar juntos: ou recusa sem efeito, ou finaliza com a baixa (critério 41)', async () => {
    const productId = await newProduct('2027-01-31');
    const saleId = await newSale();
    at(DAY_31);
    expect((await addItem(saleId, productId)).status).toBe(201);
    at(DAY_1);
    const [, done] = await Promise.all([setUnitField(productId, { nextExpiryDate: '2027-06-30' }), finalize(saleId)]);
    const finalized = done.status === 200;
    expect([200, 400]).toContain(done.status);
    expect((await saleOf(saleId)).status).toBe(finalized ? 'Finalized' : 'Draft');
    expect(await stockOf(productId)).toEqual(finalized ? { stock: 8, reserved: 0 } : { stock: 10, reserved: 2 });
  });

  describe('unidade sem fuso cadastrado, com o processo em UTC (como em produção)', () => {
    const originalTz = process.env.TZ;
    let bareUnitId: string;

    beforeAll(async () => {
      process.env.TZ = 'UTC';
      const bare = await post(tables.units, { name: 'Sem fuso' });
      expect(bare.status).toBe(201);
      bareUnitId = bare.body.data.id;
      expect((await rowsOf(tables.units)).find((r) => r.id === bareUnitId)?.timeZone ?? null).toBeNull();
    });
    afterAll(() => {
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    });

    it('às 21h30 do dia da validade ainda vende: vale o fuso padrão da borda, não o do processo', async () => {
      const productId = await newProduct('2027-01-31', bareUnitId);
      const saleId = await newSale(bareUnitId);
      at('2027-02-01T00:30:00.000Z');
      expect((await addItem(saleId, productId, 1)).status).toBe(201);
      expect((await finalize(saleId)).status).toBe(200);
    });

    it('à meia-noite do dia seguinte no fuso padrão recusa', async () => {
      const productId = await newProduct('2027-01-31', bareUnitId);
      const saleId = await newSale(bareUnitId);
      at(DAY_1);
      const res = await addItem(saleId, productId, 1);
      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).toContain('PRODUCT_EXPIRED');
    });

    it('a venda inteira por POST /api/sales segue o mesmo padrão', async () => {
      const productId = await newProduct('2027-01-31', bareUnitId);
      const createSale = () =>
        request(app)
          .post('/api/sales')
          .set(authHeader(user))
          .send({
            attemptKey: randomUUID(),
            salesTableId: tables.sales,
            saleItemsTableId: tables.saleItems,
            sale: { unitId: bareUnitId, date: '2027-01-31', simpleCustomer: true, simpleCustomerName: 'Ana Souza' },
            items: [{ type: 'Product', productId, description: 'Item', quantity: 1, unitPrice: 50 }],
            finalize: true,
          });
      at('2027-02-01T00:30:00.000Z');
      expect((await createSale()).status).toBe(201);
      at(DAY_1);
      const refused = await createSale();
      expect(refused.status).toBe(400);
      expect(JSON.stringify(refused.body)).toContain('PRODUCT_EXPIRED');
    });
  });

  it('serviço ligado a produto vencido vende normalmente (critério 42)', async () => {
    const productId = await newProduct('2027-01-31');
    const service = await post(tables.services, { name: 'Corte', category: 'Hair', duration: 30, price: 80, associatedProducts: [productId] });
    expect(service.status).toBe(201);
    const saleId = await newSale();
    at(DAY_1);
    expect((await post(tables.saleItems, { saleId, type: 'Service', serviceId: service.body.data.id, description: 'Corte', quantity: 1, unitPrice: 80 })).status).toBe(201);
    expect((await finalize(saleId)).status).toBe(200);
  });
});
