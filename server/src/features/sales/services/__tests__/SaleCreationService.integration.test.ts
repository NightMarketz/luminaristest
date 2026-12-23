/**
 * L-20261222-123136-84e1 — a "Nova venda" grava venda, itens e finalização em uma requisição só (`POST /api/sales`),
 * dentro de uma transação: ou tudo, ou nada (inclusive a reserva de estoque).
 *
 * `npx jest src/features/sales/services/__tests__/SaleCreationService.integration.test.ts --selectProjects integration --runInBand`
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { ApplicationFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/accounting/public/resolveAccountingScopeInternal';

const app = makeApp();

type Actor = { id: string; username: string };
let user: Actor;
let other: Actor;
let unitId: string;
let tables: Record<'products' | 'productUnits' | 'stockMovements' | 'sales' | 'saleItems' | 'customers', string>;
let productId: string;
let scarceId: string;

const post = (tableId: string, data: Record<string, unknown>) =>
  request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(user)).send({ data });
const put = (tableId: string, dataId: string, data: Record<string, unknown>) =>
  request(app).put(`/api/dynamic-tables/${tableId}/data/${dataId}`).set(authHeader(user)).send({ data });

const header = (extra: Record<string, unknown> = {}) => ({
  unitId, date: '2026-12-01', status: 'Draft', paymentStatus: 'Pending', simpleCustomer: true, simpleCustomerName: 'Ana', ...extra,
});
const line = (pid: string, quantity = 1, unitPrice = 50) => ({ type: 'Product', productId: pid, quantity, unitPrice });
const create = (body: Record<string, unknown>, as: Actor = user) =>
  request(app).post('/api/sales').set(authHeader(as)).send({ salesTableId: tables.sales, saleItemsTableId: tables.saleItems, ...body });

const rows = async (tableId: string) =>
  (await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tableId, deletedAt: null }, orderBy: { createdAt: 'asc' } }))
    .map((r) => ({ id: r.id, data: r.data as Record<string, unknown> }));
const stockOf = async (pid: string) => {
  const d = (await rows(tables.productUnits)).find((r) => r.data.productId === pid && r.data.unitId === unitId)!.data;
  return { stock: Number(d.stock ?? 0), reserved: Number(d.reserved ?? 0) };
};
const snapshot = async () => ({
  sales: (await rows(tables.sales)).length,
  items: (await rows(tables.saleItems)).length,
  movements: (await rows(tables.stockMovements)).length,
  product: await stockOf(productId),
  scarce: await stockOf(scarceId),
});
const entriesSince = async (known: Set<string>) =>
  (await prisma.journalEntry.findMany({ where: { userId: user.id }, include: { postings: { include: { account: true } } } }))
    .filter((e) => !known.has(e.id));
const entryShape = (es: Awaited<ReturnType<typeof entriesSince>>) =>
  es.map((e) => `${e.sourceType} ` + e.postings.map((p) => `${p.account.code}:${p.debitCents}:${p.creditCents}`).sort().join('|')).sort();
const knownEntries = async () => new Set((await entriesSince(new Set())).map((e) => e.id));

async function makeProduct(name: string, stock: number) {
  const p = await post(tables.products, { name, usageType: 'Sale' });
  expect(p.status).toBe(201);
  const id: string = p.body.data.id;
  expect((await post(tables.stockMovements, { productId: id, unitId, type: 'In', quantity: stock, reason: 'Adjustment' })).status).toBe(201);
  return id;
}

describe('POST /api/sales — venda atômica (L-20261222-123136-84e1)', () => {
  beforeAll(async () => {
    pushTestSchema();
    const make = async (username: string) => {
      const u = await prisma.user.create({ data: { name: username, username, email: `${username}@test.local`, password: 'x', role: 'USER' } });
      return { id: u.id, username: u.username };
    };
    user = await make('atomica');
    other = await make('atomica-outra');
    const created = await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } });
    expect(created.status).toBe(201);
    unitId = created.body.data.unitId;
    expect((await request(app).post('/api/dashboard/create').set(authHeader(other)).send({ suiteKey: 'beautySalon', unit: { name: 'Outra' } })).status).toBe(201);
    const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
    tables = {
      products: await byName('products'),
      productUnits: await byName('productUnits'),
      stockMovements: await byName('stockMovements'),
      sales: await byName('sales'),
      saleItems: await byName('saleItems'),
      customers: await byName('customers'),
    };
    // Razão de pé (plano de contas + períodos abertos): sem ele as pontes pulam e a comparação não prova nada.
    await ApplicationFactory.getInstance().getPostingService().ensureChartOfAccounts(resolveAccountingScopeInternal({ userId: user.id }, unitId));
    for (const month of [11, 12]) {
      await prisma.accountingPeriod.create({ data: { userId: user.id, unitId, year: 2026, month, status: 'OPEN', openedAt: new Date() } });
    }
    productId = await makeProduct('Shampoo', 500);
    scarceId = await makeProduct('Raro', 1);
  }, 180000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('CA-1: desconto maior que o subtotal com finalizar → 400 e nada gravado', async () => {
    const before = await snapshot();
    const r = await create({ sale: header({ discountAmount: 999 }), items: [line(productId, 2)], finalize: true });
    expect({ status: r.status, after: await snapshot() }).toEqual({ status: 400, after: before });
    expect(JSON.stringify(r.body)).toContain('Desconto não pode ser maior que o subtotal');
  });

  it('CA-2: um item sem estoque entre três → nada gravado', async () => {
    const before = await snapshot();
    const r = await create({ sale: header(), items: [line(productId), line(scarceId, 5), line(productId)], finalize: false });
    expect({ status: r.status, after: await snapshot() }).toEqual({ status: 400, after: before });
  });

  it('CA-3: venda finalizada igual à do caminho antigo (venda, itens, estoque, movimentação e razão)', async () => {
    const run = async (viaRoute: boolean) => {
      const known = await knownEntries();
      const before = await snapshot();
      let saleId: string;
      if (viaRoute) {
        const r = await create({ sale: header({ discountAmount: 10, paymentTermDays: 30 }), items: [line(productId, 2), line(productId, 1, 30)], finalize: true });
        expect({ status: r.status, body: r.status === 201 ? 'ok' : r.body }).toEqual({ status: 201, body: 'ok' });
        saleId = r.body.data.id;
      } else {
        const sale = await post(tables.sales, header({ discountAmount: 10, paymentTermDays: 30 }));
        saleId = sale.body.data.id;
        expect((await post(tables.saleItems, { saleId, ...line(productId, 2) })).status).toBe(201);
        expect((await post(tables.saleItems, { saleId, ...line(productId, 1, 30) })).status).toBe(201);
        expect((await put(tables.sales, saleId, { status: 'Finalized' })).status).toBe(200);
      }
      const after = await snapshot();
      const { id: _id, ...sale } = (await rows(tables.sales)).find((s) => s.id === saleId)!.data;
      const items = (await rows(tables.saleItems)).filter((i) => i.data.saleId === saleId)
        .map(({ data: { saleId: _s, ...d } }) => d).sort((a, b) => Number(a.unitPrice) - Number(b.unitPrice));
      const movements = (await rows(tables.stockMovements)).filter((m) => m.data.sourceId === saleId)
        .map(({ data }) => `${data.type}:${data.quantity}`).sort();
      return {
        sale, items, movements, entries: entryShape(await entriesSince(known)),
        delta: { stock: before.product.stock - after.product.stock, reserved: after.product.reserved - before.product.reserved },
      };
    };
    const antigo = await run(false);
    const novo = await run(true);
    expect(antigo.entries.length).toBeGreaterThan(0);
    expect(antigo.movements.length).toBeGreaterThan(0);
    expect(novo).toEqual(antigo);
  });

  it('CA-3b: venda só de pacote finalizada dispara a ponte do pacote (lança no razão)', async () => {
    const customer = await post(tables.customers, { name: 'Cliente Pacote', email: 'pacote@test.local' });
    expect(customer.status).toBe(201);
    const packagesId = (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: 'packages' } })).id;
    const pkg = await post(packagesId, { name: 'Pacote 100', price: 100, value: 100 });
    expect({ status: pkg.status, body: pkg.status === 201 ? 'ok' : pkg.body }).toEqual({ status: 201, body: 'ok' });
    const known = await knownEntries();
    const r = await create({
      sale: header({ simpleCustomer: false, simpleCustomerName: undefined, customerId: customer.body.data.id }),
      items: [{ type: 'Package', packageId: pkg.body.data.id, quantity: 1, unitPrice: 100 }],
      finalize: true,
    });
    expect({ status: r.status, body: r.status === 201 ? 'ok' : r.body }).toEqual({ status: 201, body: 'ok' });
    expect((await entriesSince(known)).length).toBe(1);
  });

  it('CA-4: só rascunho → Draft com todos os itens e a reserva', async () => {
    const before = await snapshot();
    const r = await create({ sale: header(), items: [line(productId, 3), line(productId, 1)], finalize: false });
    expect(r.status).toBe(201);
    expect(r.body.data.data.status).toBe('Draft');
    const after = await snapshot();
    expect(after).toEqual({ ...before, sales: before.sales + 1, items: before.items + 2, product: { stock: before.product.stock, reserved: before.product.reserved + 4 } });
  });

  it('CA-5: falhou, corrigiu e reenviou → uma venda', async () => {
    const before = await snapshot();
    expect((await create({ sale: header({ discountAmount: 999 }), items: [line(productId)], finalize: true })).status).toBe(400);
    expect((await create({ sale: header(), items: [line(productId)], finalize: true })).status).toBe(201);
    expect((await snapshot()).sales).toBe(before.sales + 1);
  });

  it('F-40.2: status e saleId vindos do corpo não valem', async () => {
    const r = await create({ sale: header({ status: 'Finalized' }), items: [{ ...line(productId), saleId: 'cju0000000000000000000000' }], finalize: false });
    expect(r.status).toBe(201);
    expect(r.body.data.data.status).toBe('Draft');
    expect((await rows(tables.saleItems)).filter((i) => i.data.saleId === r.body.data.id)).toHaveLength(1);
  });

  it('CA-7: tabela de outro dono → 404 (não revela que existe), nada gravado', async () => {
    const before = await snapshot();
    const r = await create({ sale: header(), items: [line(productId)], finalize: true }, other);
    expect({ status: r.status, after: await snapshot() }).toEqual({ status: 404, after: before });
  });

  it('CA-7: sem permissão de gravar (tabela de itens `system`) → 403 e nada gravado', async () => {
    const before = await snapshot();
    const table = await prisma.dynamicTable.findUniqueOrThrow({ where: { id: tables.saleItems } });
    const schema = table.schema as Record<string, unknown>;
    await prisma.dynamicTable.update({ where: { id: table.id }, data: { schema: { ...schema, ui: { ...(schema.ui as object), presentation: 'system' } } } });
    try {
      const r = await create({ sale: header(), items: [line(productId)], finalize: false });
      expect({ status: r.status, after: await snapshot() }).toEqual({ status: 403, after: before });
    } finally {
      await prisma.dynamicTable.update({ where: { id: table.id }, data: { schema: schema as object } });
    }
  });

  // Revisão do #1779 (A1): o que a tela manda no PUT quando a pessoa apaga um campo entre as tentativas.
  it('A1: rascunho com forma, prazo e observação aceita o PUT que os limpa (null / 0 / sem vencimento)', async () => {
    const r = await create({ sale: header({ paymentMethod: 'Pix', paymentTermDays: 30, notes: 'obs' }), items: [line(productId)], finalize: false });
    expect(r.status).toBe(201);
    const fin = await put(tables.sales, r.body.data.id, { status: 'Finalized', paymentMethod: null, paymentTermDays: 0, dueDate: null, notes: null });
    expect({ status: fin.status, body: fin.status === 200 ? 'ok' : fin.body }).toEqual({ status: 200, body: 'ok' });
    const sale = (await rows(tables.sales)).find((s) => s.id === r.body.data.id)!.data;
    expect([sale.status, sale.paymentMethod ?? null, sale.paymentTermDays, sale.dueDate ?? null, sale.notes ?? null]).toEqual(['Finalized', null, 0, null, null]);
  });

  it('corpo fora do contrato ou acima do teto de itens → 400', async () => {
    const tooMany = await create({ sale: header(), items: Array.from({ length: 101 }, () => line(productId)), finalize: false });
    expect(tooMany.status).toBe(400);
    expect(JSON.stringify(tooMany.body)).toContain('no máximo 100 itens');
    expect((await create({ sale: header(), items: [], finalize: false })).status).toBe(400);
    expect((await create({ sale: header(), items: [line(productId)], finalize: false, isSystem: true })).status).toBe(400);
  });

  it.each([50, 100])('CA-8: %i itens finalizados cabem na transação', async (n) => {
    const started = Date.now();
    const r = await create({ sale: header(), items: Array.from({ length: n }, () => line(productId, 1, 10)), finalize: true });
    const ms = Date.now() - started;
    process.stdout.write(`[CA-8] ${n} itens: ${ms} ms\n`);
    expect({ status: r.status, body: r.status === 201 ? 'ok' : r.body }).toEqual({ status: 201, body: 'ok' });
  }, 60000);
});
