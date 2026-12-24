/**
 * Inativar e reativar produto, pela API real (BE-INCR-CADASTRO-PRODUTO, CP-1 e CP-4; critérios 1, 5 e 6).
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { systemStockEntry } from '@test/helpers/stockEntry';

const app = makeApp();
let user: { id: string; username: string };
let unitId: string;
const tables: Record<string, string> = {};
let seq = 0;

const post = (table: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tables[table]}/data`).set(authHeader(user)).send({ data });
const put = (table: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tables[table]}/data/${dataId}`).set(authHeader(user)).send({ data });
const dataOf = async (id: string) => (await prisma.dynamicTableData.findUniqueOrThrow({ where: { id } })).data as Record<string, unknown>;
async function created(table: string, data: Record<string, unknown>): Promise<string> {
  const res = await post(table, data);
  expect({ status: res.status, erro: res.body.error && JSON.stringify(res.body) }).toEqual({ status: 201, erro: undefined });
  return res.body.data.id;
}
const newProduct = () => created('products', { name: `Produto ${++seq}`, usageType: 'Sale' });
const service = (associatedProducts: string[], extra: Record<string, unknown> = {}) =>
  created('services', { name: `Serviço ${++seq}`, category: 'Cabelo', price: 80, duration: 30, associatedProducts, ...extra });
/** Tudo o que inativar não pode mudar: linhas de estoque, vendas e itens, com id e conteúdo. */
const vizinhos = async () =>
  prisma.dynamicTableData.findMany({
    where: { dynamicTableId: { in: [tables.productUnits, tables.sales, tables.saleItems] } },
    select: { id: true, data: true, deletedAt: true },
    orderBy: { id: 'asc' },
  });

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'Dona', username: 'catalogo', email: 'catalogo@test.local', password: 'x', role: 'USER' } });
  user = { id: u.id, username: u.username };
  const res = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
  expect(res.status).toBe(201);
  unitId = res.body.data.unitId;
  for (const n of ['products', 'productUnits', 'stockMovements', 'sales', 'saleItems', 'services']) {
    tables[n] = (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
  }
}, 120000);
afterAll(async () => {
  await prisma.$disconnect();
});

describe('CP-4 — inativar e reativar', () => {
  it('com 2 vendas e saldo 7, inativa sem mudar venda, saldo nem linha de estoque; reativar volta igual (critérios 1 e 6)', async () => {
    const productId = await newProduct();
    await systemStockEntry(user.id, tables.stockMovements, { productId, unitId, type: 'In', quantity: 9 });
    for (let i = 0; i < 2; i += 1) {
      const saleId = await created('sales', { unitId, date: '2026-10-19', status: 'Draft', simpleCustomer: true, simpleCustomerName: 'Ana' });
      await created('saleItems', { saleId, type: 'Product', productId, description: 'Item', quantity: 1, unitPrice: 50 });
      expect((await put('sales', saleId, { status: 'Finalized' })).status).toBe(200);
    }
    const antes = await vizinhos();
    const produtoAntes = await dataOf(productId);

    expect((await put('products', productId, { isActive: false })).status).toBe(200);
    expect(await dataOf(productId)).toEqual({ ...produtoAntes, isActive: false });
    expect(await vizinhos()).toEqual(antes);
    expect(antes.map((r) => r.data as Record<string, unknown>).find((d) => d.productId === productId && 'stock' in d)).toMatchObject({ stock: 7 });

    expect((await put('products', productId, { isActive: true })).status).toBe(200);
    expect(await dataOf(productId)).toEqual(produtoAntes);
    expect(await vizinhos()).toEqual(antes);
  });

  it('produto de serviço ativo não inativa: PRODUCT_IN_SERVICE com o nome do serviço; com o serviço inativo, inativa (critério 5)', async () => {
    const productId = await newProduct();
    const outro = await newProduct();
    const serviceId = await service([outro, productId]);
    const { name } = await dataOf(serviceId);

    const res = await put('products', productId, { isActive: false });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('PRODUCT_IN_SERVICE');
    expect(JSON.stringify(res.body)).toContain(String(name));
    expect((await dataOf(productId)).isActive).toBe(true);

    expect((await put('services', serviceId, { isActive: false })).status).toBe(200);
    expect((await put('products', productId, { isActive: false })).status).toBe(200);
  });

  it('com mais de 5 serviços, cita 5 e conta o resto; outro campo do produto segue editável', async () => {
    const productId = await newProduct();
    for (let i = 0; i < 7; i += 1) await service([productId]);

    const res = await put('products', productId, { isActive: false });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('e mais 2');
    expect((await put('products', productId, { brand: 'Marca' })).status).toBe(200);
  });
});

describe('CP-13 a CP-15 — código de barras e unidade de medida', () => {
  it('código repetido é 400 e cita o campo; dígito errado é 400 BARCODE_INVALID, ao criar e ao editar (critério 18)', async () => {
    await created('products', { name: `Produto ${++seq}`, usageType: 'Sale', barcode: '7891000315507' });
    const outro = await newProduct();

    const repetido = await put('products', outro, { barcode: '7891000315507' });
    expect(repetido.status).toBe(400);
    expect(repetido.body.message ?? repetido.body.error?.message).toContain('Barcode');

    for (const res of [
      await put('products', outro, { barcode: '7891000315508' }),
      await post('products', { name: `Produto ${++seq}`, usageType: 'Sale', barcode: '7891000315508' }),
    ]) {
      expect(res.status).toBe(400);
      expect(res.body.code ?? res.body.error?.code).toBe('BARCODE_INVALID');
    }
    expect(await dataOf(outro)).not.toHaveProperty('barcode');
  });

  it('código com letra ou tamanho errado é 400', async () => {
    const productId = await newProduct();
    for (const barcode of ['789100031550A', '12345']) {
      expect((await put('products', productId, { barcode })).status).toBe(400);
    }
  });

  it('produto novo nasce em UN; com saldo 10, virar CX mantém o saldo e os movimentos; 7 caracteres é 400 (critério 22)', async () => {
    const productId = await newProduct();
    expect(await dataOf(productId)).toMatchObject({ unitOfMeasure: 'UN' });
    await systemStockEntry(user.id, tables.stockMovements, { productId, unitId, type: 'In', quantity: 10 });
    const rows = () =>
      prisma.dynamicTableData.findMany({
        where: { dynamicTableId: { in: [tables.productUnits, tables.stockMovements] } },
        select: { id: true, data: true },
        orderBy: { id: 'asc' },
      });
    const antes = await rows();

    expect((await put('products', productId, { unitOfMeasure: 'CX' })).status).toBe(200);
    expect(await dataOf(productId)).toMatchObject({ unitOfMeasure: 'CX' });
    expect(await rows()).toEqual(antes);
    expect(antes.map((r) => r.data as Record<string, unknown>).find((d) => d.productId === productId && 'stock' in d)).toMatchObject({ stock: 10 });

    expect((await put('products', productId, { unitOfMeasure: 'CAIXOTE' })).status).toBe(400);
  });
});
