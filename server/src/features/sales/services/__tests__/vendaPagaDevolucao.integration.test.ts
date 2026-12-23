/**
 * Devolução de venda PAGA (dono, chat, 17/12/2026: "Permitir devolver"; lacuna L-20261217-201606-cfda). Venda Finalized
 * e Paid pode ir a Returned; o valor fica credor em 1.1.2.01 (crédito do cliente) até o reembolso, como no D2-Q5/D2-Q5a.
 * Cancelar venda paga segue recusado. O reembolso em si e a devolução de pacote ficam fora.
 * Laudo r1 do #1680: venda com pacote (A1) e consumo com saldo de pacote (P2) seguem barrados com mensagem clara; o
 * reconcile e o backfill cobrem a venda Returned+Paid (M1). A2 (dono, 17/12/2026, "Anular o recebimento"): cartão
 * devolvido antes do crédito da adquirente tem o recebimento anulado e fica fora da base do Simples pelo caixa.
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
import { AccountingSyncService } from '@/features/accounting/services/AccountingSyncService';
import { ReceitaFiscalRecebimentoService } from '@/features/accounting/services/ReceitaFiscalRecebimentoService';
import { backfillRecebimentos } from '@/features/accounting/services/bridges/ReceitaFiscalRecebimentoBridge';
import { MSG_DEVOLUCAO_PACOTE, MSG_DEVOLUCAO_SALDO_PACOTE } from '@/features/accounting/services/bridges/SaleReturnGuard';

const app = makeApp();
let user: { id: string; username: string };
let unitId: string;
let customerId: string;
let serviceId: string;
let packageId: string;
let tables: Record<'sales' | 'saleItems' | 'services' | 'customers' | 'units' | 'packages', string>;

const row = (t: keyof typeof tables, data: Record<string, unknown>) => prisma.dynamicTableData.create({ data: { dynamicTableId: tables[t], data: data as never } });
const rota = (op: 'pay' | 'return' | 'cancel', saleId: string, pay: Record<string, unknown> = { paymentMethod: 'Pix' }) =>
  request(app)
    .post(`/api/sales/${op}`)
    .set(authHeader(user))
    .send({ tableId: tables.sales, saleId, ...(op === 'pay' ? pay : { reason: 'teste' }) });

/** Venda de 15,00 (serviço, ou pacote com `pacote`) finalizada e paga pelas rotas; `meio` padrão Pix. */
async function vendaPaga(o: { pacote?: boolean; pay?: Record<string, unknown>; antesDePagar?: () => void } = {}): Promise<string> {
  const post = (t: keyof typeof tables, data: Record<string, unknown>) => request(app).post(`/api/dynamic-tables/${tables[t]}/data`).set(authHeader(user)).send({ data });
  const sale = await post('sales', { status: 'Draft', unitId, customerId, date: new Date().toISOString().slice(0, 10), paymentStatus: 'Pending' });
  expect(sale.status).toBe(201);
  const id: string = sale.body.data.id;
  const item = o.pacote ? { type: 'Package', packageId } : { type: 'Service', serviceId };
  expect((await post('saleItems', { tableId: tables.sales, saleId: id, ...item, quantity: 1, unitPrice: 15 })).status).toBe(201);
  const fin = await request(app).put(`/api/dynamic-tables/${tables.sales}/data/${id}`).set(authHeader(user)).send({ data: { status: 'Finalized' } });
  expect(fin.status).toBe(200);
  o.antesDePagar?.();
  const pay = await rota('pay', id, o.pay);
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
    tables = {
      sales: await byName('sales'), saleItems: await byName('saleItems'), services: await byName('services'),
      customers: await byName('customers'), units: await byName('units'), packages: await byName('packages'),
    };
    unitId = (await row('units', { name: 'Filial', cnpj: '11222333000181' })).id;
    await ApplicationFactory.getInstance().getPostingService().ensureChartOfAccounts(resolveAccountingScopeInternal({ userId: user.id }, unitId));
    const hoje = new Date();
    for (const i of [-1, 0, 1]) {
      const d = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + i, 1));
      await prisma.accountingPeriod.create({ data: { userId: user.id, unitId, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, status: 'OPEN', openedAt: new Date() } });
    }
    customerId = (await row('customers', { name: 'Ana', email: 'ana@test.local' })).id;
    serviceId = (await row('services', { name: 'Escova', price: 15 })).id;
    // A2 calcula a apuração do Simples: o serviço precisa de cTribNac (anexo), senão a atividade fica sem anexo.
    await prisma.serviceFiscalProfile.create({ data: { userId: user.id, unitId, serviceRef: serviceId, cTribNac: '060101' } });
    packageId = (await row('packages', { name: '1 escova', price: 15 })).id;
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
  // ── Laudo r1 do #1680 ──────────────────────────────────────────────────────────────────────────────────────────────
  const recusa = async (id: string, mensagem: string) => {
    const antes = await razao(id);
    const res = await rota('return', id);
    expect({ status: res.status, message: res.body?.message }).toEqual({ status: 400, message: mensagem });
    expect((await venda(id)).status).toBe('Finalized');
    expect(await razao(id)).toEqual(antes);
  };

  it('A1: venda só de pacote paga por Pix não pode ser devolvida (o cliente ficaria com pacote e crédito)', async () => {
    await recusa(await vendaPaga({ pacote: true }), MSG_DEVOLUCAO_PACOTE);
  }, 60000);

  it('P2: consumo pago com saldo de pacote não pode ser devolvido (o saldo não volta)', async () => {
    await vendaPaga({ pacote: true }); // compra o saldo
    await recusa(await vendaPaga({ pay: { paymentMethod: 'Package Balance', packageId } }), MSG_DEVOLUCAO_SALDO_PACOTE);
  }, 60000);

  it('M1: recebimento que falhou antes da devolução volta pelo reconcile e pelo backfill (Returned+Paid)', async () => {
    const spy = jest.spyOn(ReceitaFiscalRecebimentoService.prototype, 'registrar').mockRejectedValueOnce(new Error('disco cheio'));
    const id = await vendaPaga();
    spy.mockRestore();
    const recebimentos = () => prisma.receitaFiscalRecebimento.findMany({ where: { saleId: id } });
    expect(await recebimentos()).toHaveLength(0);
    expect((await rota('return', id)).status).toBe(200);
    await runAccountingSyncReconcile();
    expect(await recebimentos()).toMatchObject([{ status: 'ACTIVE', valorCents: 1500n, meio: 'Pix' }]);
    await prisma.receitaFiscalRecebimento.deleteMany({ where: { saleId: id } });
    await backfillRecebimentos(resolveAccountingScopeInternal({ userId: user.id }, unitId));
    expect(await recebimentos()).toMatchObject([{ status: 'ACTIVE', valorCents: 1500n }]);
  }, 60000);

  it('M1: liquidação que falhou antes da devolução volta pelo reconcile (sale.settled da venda Returned+Paid)', async () => {
    let spy: jest.SpyInstance | undefined;
    const id = await vendaPaga({ antesDePagar: () => { spy = jest.spyOn(AccountingSyncService.prototype, 'sync').mockRejectedValueOnce(new Error('banco fora')); } });
    spy?.mockRestore();
    expect((await razao(id)).lancamentos).toEqual([['sale.finalized', 'Posted', 1500]]);
    expect((await rota('return', id)).status).toBe(200);
    await runAccountingSyncReconcile();
    const r = await razao(id);
    expect(r.lancamentos.map((l) => l[0]).sort()).toEqual(['sale.finalized', 'sale.returned', 'sale.settled']);
    expect(r.aReceber).toBe(-1500);
  }, 60000);

  describe('A2: Simples pelo caixa, devolução antes do crédito da adquirente anula o recebimento', () => {
    const scope = () => resolveAccountingScopeInternal({ userId: user.id }, unitId);
    const recebimentos = (id: string) => prisma.receitaFiscalRecebimento.findMany({ where: { saleId: id } });
    /** Recebido líquido do PA na base caixa (`baseCaixa.recebidoPaCents` do calcular). */
    const base = async (ym: string): Promise<number> => {
      const r = await request(app).post(`/api/accounting/simples/apuracoes/${ym}/calcular`).set(authHeader(user)).send({ unitId });
      expect({ status: r.status, body: r.status === 200 ? 'ok' : r.body }).toEqual({ status: 200, body: 'ok' });
      return r.body.data.baseCaixa.recebidoPaCents;
    };
    const bases = async () => ({ nov: await base('2026-11'), dez: await base('2026-12') });

    beforeAll(async () => {
      // nov/2026: o D+30 cai em dez, ainda no ano do perfil CAIXA (o caixa vale até 31/12/2026)
      jest.useFakeTimers({ now: new Date('2026-11-17T15:00:00.000Z'), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'clearImmediate', 'queueMicrotask', 'hrtime', 'performance'] });
      // Os meses do cenário, abertos aqui: o preparo geral só abre os vizinhos do mês real e deixaria nov/2026 fechado em 2027.
      for (const month of [11, 12]) {
        await prisma.accountingPeriod.upsert({
          where: { userId_unitId_year_month: { userId: user.id, unitId, year: 2026, month } },
          create: { userId: user.id, unitId, year: 2026, month, status: 'OPEN', openedAt: new Date() },
          update: {},
        });
      }
      const perfil = await request(app)
        .put('/api/accounting/company-fiscal-profile/2026')
        .set(authHeader(user))
        .send({ unitId, regime: 'SIMPLES', simplesRegimeApuracao: 'CAIXA', simplesCaixaPrazoCartaoDebitoDias: 1, simplesCaixaPrazoCartaoCreditoDias: 30 });
      expect(perfil.status).toBe(200);
    });
    afterAll(() => jest.useRealTimers());

    it('crédito D+30 devolvido antes de liquidar: 200, recebimento ANNULLED e fora da base em nov e em dez', async () => {
      const id = await vendaPaga({ pay: { paymentMethod: 'Credit Card' } });
      expect(await recebimentos(id)).toMatchObject([{ dia: '2026-12-17', status: 'ACTIVE' }]);
      const antes = await bases();

      const ret = await rota('return', id);
      expect({ status: ret.status, body: ret.status === 200 ? 'ok' : ret.body }).toEqual({ status: 200, body: 'ok' });
      expect(await recebimentos(id)).toMatchObject([{ dia: '2026-12-17', status: 'ANNULLED', diaEstorno: '2026-11-17' }]);
      // nov: nada recebido, nada a deduzir; dez: os 1.500 que entrariam no dia 17 saem
      expect(await bases()).toEqual({ nov: antes.nov, dez: antes.dez - 1500 });
    }, 60000);

    it('devolver de novo não anula de novo, e o reconcile e o backfill não ressuscitam o recebimento', async () => {
      const id = await vendaPaga({ pay: { paymentMethod: 'Credit Card' } });
      expect((await rota('return', id)).status).toBe(200);
      const anulado = await recebimentos(id);
      const depois = await bases();

      expect((await rota('return', id)).status).toBe(400);
      expect(await ApplicationFactory.getInstance().getReceitaFiscalRecebimentoService().anularNaoLiquidado(scope(), id, '2026-11-17')).toBe(0);
      await runAccountingSyncReconcile();
      await backfillRecebimentos(scope());

      expect(await recebimentos(id)).toEqual(anulado);
      expect(anulado).toMatchObject([{ status: 'ANNULLED' }]);
      expect(await bases()).toEqual(depois);
    }, 60000);

    it('ponte da anulação falhou: o reconcile anula depois, sem regravar a linha', async () => {
      const spy = jest.spyOn(ReceitaFiscalRecebimentoService.prototype, 'anularNaoLiquidado').mockRejectedValueOnce(new Error('banco fora'));
      const id = await vendaPaga({ pay: { paymentMethod: 'Credit Card' } });
      expect((await rota('return', id)).status).toBe(200);
      spy.mockRestore();
      expect(await recebimentos(id)).toMatchObject([{ status: 'ACTIVE' }]);
      await runAccountingSyncReconcile();
      expect(await recebimentos(id)).toMatchObject([{ status: 'ANNULLED', diaEstorno: '2026-11-17' }]);
    }, 60000);

    it('Pix já recebido no dia segue o caminho atual: linha ACTIVE e dedução no mês da devolução', async () => {
      const id = await vendaPaga();
      const antes = await bases();
      expect((await rota('return', id)).status).toBe(200);
      expect(await recebimentos(id)).toMatchObject([{ dia: '2026-11-17', status: 'ACTIVE', diaEstorno: null }]);
      expect(await bases()).toEqual({ nov: antes.nov - 1500, dez: antes.dez });
    }, 60000);

    // #1692 M2: o crédito da adquirente já caiu (D+N vencido) e só depois a venda volta. Item 14: o recebido fica no mês em
    // que entrou e a devolução deduz no mês dela; nada é anulado, nem pelo reconcile.
    it.each([
      { meio: 'Debit Card', dia: '2026-11-18', recebidoEm: 'nov' as const },
      { meio: 'Credit Card', dia: '2026-12-17', recebidoEm: 'dez' as const },
    ])('$meio já liquidado em $dia e devolvido em 20/12: linha ACTIVE e dedução em dezembro', async ({ meio, dia, recebidoEm }) => {
      const semVenda = await bases();
      const id = await vendaPaga({ pay: { paymentMethod: meio } });
      const pago = [{ dia, valorCents: 1500n, status: 'ACTIVE', diaEstorno: null }];
      expect(await recebimentos(id)).toMatchObject(pago);
      const antes = await bases();
      expect(antes).toEqual({ ...semVenda, [recebidoEm]: semVenda[recebidoEm] + 1500 });

      jest.setSystemTime(new Date('2026-12-20T15:00:00.000Z'));
      try {
        expect((await rota('return', id)).status).toBe(200);
        await runAccountingSyncReconcile();
        expect(await recebimentos(id)).toMatchObject(pago);
        expect(await bases()).toEqual({ nov: antes.nov, dez: antes.dez - 1500 });
      } finally {
        jest.setSystemTime(new Date('2026-11-17T15:00:00.000Z'));
      }
    }, 60000);
  });
});
