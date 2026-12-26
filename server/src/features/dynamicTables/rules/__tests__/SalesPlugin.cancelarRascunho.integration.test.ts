/**
 * Teste-guarda das lacunas L-20261222-123136-7c91 (`/api/sales/cancel` recusava o rascunho) e
 * L-20261223-040738-89ea (cancelar rascunho gravava movimento `In` de mercadoria que nunca saiu).
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { systemStockEntry } from '@test/helpers/stockEntry';
import { DynamicTableRepository } from '@/features/dynamicTables/repositories/DynamicTableRepository';

const app = makeApp();

type Actor = { id: string; username: string };
let user: Actor;
let unitId: string;
let tables: Record<'products' | 'productUnits' | 'stockMovements' | 'sales' | 'saleItems' | 'services' | 'appointments' | 'commissions', string>;
let seq = 0;

const post = (tableId: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(user)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user)).send({ data });
const transition = (action: 'cancel' | 'return', saleId: string) =>
  request(app).post(`/api/sales/${action}`).set(authHeader(user)).send({ tableId: tables.sales, saleId });

async function dataOf(id: string): Promise<Record<string, unknown>> {
  return (await prisma.dynamicTableData.findUniqueOrThrow({ where: { id } })).data as Record<string, unknown>;
}

async function rowsOf(tableId: string): Promise<Record<string, unknown>[]> {
  const rows = await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tableId, deletedAt: null } });
  return rows.map((r) => r.data as Record<string, unknown>);
}

async function stockOf(productId: string) {
  const d = (await rowsOf(tables.productUnits)).find((r) => r.productId === productId && r.unitId === unitId)!;
  return { stock: Number(d.stock ?? 0), reserved: Number(d.reserved ?? 0) };
}

/** Tudo o que um cancelamento de rascunho não pode criar. */
const sideEffects = async (saleId: string) => ({
  movimentos: (await rowsOf(tables.stockMovements)).filter((m) => m.sourceId === saleId).length,
  lancamentos: await prisma.journalEntry.count({ where: { sourceId: saleId } }),
  comissoes: (await rowsOf(tables.commissions)).filter((c) => c.saleId === saleId).length,
});
const NADA = { movimentos: 0, lancamentos: 0, comissoes: 0 };

async function newSale(extra: Record<string, unknown> = {}): Promise<string> {
  const sale = await post(tables.sales, { unitId, date: '2026-10-19', status: 'Draft', simpleCustomer: true, simpleCustomerName: 'Ana Souza', ...extra });
  expect(sale.status).toBe(201);
  return sale.body.data.id;
}

/** Produto com estoque 10 e um rascunho com 3 un. */
async function draft(extra: Record<string, unknown> = {}) {
  const product = await post(tables.products, { name: `Produto ${++seq}`, usageType: 'Sale' });
  expect(product.status).toBe(201);
  const productId = product.body.data.id as string;
  await systemStockEntry(user.id, tables.stockMovements, { productId, unitId, type: 'In', quantity: 10 });
  const saleId = await newSale(extra);
  expect((await post(tables.saleItems, { saleId, type: 'Product', productId, description: 'Item', quantity: 3, unitPrice: 50 })).status).toBe(201);
  return { productId, saleId };
}

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'Dona', username: 'canc-draft', email: 'canc-draft@test.local', password: 'x', role: 'USER' } });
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
    services: await byName('services'),
    appointments: await byName('appointments'),
    commissions: await byName('commissions'),
  };
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

jest.setTimeout(30_000);

describe('L-20261222-123136-7c91 / -040738-89ea — cancelar venda em rascunho', () => {
  it.each([
    ['POST /api/sales/cancel', (saleId: string) => transition('cancel', saleId)],
    ['PUT status=Cancelled', (saleId: string) => put(tables.sales, saleId, { status: 'Cancelled' })],
  ])('%s: solta a reserva e não cria movimento, lançamento nem comissão', async (_caminho, cancelar) => {
    const { productId, saleId } = await draft();
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 3 });

    const res = await cancelar(saleId);

    expect([res.status, (await dataOf(saleId)).status]).toEqual([200, 'Cancelled']);
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 0 });
    expect(await sideEffects(saleId)).toEqual(NADA);
  });

  it.each([
    ['POST /api/sales/return', (saleId: string) => transition('return', saleId)],
    ['PUT status=Returned', (saleId: string) => put(tables.sales, saleId, { status: 'Returned' })],
  ])('%s num rascunho é recusado: não houve entrega', async (_caminho, devolver) => {
    const { productId, saleId } = await draft();

    const res = await devolver(saleId);

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('Apenas uma venda Finalizada pode ser devolvida (estado atual: Draft).');
    expect([(await dataOf(saleId)).status, await stockOf(productId)]).toEqual(['Draft', { stock: 10, reserved: 3 }]);
    expect(await sideEffects(saleId)).toEqual(NADA);
  });

  it('rascunho com pagamento registrado: recusa como na venda paga', async () => {
    const { productId, saleId } = await draft({ paymentStatus: 'Paid', paymentMethod: 'Cash' });

    const res = await transition('cancel', saleId);

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('Venda paga não permite alteração de status (exceto finalizar).');
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 3 });
  });

  it('agendamento ligado ao rascunho é cancelado, como já fazia o PUT; o aceite de validade fica', async () => {
    const service = await post(tables.services, { name: 'Corte', category: 'Cabelo', price: 80, duration: 60 });
    expect(service.status).toBe(201);
    const saleId = await newSale();
    const item = await post(tables.saleItems, {
      saleId, type: 'Service', serviceId: service.body.data.id, description: 'Corte', quantity: 1, unitPrice: 80, requiresAppointment: true,
    });
    expect(item.status).toBe(201);
    const appointmentId = item.body.data.data.appointmentId as string;
    expect((await dataOf(appointmentId)).status).toBe('Scheduled');
    const aceite = await prisma.packageValidityAcceptance.create({
      data: {
        userId: user.id, unitId, saleId, customerId: 'c', packageId: 'p', saleDate: new Date('2026-10-19'), validityDays: 30,
        expiresOn: new Date('2026-11-18'), textVersion: 'v1', textShown: 't', textSha256: 'h', acceptedByUserId: user.id,
      },
    });

    expect((await transition('cancel', saleId)).status).toBe(200);

    expect((await dataOf(appointmentId)).status).toBe('Cancelled');
    expect(await prisma.packageValidityAcceptance.findUnique({ where: { id: aceite.id } })).not.toBeNull();
  });

  it('venda finalizada continua devolvendo o estoque com um movimento de entrada', async () => {
    const { productId, saleId } = await draft();
    expect((await put(tables.sales, saleId, { status: 'Finalized' })).status).toBe(200);

    expect((await transition('cancel', saleId)).status).toBe(200);

    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 0 });
    expect((await rowsOf(tables.stockMovements)).filter((m) => m.sourceId === saleId && m.type === 'In')).toHaveLength(1);
  });

  it('dois cancelamentos ao mesmo tempo: um efeito só', async () => {
    const { productId, saleId } = await draft();
    const original = DynamicTableRepository.prototype.findDataById;
    let presaLeu!: () => void;
    let liberar!: () => void;
    const presa = new Promise<void>((r) => (presaLeu = r));
    const solta = new Promise<void>((r) => (liberar = r));
    let leituras = 0;
    // A primeira leitura da venda fica presa enquanto o segundo cancelamento roda inteiro.
    const spy = jest.spyOn(DynamicTableRepository.prototype, 'findDataById').mockImplementation(async function (this: DynamicTableRepository, id: string) {
      const row = await original.call(this, id);
      if (id === saleId && ++leituras === 1) {
        presaLeu();
        await solta;
      }
      return row;
    });
    try {
      const primeiro = transition('cancel', saleId).then((r) => r);
      await presa;
      const segundo = await transition('cancel', saleId);
      liberar();

      expect([(await primeiro).status, segundo.status].sort()).toEqual([200, 400]);
    } finally {
      liberar();
      spy.mockRestore();
    }
    expect(await stockOf(productId)).toEqual({ stock: 10, reserved: 0 });
    expect(await sideEffects(saleId)).toEqual(NADA);
  });
});
