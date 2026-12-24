/**
 * GET /api/product-catalog/lookup, pela API real (BE-INCR-CADASTRO-PRODUTO, CP-12; critérios 15 a 17 e 19 a 21).
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { systemStockEntry } from '@test/helpers/stockEntry';

const app = makeApp();
const EAN = '7891000315507';

interface Account {
  user: { id: string; username: string };
  unitId: string;
  tables: Record<string, string>;
}
let dona: Account;
let vizinha: Account;

async function account(username: string): Promise<Account> {
  const u = await prisma.user.create({ data: { name: username, username, email: `${username}@test.local`, password: 'x', role: 'USER' } });
  const user = { id: u.id, username: u.username };
  const res = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
  expect(res.status).toBe(201);
  const tables: Record<string, string> = {};
  for (const n of ['products', 'productUnits', 'stockMovements']) {
    tables[n] = (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
  }
  return { user, unitId: res.body.data.unitId, tables };
}
async function created(a: Account, table: string, data: Record<string, unknown>): Promise<string> {
  const res = await request(app).post(`/api/dynamic-tables/${a.tables[table]}/data`).set(authHeader(a.user)).send({ data });
  expect({ status: res.status, corpo: res.status === 201 ? '' : JSON.stringify(res.body) }).toEqual({ status: 201, corpo: '' });
  return res.body.data.id;
}
const product = (a: Account, data: Record<string, unknown>) => created(a, 'products', { name: 'Shampoo', usageType: 'Sale', ...data });
const lookup = (a: Account, query: Record<string, string>) => request(app).get('/api/product-catalog/lookup').query(query).set(authHeader(a.user));
const productUnitOf = (a: Account, productId: string) =>
  prisma.dynamicTableData.findMany({ where: { dynamicTableId: a.tables.productUnits } }).then((rows) => rows.find((r) => (r.data as Record<string, unknown>).productId === productId)!);

beforeAll(async () => {
  pushTestSchema();
  dona = await account('codigo-dona');
  vizinha = await account('codigo-vizinha');
}, 120000);
afterAll(async () => {
  await prisma.$disconnect();
});

describe('busca por código (CP-12)', () => {
  let shampoo: string;

  beforeAll(async () => {
    shampoo = await product(dona, { barcode: EAN, brand: 'Marca A' });
    await systemStockEntry(dona.user.id, dona.tables.stockMovements, { productId: shampoo, unitId: dona.unitId, type: 'In', quantity: 10 });
    const row = await productUnitOf(dona, shampoo);
    const data = { ...(row.data as Record<string, unknown>), salePrice: 49.9, reserved: 3, reorderPoint: 4, nextExpiryDate: '2099-12-31T00:00:00.000Z' };
    await prisma.dynamicTableData.update({ where: { id: row.id }, data: { data: data as object } });
  });

  it('acha pelo código de barras e traz a linha da unidade (critério 15)', async () => {
    const res = await lookup(dona, { code: ` ${EAN} `, unitId: dona.unitId });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      match: 'barcode',
      product: {
        id: shampoo, name: 'Shampoo', brand: 'Marca A', sku: null, barcode: EAN, unitOfMeasure: 'UN', usageType: 'Sale',
        isActive: true, variantGroup: null, color: null, size: null,
      },
      productUnit: {
        id: expect.any(String), unitId: dona.unitId, salePrice: 49.9, stock: 10, reserved: 3, available: 7, reorderPoint: 4,
        nextExpiryDate: '2099-12-31', expired: false,
      },
    });
    expect((await lookup(dona, { code: EAN })).body.data.productUnit).toBeNull();
  });

  it('diz que venceu, pelo dia escrito', async () => {
    const productId = await product(dona, { name: 'Creme', sku: 'VENCIDO-1' });
    await systemStockEntry(dona.user.id, dona.tables.stockMovements, { productId, unitId: dona.unitId, type: 'In', quantity: 1 });
    const row = await productUnitOf(dona, productId);
    await prisma.dynamicTableData.update({
      where: { id: row.id },
      data: { data: { ...(row.data as object), nextExpiryDate: '2020-01-31T00:00:00.000Z' } },
    });
    const res = await lookup(dona, { code: 'VENCIDO-1', unitId: dona.unitId });
    expect(res.body.data.productUnit).toMatchObject({ nextExpiryDate: '2020-01-31', expired: true });
  });

  it('sem código de barras igual, acha pelo código interno; sem nenhum, 404 PRODUCT_CODE_NOT_FOUND (critério 16)', async () => {
    const id = await product(dona, { name: 'Condicionador', sku: 'SH-01' });
    const res = await lookup(dona, { code: 'SH-01' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ match: 'sku', product: { id, sku: 'SH-01', barcode: null } });

    const nada = await lookup(dona, { code: 'SH-0' });
    expect(nada.status).toBe(404);
    expect(nada.body.code ?? nada.body.error?.code).toBe('PRODUCT_CODE_NOT_FOUND');
  });

  it('dois produtos com o mesmo código, como numa corrida: 409 com os candidatos e nenhum escolhido (critério 17)', async () => {
    const ids: string[] = [];
    for (const name of ['Gêmeo 1', 'Gêmeo 2']) {
      const row = await prisma.dynamicTableData.create({
        data: { dynamicTableId: dona.tables.products, data: { name, usageType: 'Sale', barcode: '96385074' } },
      });
      ids.push(row.id);
    }
    const res = await lookup(dona, { code: '96385074' });
    expect(res.status).toBe(409);
    const body = res.body.error ?? res.body;
    expect(body.code).toBe('PRODUCT_CODE_AMBIGUOUS');
    expect(body.details.candidates).toHaveLength(2);
    expect(body.details.candidates).toEqual(expect.arrayContaining(ids.map((id, i) => ({ id, name: `Gêmeo ${i + 1}`, match: 'barcode' }))));
  });

  it('código vazio, com 65 caracteres ou parâmetro desconhecido: 400; unidade de outra conta: 404 (critério 19)', async () => {
    expect((await lookup(dona, { code: '  ' })).status).toBe(400);
    expect((await lookup(dona, { code: 'x'.repeat(65) })).status).toBe(400);
    expect((await lookup(dona, { code: EAN, unidade: dona.unitId })).status).toBe(400);
    const alheia = await lookup(dona, { code: EAN, unitId: vizinha.unitId });
    expect(alheia.status).toBe(404);
    expect(JSON.stringify(alheia.body)).not.toContain('Shampoo');
  });

  it('código que só existe em outra conta é 404 (critério 20)', async () => {
    const res = await lookup(vizinha, { code: EAN });
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain('Shampoo');
  });

  it('produto inativo é achado e volta marcado (critério 21)', async () => {
    await product(dona, { name: 'Antigo', sku: 'INATIVO-1', isActive: false });
    const res = await lookup(dona, { code: 'INATIVO-1' });
    expect(res.status).toBe(200);
    expect(res.body.data.product.isActive).toBe(false);
  });

  it('com 5.000 produtos, 20 buscas ficam em p95 de até 500 ms', async () => {
    await prisma.dynamicTableData.createMany({
      data: Array.from({ length: 5000 }, (_, i) => ({
        dynamicTableId: vizinha.tables.products,
        data: { name: `Item ${i}`, usageType: 'Sale', sku: `CARGA-${i}` },
      })),
    });
    const times: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const start = performance.now();
      expect((await lookup(vizinha, { code: `CARGA-${i * 250}`, unitId: vizinha.unitId })).status).toBe(200);
      times.push(performance.now() - start);
    }
    expect(times.sort((a, b) => a - b)[18]).toBeLessThanOrEqual(500);
  }, 60000);
});
