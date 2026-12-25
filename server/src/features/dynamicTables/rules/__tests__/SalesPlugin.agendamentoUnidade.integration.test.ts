/**
 * Trocar a unidade de um rascunho (ou mover o item) com serviço agendado na unidade antiga: a mesma recusa da inclusão.
 * Antes, o PUT passava e a venda finalizava na unidade nova com o agendamento na antiga.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';

const app = makeApp();
const RECUSA = 'Agendamento pertence a outra unidade da venda.';

let user: { id: string; username: string };
let matriz: string;
let filial: string;
let tables: Record<'units' | 'sales' | 'saleItems' | 'services' | 'appointments', string>;

const post = (tableId: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(user)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user)).send({ data });
const dataOf = async (id: string) => (await prisma.dynamicTableData.findUniqueOrThrow({ where: { id } })).data as Record<string, unknown>;

async function newSale(unitId: string): Promise<string> {
  const sale = await post(tables.sales, { unitId, date: '2026-10-19', status: 'Draft', simpleCustomer: true, simpleCustomerName: 'Ana Souza' });
  expect(sale.status).toBe(201);
  return sale.body.data.id;
}

/** Rascunho na Matriz com um serviço; `agendado` cria o agendamento (na Matriz) pela inclusão. */
async function draft(agendado = true) {
  const service = await post(tables.services, { name: 'Corte', category: 'Cabelo', price: 80, duration: 60 });
  expect(service.status).toBe(201);
  const saleId = await newSale(matriz);
  const item = await post(tables.saleItems, {
    saleId, type: 'Service', serviceId: service.body.data.id, description: 'Corte', quantity: 1, unitPrice: 80, requiresAppointment: agendado,
  });
  expect(item.status).toBe(201);
  return { saleId, itemId: item.body.data.id as string, appointmentId: item.body.data.data.appointmentId as string | undefined };
}

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'Dona', username: 'agenda-un', email: 'agenda-un@test.local', password: 'x', role: 'USER' } });
  user = { id: u.id, username: u.username };
  const created = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
  expect(created.status).toBe(201);
  matriz = created.body.data.unitId;
  const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
  tables = {
    units: await byName('units'),
    sales: await byName('sales'),
    saleItems: await byName('saleItems'),
    services: await byName('services'),
    appointments: await byName('appointments'),
  };
  const nova = await post(tables.units, { name: 'Filial' });
  expect(nova.status).toBe(201);
  filial = nova.body.data.id;
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

jest.setTimeout(30_000);

describe('serviço agendado não muda de unidade', () => {
  it.each([
    ['só a unidade', {}],
    ['unidade e finalizar no mesmo PUT', { status: 'Finalized' }],
  ])('cabeçalho, %s: recusa e nada muda', async (_caso, extra) => {
    const { saleId, appointmentId } = await draft();
    // Agendamento concluído: sem a recusa, o finalizar passaria.
    await prisma.dynamicTableData.update({ where: { id: appointmentId! }, data: { data: { ...(await dataOf(appointmentId!)), status: 'Completed' } as object } });
    const res = await put(tables.sales, saleId, { unitId: filial, ...extra });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain(RECUSA);
    expect(await dataOf(saleId)).toMatchObject({ unitId: matriz, status: 'Draft' });
  });

  it('item movido para o rascunho de outra unidade: recusa e fica onde estava', async () => {
    const { saleId, itemId } = await draft();
    const res = await put(tables.saleItems, itemId, { saleId: await newSale(filial) });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain(RECUSA);
    expect((await dataOf(itemId)).saleId).toBe(saleId);
  });

  it('cancelar no mesmo PUT não é travado', async () => {
    const { saleId, appointmentId } = await draft();
    expect((await put(tables.sales, saleId, { unitId: filial, status: 'Cancelled' })).status).toBe(200);
    expect((await dataOf(appointmentId!)).status).toBe('Cancelled');
  });

  it('serviço sem agendamento ligado troca de unidade', async () => {
    const { saleId, appointmentId } = await draft(false);
    expect(appointmentId).toBeFalsy();
    expect((await put(tables.sales, saleId, { unitId: filial })).status).toBe(200);
    expect((await dataOf(saleId)).unitId).toBe(filial);
  });
});
