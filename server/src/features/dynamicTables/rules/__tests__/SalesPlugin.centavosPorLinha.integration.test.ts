/**
 * CENTAVOS-EXATOS PR-4 (BRIEF item 14; F-CE-3 a) — o `SalesPlugin` arredonda cada linha da venda e soma centavos inteiros.
 * Via API real, irmão do `SalesPlugin.serviceQuantity.integration.test.ts` (mesmo preset do salão).
 *
 * Roda um arquivo por vez: `npx jest <este caminho> --selectProjects integration --runInBand`.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';

const app = makeApp();

type Actor = { id: string; username: string };
let user: Actor;
let unitId: string;
let serviceId: string;
let tables: Record<'services' | 'sales' | 'saleItems', string>;

const post = (tableId: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(user)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user)).send({ data });

/** 2,5 × 33,33 = 83,325 → 83,33 e 1,25 × 2,66 = 3,325 → 3,33. Por linha dá 86,66; somar antes de arredondar daria 86,65. */
async function draftSale(): Promise<string> {
  const sale = await post(tables.sales, { unitId, date: '2026-12-17', status: 'Draft', simpleCustomer: true, simpleCustomerName: 'Cliente CE PR-4' });
  expect(sale.status).toBe(201);
  for (const [quantity, unitPrice] of [[2.5, 33.33], [1.25, 2.66]]) {
    const item = await post(tables.saleItems, { saleId: sale.body.data.id, type: 'Service', serviceId, description: 'Escova', quantity, unitPrice });
    expect({ status: item.status, body: item.status === 201 ? 'ok' : item.body }).toEqual({ status: 201, body: 'ok' });
  }
  return sale.body.data.id;
}

/** Cabeçalho da venda como está gravado (depois do `afterUpdate`). */
async function saleHeader(saleId: string): Promise<Record<string, unknown>> {
  const row = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: saleId } });
  return row.data as Record<string, unknown>;
}

describe('SalesPlugin × centavos por linha (CENTAVOS-EXATOS PR-4, via API)', () => {
  beforeAll(async () => {
    pushTestSchema();
    const u = await prisma.user.create({ data: { name: 'Dona', username: 'ce-pr4-linha', email: 'ce-pr4-linha@test.local', password: 'x', role: 'USER' } });
    user = { id: u.id, username: u.username };
    const created = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
    expect(created.status).toBe(201);
    unitId = created.body.data.unitId;
    const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
    tables = { services: await byName('services'), sales: await byName('sales'), saleItems: await byName('saleItems') };

    const svc = await post(tables.services, { name: 'Escova', category: 'Cabelo', duration: 60, price: 100 });
    expect({ status: svc.status, body: svc.status === 201 ? 'ok' : svc.body }).toEqual({ status: 201, body: 'ok' });
    serviceId = svc.body.data.id;
  }, 120000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('finalizar grava a soma das linhas arredondadas (86,66, não 86,65)', async () => {
    const saleId = await draftSale();
    const fin = await put(tables.sales, saleId, { status: 'Finalized' });
    expect({ status: fin.status, body: fin.status === 200 ? 'ok' : fin.body }).toEqual({ status: 200, body: 'ok' });
    const header = await saleHeader(saleId);
    expect({ subtotal: header.subtotal, totalAmount: header.totalAmount }).toEqual({ subtotal: 86.66, totalAmount: 86.66 });
  });

  it('a guarda compara centavos: desconto igual ao subtotal passa, 1 centavo acima é recusado', async () => {
    const igual = await put(tables.sales, await draftSale(), { status: 'Finalized', discountAmount: 86.66 });
    expect({ status: igual.status, body: igual.status === 200 ? 'ok' : igual.body }).toEqual({ status: 200, body: 'ok' });
    const acima = await put(tables.sales, await draftSale(), { status: 'Finalized', discountAmount: 86.67 });
    expect(acima.status).toBe(400);
    expect(JSON.stringify(acima.body)).toContain('Desconto não pode ser maior que o subtotal');
  });
});
