/**
 * Devolução de venda PAGA (dono, chat, 17/12/2026: "Permitir devolver"; lacuna L-20261217-201606-cfda). Venda Finalized
 * e Paid pode ir a Returned; o valor fica credor em 1.1.2.01 (crédito do cliente) até o reembolso, como no D2-Q5/D2-Q5a.
 * Cancelar venda paga segue recusado. O reembolso em si e a devolução de pacote ficam fora.
 *
 * Tudo pelas rotas do navegador: PUT da venda, POST /api/sales/pay, /return e /cancel.
 * Roda um arquivo por vez: `npx jest <este caminho> --selectProjects integration --runInBand`.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { runAccountingSyncReconcile } from '@/jobs/accountingSyncReconcile.job';
import { ApplicationFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';

const app = makeApp();
let user: { id: string; username: string };
let unitId: string;
let customerId: string;
let serviceId: string;
let tables: Record<'sales' | 'saleItems' | 'services' | 'customers' | 'units', string>;

const row = (t: keyof typeof tables, data: Record<string, unknown>) => prisma.dynamicTableData.create({ data: { dynamicTableId: tables[t], data: data as never } });
const rota = (op: 'pay' | 'return' | 'cancel', saleId: string) =>
  request(app)
    .post(`/api/sales/${op}`)
    .set(authHeader(user))
    .send({ tableId: tables.sales, saleId, ...(op === 'pay' ? { paymentMethod: 'Pix' } : { reason: 'teste' }) });

async function vendaPaga(): Promise<string> {
  const post = (t: keyof typeof tables, data: Record<string, unknown>) => request(app).post(`/api/dynamic-tables/${tables[t]}/data`).set(authHeader(user)).send({ data });
  const sale = await post('sales', { status: 'Draft', unitId, customerId, date: new Date().toISOString().slice(0, 10), paymentStatus: 'Pending' });
  expect(sale.status).toBe(201);
  const id: string = sale.body.data.id;
  expect((await post('saleItems', { tableId: tables.sales, saleId: id, type: 'Service', serviceId, quantity: 1, unitPrice: 15 })).status).toBe(201);
  const fin = await request(app).put(`/api/dynamic-tables/${tables.sales}/data/${id}`).set(authHeader(user)).send({ data: { status: 'Finalized' } });
  expect(fin.status).toBe(200);
  const pay = await rota('pay', id);
  expect({ status: pay.status, body: pay.status === 200 ? 'ok' : pay.body }).toEqual({ status: 200, body: 'ok' });
  return id;
}
const venda = async (id: string) => {
  const d = (await prisma.dynamicTableData.findUniqueOrThrow({ where: { id } })).data as Record<string, unknown>;
  return { status: d.status, paymentStatus: d.paymentStatus, totalAmount: d.totalAmount };
};

/** Lançamentos da venda (e os que apontam para eles) e o saldo devedor de 1.1.2.01 em centavos. */
async function razao(id: string) {
  const es = await prisma.journalEntry.findMany({ where: { userId: user.id }, include: { postings: { include: { account: true } } }, orderBy: { createdAt: 'asc' } });
  const ids = new Set(es.filter((e) => e.sourceId === id).map((e) => e.id));
  const meus = es.filter((e) => e.sourceId === id || (!!e.sourceId && ids.has(e.sourceId)));
  const aReceber = meus.flatMap((e) => e.postings).filter((p) => p.account.code === '1.1.2.01').reduce((t, p) => t + Number(p.debitCents) - Number(p.creditCents), 0);
  return { lancamentos: meus.map((e) => [e.sourceType, e.status, e.postings.reduce((t, p) => t + Number(p.debitCents), 0)]), aReceber };
}

describe('Devolução de venda paga (L-20261217-201606-cfda)', () => {
  beforeAll(async () => {
    pushTestSchema();
    const u = await prisma.user.create({ data: { name: 'vp', username: 'venda-paga-devolucao', email: 'venda-paga-devolucao@test.local', password: 'x', role: 'USER' } });
    user = { id: u.id, username: u.username };
    expect((await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } })).status).toBe(201);
    const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
    tables = { sales: await byName('sales'), saleItems: await byName('saleItems'), services: await byName('services'), customers: await byName('customers'), units: await byName('units') };
    unitId = (await row('units', { name: 'Filial', cnpj: '11222333000181' })).id;
    await ApplicationFactory.getInstance().getPostingService().ensureChartOfAccounts(resolveAccountingScopeInternal({ userId: user.id }, unitId));
    const hoje = new Date();
    for (const i of [-1, 0, 1]) {
      const d = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + i, 1));
      await prisma.accountingPeriod.create({ data: { userId: user.id, unitId, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, status: 'OPEN', openedAt: new Date() } });
    }
    customerId = (await row('customers', { name: 'Ana', email: 'ana@test.local' })).id;
    serviceId = (await row('services', { name: 'Escova', price: 15 })).id;
  }, 120000);
  afterAll(async () => { await prisma.$disconnect(); });

  it('venda de 15,00 paga por Pix e devolvida: 200, Returned e 1.500 credor em 1.1.2.01 até o reembolso', async () => {
    const id = await vendaPaga();
    expect({ venda: await venda(id), ...(await razao(id)) }).toEqual({
      venda: { status: 'Finalized', paymentStatus: 'Paid', totalAmount: 15 },
      lancamentos: [['sale.finalized', 'Posted', 1500], ['sale.settled', 'Posted', 1500]],
      aReceber: 0,
    });

    const ret = await rota('return', id);
    expect({ status: ret.status, body: ret.status === 200 ? 'ok' : ret.body }).toEqual({ status: 200, body: 'ok' });
    expect({ venda: await venda(id), ...(await razao(id)) }).toEqual({
      venda: { status: 'Returned', paymentStatus: 'Paid', totalAmount: 15 },
      lancamentos: [['sale.finalized', 'Posted', 1500], ['sale.settled', 'Posted', 1500], ['sale.returned', 'Posted', 1500]],
      aReceber: -1500,
    });
  }, 60000);

  it('devolver de novo dá 400 e o reconcile não lança a devolução em dobro', async () => {
    const id = await vendaPaga();
    expect((await rota('return', id)).status).toBe(200);
    const depois = await razao(id);
    const outra = await rota('return', id);
    expect(outra.status).toBe(400);
    await runAccountingSyncReconcile();
    expect(await razao(id)).toEqual(depois);
    expect(depois.aReceber).toBe(-1500);
  }, 60000);

  it('cancelar venda paga segue em 400, sem mexer na venda nem no razão', async () => {
    const id = await vendaPaga();
    const antes = await razao(id);
    const res = await rota('cancel', id);
    expect({ status: res.status, message: res.body?.message }).toEqual({ status: 400, message: 'Venda paga não permite alteração de status (exceto finalizar).' });
    expect(await venda(id)).toEqual({ status: 'Finalized', paymentStatus: 'Paid', totalAmount: 15 });
    expect(await razao(id)).toEqual(antes);
  }, 60000);
});
