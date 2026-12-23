/**
 * BE-INCR-ESTOQUE-COM-VALOR, EV-2 — GET /api/accounting/inventory pela HTTP, com SQLite real: custo médio derivado,
 * a mesma diferença do tie-out, o saldo da conta provisória (null enquanto ela não existe), tenancy e tempo de lista.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, seedUnit, seedUser } from '@test/helpers';
import { InventoryListViewSchema } from '@/features/accounting/dtos/InventoryDto';

const app = makeApp();
const UNIT = 'unit-inv-a';
let dono: { id: string; username: string };

const listar = (query: Record<string, string | number>, quem = dono) =>
  request(app).get('/api/accounting/inventory').query(query).set(authHeader(quem));
const criarItens = (unitId: string, itens: Array<{ productRef: string; qtyOnHand: number; totalValueCents: number; description?: string }>) =>
  prisma.inventoryItem.createMany({ data: itens.map((i) => ({ userId: dono.id, unitId, ...i })) });
const lancar = async (unitId: string, debito: string, credito: string, cents: number) => {
  const res = await request(app).post('/api/accounting/post').set(authHeader(dono)).send({
    unitId, date: '2026-06-15', description: 'saldo de teste',
    lines: [{ accountCode: debito, debitCents: cents, creditCents: 0 }, { accountCode: credito, debitCents: 0, creditCents: cents }],
  });
  expect(res.status).toBe(201);
};
const abrirPeriodo = (unitId: string) =>
  prisma.accountingPeriod.create({ data: { userId: dono.id, unitId, year: 2026, month: 6, status: 'OPEN', openedAt: new Date(), openedById: dono.id } });

beforeAll(async () => {
  pushTestSchema();
  dono = await seedUser({ username: 'dono-inv' });
  await seedUnit({ userId: dono.id, id: UNIT });
}, 60_000);

afterAll(() => prisma.$disconnect());

describe('GET /api/accounting/inventory', () => {
  it('unidade sem estoque nem lançamento: lista vazia, diferença zero e conta provisória null', async () => {
    const res = await listar({ unitId: UNIT });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { items: [], total: 0, ledgerDifferenceCents: 0, openingToClassifyCents: null } });
  });

  it('traz quantidade, valor e custo médio em centavos inteiros; sem unidade em estoque, custo médio null', async () => {
    await seedUnit({ userId: dono.id, id: 'unit-inv-media' });
    await criarItens('unit-inv-media', [
      { productRef: 'a', qtyOnHand: 3, totalValueCents: 10_000, description: 'Shampoo' },
      { productRef: 'b', qtyOnHand: 0, totalValueCents: 0 },
      { productRef: 'c', qtyOnHand: 2, totalValueCents: 25 },
      { productRef: 'd', qtyOnHand: 5, totalValueCents: -1_500 }, // sobra do estorno de compra (d3b8)
    ]);
    const res = await listar({ unitId: 'unit-inv-media' });
    expect(res.status).toBe(200);
    const view = InventoryListViewSchema.parse(res.body.data);
    expect(view.items.map(({ id: _id, ...i }) => i)).toEqual([
      { productRef: 'a', description: 'Shampoo', qtyOnHand: 3, totalValueCents: 10_000, averageCostCents: 3_333 },
      { productRef: 'b', description: null, qtyOnHand: 0, totalValueCents: 0, averageCostCents: null },
      { productRef: 'c', description: null, qtyOnHand: 2, totalValueCents: 25, averageCostCents: 13 },
      { productRef: 'd', description: null, qtyOnHand: 5, totalValueCents: -1_500, averageCostCents: -300 },
    ]);
    // Σ 8.525 no subrazão e nada em 1.1.3.01: razão menos subrazão.
    expect(view.ledgerDifferenceCents).toBe(-8_525);
  });

  it('a diferença é a do tie-out e o saldo credor da conta provisória aparece quando ela existe', async () => {
    const unitId = 'unit-inv-razao';
    await seedUnit({ userId: dono.id, id: unitId });
    await abrirPeriodo(unitId);
    await criarItens(unitId, [{ productRef: 'a', qtyOnHand: 10, totalValueCents: 12_000 }]);
    await lancar(unitId, '1.1.3.01', '3.1', 5_000);
    expect((await listar({ unitId })).body.data).toMatchObject({ ledgerDifferenceCents: -7_000, openingToClassifyCents: null });

    await prisma.account.create({ data: { userId: dono.id, unitId, code: '2.3.4.01', name: 'Saldos de Abertura a Classificar', nature: 'Equity', acceptsEntries: true } });
    expect((await listar({ unitId })).body.data.openingToClassifyCents).toBe(0);
    await lancar(unitId, '1.1.3.01', '2.3.4.01', 9_000);

    const { ledgerDifferenceCents, openingToClassifyCents } = (await listar({ unitId })).body.data;
    expect({ ledgerDifferenceCents, openingToClassifyCents }).toEqual({ ledgerDifferenceCents: 2_000, openingToClassifyCents: 9_000 });
    const tieOut = await request(app).get('/api/accounting/reports/tie-out').query({ unitId }).set(authHeader(dono));
    const estoque = tieOut.body.data.checks.find((c: { id: string }) => c.id === 'inventory');
    expect(String(ledgerDifferenceCents)).toBe(estoque.differenceCents);
  });

  it('a página corta no limite, o total conta tudo e a diferença não depende da página (201 itens)', async () => {
    const unitId = 'unit-inv-pagina';
    await seedUnit({ userId: dono.id, id: unitId });
    await criarItens(unitId, Array.from({ length: 201 }, (_, n) => ({ productRef: `p-${String(n).padStart(4, '0')}`, qtyOnHand: 1, totalValueCents: 100 })));
    const p1 = (await listar({ unitId, limit: 200 })).body.data;
    const p2 = (await listar({ unitId, limit: 200, page: 2 })).body.data;
    expect([p1.items.length, p1.total, p2.items.length, p2.total]).toEqual([200, 201, 1, 201]);
    expect(p2.items[0].productRef).toBe('p-0200');
    expect([p1.ledgerDifferenceCents, p2.ledgerDifferenceCents]).toEqual([-20_100, -20_100]);
  });

  it('a unidade B não vê item da unidade A', async () => {
    await seedUnit({ userId: dono.id, id: 'unit-inv-b' });
    await criarItens(UNIT, [{ productRef: 'so-da-a', qtyOnHand: 1, totalValueCents: 100 }]);
    const res = await listar({ unitId: 'unit-inv-b' });
    expect(res.body.data).toMatchObject({ items: [], total: 0, ledgerDifferenceCents: 0 });
  });

  it('dono de outra conta recebe 404 na unidade alheia; funcionário recebe 403; sem token, 401', async () => {
    const outro = await seedUser({ username: 'outro-inv' });
    const alheia = await listar({ unitId: UNIT }, outro);
    expect([alheia.status, alheia.body.code]).toEqual([404, 'UNIT_NOT_FOUND']);

    const func = await seedUser({ username: 'func-inv' });
    const role = await prisma.tenantRole.create({ data: { tenantUserId: dono.id, key: 'caixa', label: 'Caixa', capabilities: ['accounting.read'], tableGrants: [] } });
    await prisma.tenantMembership.create({ data: { tenantUserId: dono.id, memberUserId: func.id, status: 'ACTIVE', invitedById: dono.id, roles: { create: [{ roleId: role.id, assignedById: dono.id }] } } });
    const negado = await listar({ unitId: UNIT }, func);
    expect([negado.status, negado.body.code]).toEqual([403, 'MEMBER_ROUTE_NOT_ENABLED']);

    expect((await request(app).get('/api/accounting/inventory').query({ unitId: UNIT })).status).toBe(401);
  });

  it.each([
    ['sem unitId', {}],
    ['limite acima de 200', { unitId: UNIT, limit: 201 }],
    ['página zero', { unitId: UNIT, page: 0 }],
    ['campo desconhecido', { unitId: UNIT, pagina: 2 }],
  ])('%s responde 400', async (_caso, query) => {
    expect((await listar(query as Record<string, string | number>)).status).toBe(400);
  });

  it('p95 ≤ 500 ms com 5.000 itens na unidade, 50 por página', async () => {
    const unitId = 'unit-inv-volume';
    await seedUnit({ userId: dono.id, id: unitId });
    await criarItens(unitId, Array.from({ length: 5_000 }, (_, n) => ({ productRef: `v-${n}`, qtyOnHand: 2, totalValueCents: 199 })));
    const tempos: number[] = [];
    for (let i = 1; i <= 20; i += 1) {
      const t0 = performance.now();
      const res = await listar({ unitId, page: i * 5 });
      tempos.push(performance.now() - t0);
      expect(res.body.data.items).toHaveLength(50);
    }
    tempos.sort((a, b) => a - b);
    expect(tempos[18]).toBeLessThanOrEqual(500);
  }, 60_000);
});
