/**
 * L-20261222-123136-84e1 — a "Nova venda" grava venda, itens e finalização em uma requisição só (`POST /api/sales`),
 * dentro de uma transação: ou tudo, ou nada (inclusive a reserva de estoque).
 *
 * `npx jest src/features/sales/services/__tests__/SaleCreationService.integration.test.ts --selectProjects integration --runInBand`
 */
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import prisma from '@/lib/prisma';
import { DynamicTableService } from '@/features/dynamicTables/services/DynamicTableService';
import { SALE_TRANSACTION_TIMEOUT_MS } from '@/features/sales/services/SaleCreationService';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { ApplicationFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/accounting/public/resolveAccountingScopeInternal';
import { systemStockEntry } from '@test/helpers/stockEntry';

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
  request(app).post('/api/sales').set(authHeader(as)).send({ attemptKey: randomUUID(), salesTableId: tables.sales, saleItemsTableId: tables.saleItems, ...body });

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
  await systemStockEntry(user.id, tables.stockMovements, { productId: id, unitId, type: 'In', quantity: stock });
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

  describe('mesmo código de tentativa (L-20261223-045508-bf35)', () => {
    const oneSale = (before: Awaited<ReturnType<typeof snapshot>>, finalized: boolean) => ({
      sales: before.sales + 1, items: before.items + 2, movements: expect.any(Number), scarce: before.scarce,
      product: finalized
        ? { stock: before.product.stock - 3, reserved: before.product.reserved }
        : { stock: before.product.stock, reserved: before.product.reserved + 3 },
    });

    it.each([['finalizada', true], ['rascunho', false]])('resposta perdida (%s): o reenvio devolve a mesma venda, sem efeito novo', async (_n, finalize) => {
      const before = await snapshot();
      const known = await knownEntries();
      const body = { attemptKey: randomUUID(), sale: header(), items: [line(productId, 2), line(productId)], finalize };
      const first = await create(body);
      expect(first.status).toBe(201);
      const after = await snapshot();
      const entries = (await entriesSince(known)).length;
      expect(after).toEqual(oneSale(before, finalize));
      const again = await create(body);
      expect({ status: again.status, id: again.body.data?.id, saleStatus: again.body.data?.data.status })
        .toEqual({ status: 201, id: first.body.data.id, saleStatus: finalize ? 'Finalized' : 'Draft' });
      expect(await snapshot()).toEqual(after);
      expect((await entriesSince(known)).length).toBe(entries);
      if (finalize) expect(entries).toBeGreaterThan(0);
    });

    it.each([['finalizada', true], ['rascunho', false]])('pedidos simultâneos (%s) → uma venda só', async (_n, finalize) => {
      const before = await snapshot();
      const known = await knownEntries();
      const body = { attemptKey: randomUUID(), sale: header(), items: [line(productId, 2), line(productId)], finalize };
      const all = await Promise.all(Array.from({ length: 5 }, () => create(body)));
      expect(all.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
      expect(new Set(all.map((r) => r.body.data.id)).size).toBe(1);
      expect(await snapshot()).toEqual(oneSale(before, finalize));
      expect(new Set((await entriesSince(known)).map((e) => `${e.sourceType}:${e.sourceId}`)).size).toBe((await entriesSince(known)).length);
    });

    it('a própria venda esgotou o estoque: o reenvio devolve a venda, não "sem estoque"', async () => {
      const last = await makeProduct('Último', 1);
      const body = { attemptKey: randomUUID(), sale: header(), items: [line(last)], finalize: true };
      const first = await create(body);
      expect(first.status).toBe(201);
      const again = await create(body);
      expect({ status: again.status, id: again.body.data?.id }).toEqual({ status: 201, id: first.body.data.id });
      expect(await stockOf(last)).toEqual({ stock: 0, reserved: 0 });
    });

    it.each([
      ['item', { items: [line(productId, 9)] }],
      ['cabeçalho', { sale: header({ notes: 'outra' }) }],
      ['finalizar', { finalize: true }],
    ])('conteúdo diferente (%s) → 409 claro, nada gravado nem alterado', async (_n, change) => {
      const body = { attemptKey: randomUUID(), sale: header(), items: [line(productId)], finalize: false };
      expect((await create(body)).status).toBe(201);
      const after = await snapshot();
      const r = await create({ ...body, ...change });
      expect({ status: r.status, after: await snapshot() }).toEqual({ status: 409, after });
      expect(JSON.stringify(r.body)).toMatch(/já foi gravada como rascunho.*finalize pela lista de vendas/);
      expect(r.body.data).toBeUndefined();
    });

    it('conteúdo diferente de venda já finalizada → 409 sem chamá-la de rascunho', async () => {
      const body = { attemptKey: randomUUID(), sale: header(), items: [line(productId)], finalize: true };
      expect((await create(body)).status).toBe(201);
      const r = await create({ ...body, finalize: false });
      expect(r.status).toBe(409);
      expect(JSON.stringify(r.body)).toContain('já foi gravada com os dados da primeira tentativa');
    });

    it('tentativa recusada não gasta o código; venda excluída não volta nem duplica', async () => {
      const attemptKey = randomUUID();
      const good = { attemptKey, sale: header(), items: [line(productId)], finalize: false };
      expect((await create({ ...good, sale: header({ discountAmount: 999 }), finalize: true })).status).toBe(400);
      const r = await create(good);
      expect(r.status).toBe(201);
      const saleId: string = r.body.data.id;
      const item = (await rows(tables.saleItems)).find((i) => i.data.saleId === saleId)!.id;
      const remove = (tableId: string, id: string) => request(app).delete(`/api/dynamic-tables/${tableId}/data/${id}`).set(authHeader(user));
      expect((await remove(tables.saleItems, item)).status).toBeLessThan(300);
      expect((await remove(tables.sales, saleId)).status).toBeLessThan(300);
      const after = await snapshot();
      const again = await create(good);
      expect({ status: again.status, after: await snapshot() }).toEqual({ status: 409, after });
      expect(JSON.stringify(again.body)).toContain('depois excluída');
      // L-20261223-135158-b07a: com outro conteúdo também diz que foi excluída, em vez de mandar à lista onde ela não está.
      const changed = await create({ ...good, items: [line(productId, 9)] });
      expect({ status: changed.status, code: JSON.stringify(changed.body).includes('SALE_ATTEMPT_DELETED'), after: await snapshot() })
        .toEqual({ status: 409, code: true, after });
      expect(JSON.stringify(changed.body)).toContain('depois excluída');
      expect(JSON.stringify(changed.body)).not.toContain('lista de vendas');
    });

    it('o mesmo código em outra conta grava a venda dela, sem achar a primeira', async () => {
      const body = { attemptKey: randomUUID(), sale: header(), items: [line(productId)], finalize: false };
      const mine = await create(body);
      const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: other.id, internalName: n } })).id;
      const as = (tableId: string, data: Record<string, unknown>) =>
        request(app).post(`/api/dynamic-tables/${tableId}/data`).set(authHeader(other)).send({ data });
      const unit = (await rows(await byName('units')))[0].id;
      const product = (await as(await byName('products'), { name: 'Outro', usageType: 'Sale' })).body.data.id;
      await systemStockEntry(other.id, await byName('stockMovements'), { productId: product, unitId: unit, type: 'In', quantity: 5 });
      const theirs = await create({
        ...body, salesTableId: await byName('sales'), saleItemsTableId: await byName('saleItems'), sale: header({ unitId: unit }), items: [line(product)],
      }, other);
      expect({ status: theirs.status, body: theirs.status === 201 ? 'ok' : theirs.body }).toEqual({ status: 201, body: 'ok' });
      expect(theirs.body.data.id).not.toBe(mine.body.data.id);
    });

    it('sem código, ou com id no corpo → 400', async () => {
      const body = { sale: header(), items: [line(productId)], finalize: false };
      expect((await create({ ...body, attemptKey: undefined })).status).toBe(400);
      expect((await create({ ...body, id: 'cju0000000000000000000000' })).status).toBe(400);
    });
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

  // L-20261223-070117-ea64 / L-20261223-165122-1104: o prazo de 5 s da transação não cobria uma venda grande.
  describe('transação lenta', () => {
    const real = DynamicTableService.prototype.createTableData;
    const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
    let spy: jest.SpyInstance | undefined;
    /** Atrasa uma única vez, depois da primeira gravação da próxima venda (a trava do banco já é dela). */
    const slowNextSale = (ms: number) => {
      let armed = true;
      let locked!: () => void;
      const holding = new Promise<void>((ok) => { locked = ok; });
      spy = jest.spyOn(DynamicTableService.prototype, 'createTableData').mockImplementation(async function (this: DynamicTableService, ...args) {
        const out = await real.apply(this, args);
        if (armed) { armed = false; locked(); await sleep(ms); }
        return out;
      });
      return holding;
    };
    afterEach(() => spy?.mockRestore());

    const slowBody = () => ({ attemptKey: randomUUID(), sale: header(), items: [line(productId)], finalize: false });
    const timedOut = (r: { status: number; body: { code?: string; message?: string } }) =>
      ({ status: r.status, code: r.body.code, message: r.body.message });
    const clearError = { status: 503, code: 'SALE_TIMEOUT', message: expect.stringContaining('A venda não foi gravada') };

    it('100 itens com 5,5 s de atraso dentro da transação gravam inteiros', async () => {
      const before = await snapshot();
      void slowNextSale(5500);
      const r = await create({ sale: header(), items: Array.from({ length: 100 }, () => line(productId, 1, 10)), finalize: false });
      expect({ status: r.status, body: r.status === 201 ? 'ok' : r.body }).toEqual({ status: 201, body: 'ok' });
      const after = await snapshot();
      expect([after.sales - before.sales, after.items - before.items]).toEqual([1, 100]);
    }, 60000);

    it('além do prazo: nada gravado, erro claro, e o reenvio grava uma venda só', async () => {
      const before = await snapshot();
      const body = slowBody();
      void slowNextSale(SALE_TRANSACTION_TIMEOUT_MS + 500);
      expect(timedOut(await create(body))).toEqual(clearError);
      expect(await snapshot()).toEqual(before);
      const again = await create(body);
      expect(again.status).toBe(201);
      expect((await create(body)).body.data.id).toBe(again.body.data.id);
      expect((await snapshot()).sales).toBe(before.sales + 1);
    }, 120000);

    it('outra venda que não consegue esperar a trava recebe o mesmo erro claro e pode reenviar', async () => {
      const before = await snapshot();
      const holding = slowNextSale(12000);
      const slow = create(slowBody()).then((r) => r);
      await holding;
      const rival = slowBody();
      expect(timedOut(await create(rival))).toEqual(clearError);
      expect((await slow).status).toBe(201);
      expect((await create(rival)).status).toBe(201);
      expect((await snapshot()).sales).toBe(before.sales + 2);
    }, 60000);
  });
});
