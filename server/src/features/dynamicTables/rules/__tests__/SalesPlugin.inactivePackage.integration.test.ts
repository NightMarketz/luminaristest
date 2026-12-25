/**
 * Pacote inativo na venda, pela API real (L-20261222-180614-e5ef).
 * Só a entrada (item novo ou troca do pacote) é recusada: o item já gravado muda a quantidade, finaliza, cancela e devolve.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';

const app = makeApp();
let user: { id: string; username: string };
let unitId: string;
let customerId: string;
let tables: Record<'packages' | 'sales' | 'saleItems' | 'customers', string>;
let seq = 0;

const post = (tableId: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(user)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user)).send({ data });
const deactivate = async (packageId: string) => expect((await put(tables.packages, packageId, { active: false })).status).toBe(200);

async function newPackage(): Promise<string> {
  const pkg = await post(tables.packages, { name: `Pacote ${++seq}`, price: 320 });
  expect(pkg.status).toBe(201);
  return pkg.body.data.id;
}
async function newSale(): Promise<string> {
  const sale = await post(tables.sales, { unitId, date: '2026-10-19', status: 'Draft', customerId });
  expect(sale.status).toBe(201);
  return sale.body.data.id;
}
const addItem = (saleId: string, packageId: string) =>
  post(tables.saleItems, { saleId, type: 'Package', packageId, description: 'Pacote', quantity: 1, unitPrice: 320 });

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'Dona', username: 'pkg-inativo', email: 'pkg-inativo@test.local', password: 'x', role: 'USER' } });
  user = { id: u.id, username: u.username };
  const created = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
  expect(created.status).toBe(201);
  unitId = created.body.data.unitId;
  const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
  tables = { packages: await byName('packages'), sales: await byName('sales'), saleItems: await byName('saleItems'), customers: await byName('customers') };
  const customer = await post(tables.customers, { name: 'Cliente', email: 'cliente-pkg@test.local' });
  expect(customer.status).toBe(201);
  customerId = customer.body.data.id;
}, 120000);
afterAll(async () => {
  await prisma.$disconnect();
});

describe('pacote inativo na venda', () => {
  it('item novo com pacote inativo é recusado com 400 e não grava', async () => {
    const packageId = await newPackage();
    const saleId = await newSale();
    await deactivate(packageId);

    const res = await addItem(saleId, packageId);

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('PACKAGE_INACTIVE');
    const items = await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tables.saleItems, deletedAt: null } });
    expect(items.filter((r) => (r.data as { saleId?: string }).saleId === saleId)).toEqual([]);
  });

  it('trocar o pacote de um item por um inativo é recusado', async () => {
    const [ativo, inativo] = [await newPackage(), await newPackage()];
    const item = await addItem(await newSale(), ativo);
    expect(item.status).toBe(201);
    await deactivate(inativo);

    const res = await put(tables.saleItems, item.body.data.id, { packageId: inativo });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('PACKAGE_INACTIVE');
  });

  it('item já gravado: muda a quantidade reenviando o pacote, finaliza e devolve depois da inativação', async () => {
    const packageId = await newPackage();
    const saleId = await newSale();
    const item = await addItem(saleId, packageId);
    expect(item.status).toBe(201);
    await deactivate(packageId);

    expect((await put(tables.saleItems, item.body.data.id, { packageId, quantity: 2 })).status).toBe(200);
    expect((await put(tables.sales, saleId, { status: 'Finalized' })).status).toBe(200);
    const ret = await request(app).post('/api/sales/return').set(authHeader(user)).send({ tableId: tables.sales, saleId });
    expect(ret.status).toBe(200);
  });

  it('item já gravado: a venda cancela depois da inativação', async () => {
    const packageId = await newPackage();
    const saleId = await newSale();
    expect((await addItem(saleId, packageId)).status).toBe(201);
    await deactivate(packageId);

    expect((await put(tables.sales, saleId, { status: 'Cancelled' })).status).toBe(200);
  });
});
