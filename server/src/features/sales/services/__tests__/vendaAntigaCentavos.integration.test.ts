/**
 * CENTAVOS-EXATOS PR-4 — venda ANTIGA com fração de centavo, já lançada no razão pela conta de antes (soma em float, sem
 * arredondar a linha), e só depois paga, devolvida ou cancelada com o código novo. O total gravado não pode mudar: é o
 * valor que foi ao razão, e o reconcile lê esse total quando a ponte falha (dono, 2026-12-17).
 *
 * Venda: 2,5 × 33,33 + 1,25 × 2,66. Antes: 86,64999999999999 → 8665. Conta nova, por linha: 8333 + 333 = 8666.
 * A conta antiga entra trocando só as duas funções de `lib/saleLine` que o PR-4 criou; venda, razão e pontes são os reais.
 *
 * Roda um arquivo por vez: `npx jest <este caminho> --selectProjects integration --runInBand`.
 */
let contaAntiga = false;
jest.mock('@/lib/saleLine', () => {
  const real = jest.requireActual('@/lib/saleLine');
  return {
    ...real,
    saleLineCents: (q: number, p: number) => (contaAntiga ? q * p * 100 : real.saleLineCents(q, p)),
    saleTotalsCents: (itens: Array<Record<string, unknown>>, desconto: unknown) => {
      if (!contaAntiga) return real.saleTotalsCents(itens, desconto);
      const subtotal = itens.reduce((s, d) => s + Number(d.quantity || 1) * Number(d.unitPrice || 0), 0);
      const d = Number(desconto ?? 0) || 0;
      return { subtotalCents: subtotal * 100, discountCents: d * 100, totalCents: Math.max(0, subtotal - d) * 100 };
    },
  };
});

import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { runAccountingSyncReconcile } from '@/jobs/accountingSyncReconcile.job';
import type { UserContext } from '@/types/UserContext';
import { ApplicationFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';

const app = makeApp();
let user: { id: string; username: string };
let unitId: string;
let customerId: string;
let serviceId: string;
let tables: Record<'sales' | 'saleItems' | 'services' | 'customers' | 'units', string>;

const row = (t: keyof typeof tables, data: Record<string, unknown>) => prisma.dynamicTableData.create({ data: { dynamicTableId: tables[t], data: data as never } });

async function vendaFinalizada(): Promise<string> {
  const post = (t: keyof typeof tables, data: Record<string, unknown>) => request(app).post(`/api/dynamic-tables/${tables[t]}/data`).set(authHeader(user)).send({ data });
  const sale = await post('sales', { status: 'Draft', unitId, customerId, date: new Date().toISOString().slice(0, 10), paymentStatus: 'Pending' });
  expect(sale.status).toBe(201);
  const id: string = sale.body.data.id;
  for (const [quantity, unitPrice] of [[2.5, 33.33], [1.25, 2.66]]) {
    expect((await post('saleItems', { tableId: tables.sales, saleId: id, type: 'Service', serviceId, quantity, unitPrice })).status).toBe(201);
  }
  const fin = await request(app).put(`/api/dynamic-tables/${tables.sales}/data/${id}`).set(authHeader(user)).send({ data: { status: 'Finalized' } });
  expect({ status: fin.status, body: fin.status === 200 ? 'ok' : fin.body }).toEqual({ status: 200, body: 'ok' });
  return id;
}
const total = async (id: string) => ((await prisma.dynamicTableData.findUniqueOrThrow({ where: { id } })).data as Record<string, unknown>).totalAmount;
const ctx = () => ({ userId: user.id, id: user.id, username: user.username }) as UserContext;
const pagar = (id: string) => ApplicationFactory.getInstance().getRegisterPaymentService().registerPayment(ctx(), { tableId: tables.sales, saleId: id, paymentMethod: 'Pix' });
const devolver = (id: string) => ApplicationFactory.getInstance().getSalesCancellationService().return_(ctx(), { tableId: tables.sales, saleId: id, reason: 'teste' });
const cancelar = (id: string) => ApplicationFactory.getInstance().getSalesCancellationService().cancel(ctx(), { tableId: tables.sales, saleId: id, reason: 'teste' });

async function razao(id: string) {
  const es = await prisma.journalEntry.findMany({ where: { userId: user.id }, include: { postings: { include: { account: true } } }, orderBy: { createdAt: 'asc' } });
  const ids = new Set(es.filter((e) => e.sourceId === id).map((e) => e.id));
  const meus = es.filter((e) => e.sourceId === id || (!!e.sourceId && ids.has(e.sourceId)));
  const aReceber = meus.flatMap((e) => e.postings).filter((p) => p.account.code === '1.1.2.01').reduce((t, p) => t + Number(p.debitCents) - Number(p.creditCents), 0);
  return { lancamentos: meus.map((e) => [e.sourceType, e.postings.reduce((t, p) => t + Number(p.debitCents), 0)]), aReceber };
}

describe('CENTAVOS-EXATOS PR-4 — venda antiga finalizada mantém o total lançado', () => {
  beforeAll(async () => {
    pushTestSchema();
    const u = await prisma.user.create({ data: { name: 'va', username: 'venda-antiga', email: 'venda-antiga@test.local', password: 'x', role: 'USER' } });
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
    serviceId = (await row('services', { name: 'Escova', price: 100 })).id;
  }, 120000);
  afterAll(async () => { await prisma.$disconnect(); });

  /** A ponte contábil falha depois da gravação; a venda fica para o reconcile. */
  async function comPonteForaDoAr(agir: (id: string) => Promise<unknown>, id: string) {
    const spy = jest.spyOn(ApplicationFactory.getInstance().getAccountingSyncService(), 'sync').mockRejectedValue(new Error('ponte fora do ar'));
    try {
      await agir(id);
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  }

  it.each([
    { caso: 'paga', agir: pagar, ponteFalha: false, lancamento: 'sale.settled' },
    { caso: 'devolvida', agir: devolver, ponteFalha: false, lancamento: 'sale.returned' },
    { caso: 'cancelada', agir: cancelar, ponteFalha: false, lancamento: 'reversal' },
    { caso: 'paga, a ponte falha e o reconcile refaz', agir: pagar, ponteFalha: true, lancamento: 'sale.settled' },
    { caso: 'devolvida, a ponte falha e o reconcile refaz', agir: devolver, ponteFalha: true, lancamento: 'sale.returned' },
  ])('$caso: total 86,65, razão 8665 e A Receber em zero', async ({ agir, ponteFalha, lancamento }) => {
    contaAntiga = true;
    const id = await vendaFinalizada();
    expect({ total: await total(id), ...(await razao(id)) }).toEqual({ total: 86.65, lancamentos: [['sale.finalized', 8665]], aReceber: 8665 });

    contaAntiga = false;
    if (ponteFalha) {
      await comPonteForaDoAr(agir, id);
      expect((await razao(id)).aReceber).toBe(8665);
      await runAccountingSyncReconcile();
    } else {
      await agir(id);
    }
    expect({ total: await total(id), ...(await razao(id)) }).toEqual({ total: 86.65, lancamentos: [['sale.finalized', 8665], [lancamento, 8665]], aReceber: 0 });
  }, 60000);

  it('controle: venda finalizada pela conta nova sai por linha, 86,66', async () => {
    contaAntiga = false;
    const id = await vendaFinalizada();
    expect({ total: await total(id), ...(await razao(id)) }).toEqual({ total: 86.66, lancamentos: [['sale.finalized', 8666]], aReceber: 8666 });
  }, 60000);
});
