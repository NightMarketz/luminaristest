/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-15: as rotas do ajuste de estoque pela HTTP, com SQLite real e os plugins de verdade: criar e repetir
 * (critério 10), ciclo inteiro, recusas com o motivo e os produtos, e quem alcança cada rota (critério 21).
 */
import { randomUUID } from 'crypto';
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, seedUnit, seedUser } from '@test/helpers';
import { abrirSalao, DIA_AJUSTE, type Salao } from '@test/helpers/stockAdjustment';
import { StockAdjustmentListViewSchema, StockAdjustmentResponseSchema, UnvaluedItemSchema } from '@/features/accounting/dtos/StockAdjustmentDto';
import { DynamicTablePhysicalStockSync } from '@/features/accounting/services/PhysicalStockSync';

const app = makeApp();
const ESTOQUE = '/api/accounting/inventory';
const AJUSTES = `${ESTOQUE}/adjustments`;
const DIA_ESTORNO = '2026-10-20';
type Quem = { id: string; username: string };
let s: Salao;
let n = 0;

const ler = (url: string, query: object = {}, quem: Quem = s.user) => request(app).get(url).query({ unitId: s.unitId, ...query }).set(authHeader(quem));
const enviar = (url: string, corpo: object = {}, quem: Quem = s.user) => request(app).post(url).set(authHeader(quem)).send({ unitId: s.unitId, ...corpo });
const estornar = (id: string, corpo: object = {}, quem?: Quem) => enviar(`${AJUSTES}/${id}/reverse`, { reversalDate: DIA_ESTORNO, ...corpo }, quem);
const novo = () => s.produto(`Shampoo ${(n += 1)}`);
const carregar = async (p: string) => {
  const r = await enviar(AJUSTES, s.corpo('OPENING', [[p, 10, 1_200]]));
  expect(r.status).toBe(201);
  return StockAdjustmentResponseSchema.parse(r.body.data);
};
/** O mês fecha entre o físico e o lançamento: o ajuste fica em APPLYING com o motivo. */
const carregarEParar = async (p: string) => {
  const real = DynamicTablePhysicalStockSync.prototype.recordAdjustmentInbounds;
  jest.spyOn(DynamicTablePhysicalStockSync.prototype, 'recordAdjustmentInbounds').mockImplementationOnce(async function (this: DynamicTablePhysicalStockSync, ...args) {
    await real.apply(this, args);
    await s.periodo('SOFT_CLOSED');
  });
  const ajuste = await carregar(p);
  expect(ajuste).toMatchObject({ status: 'APPLYING', blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN', entryId: null });
  return ajuste.id;
};
/** Tudo o que um ajuste mexe, contado: igual antes e depois = nada foi gravado. */
const retrato = async () => {
  const where = { userId: s.user.id };
  return {
    ajustes: await prisma.stockAdjustment.findMany({ where, orderBy: { id: 'asc' } }),
    subrazao: await prisma.stockMovement.count({ where: { inventoryItem: where } }),
    razao: await prisma.journalEntry.count({ where }),
    fisico: await prisma.dynamicTableData.count({ where: { dynamicTableId: s.tabelas.stockMovements } }),
  };
};

beforeAll(async () => {
  pushTestSchema();
  s = await abrirSalao(app, 'aj-rotas');
  await prisma.accountingPeriod.create({ data: { userId: s.user.id, unitId: s.unitId, year: 2026, month: 11, status: 'OPEN' } });
}, 120_000);
afterEach(async () => {
  jest.restoreAllMocks();
  await s.periodo('OPEN');
});
afterAll(() => prisma.$disconnect());

describe('criar e repetir', () => {
  it('critério 10: 201 cria e aplica; o mesmo pedido de novo é 200 com o mesmo ajuste; corpo diferente é 409, e nada se repete', async () => {
    const p = await novo();
    const corpo = s.corpo('OPENING', [[p, 10, 1_200]]);
    const primeiro = await enviar(AJUSTES, corpo);
    expect([primeiro.status, primeiro.body.data]).toMatchObject([201, { status: 'APPLIED', kind: 'OPENING', valueCents: 12_000 }]);
    const antes = await retrato();
    const segundo = await enviar(AJUSTES, corpo);
    expect([segundo.status, segundo.body.data]).toEqual([200, primeiro.body.data]);
    const outro = await enviar(AJUSTES, { ...corpo, lines: [{ productRef: p, qty: 11, unitCostCents: 1_200 }] });
    expect([outro.status, outro.body.code]).toEqual([409, 'ADJUSTMENT_KEY_REUSED']);
    expect(await retrato()).toEqual(antes);
    expect([await s.lancamentos('inventory.adjustment', primeiro.body.data.id), await s.movimentosFisicos(p)]).toMatchObject([{ length: 1 }, { length: 1 }]);
  });

  it.each([
    ['campo desconhecido', { quantidade: 1 }, 'VALIDATION'],
    ['dia que não existe', { occurredOn: '2026-02-30' }, 'VALIDATION'],
    ['chave que não é uuid', { clientKey: 'a' }, 'VALIDATION'],
    ['nenhuma linha', { lines: [] }, 'VALIDATION'],
    ['501 linhas', { lines: Array.from({ length: 501 }, (_, i) => ({ productRef: `p-${i}`, qty: 1, unitCostCents: 1 })) }, 'VALIDATION'],
    ['quantidade quebrada', { lines: [{ productRef: 'a', qty: 1.5, unitCostCents: 1 }] }, 'VALIDATION'],
    ['produto repetido', { lines: [1, 2].map((qty) => ({ productRef: 'a', qty, unitCostCents: 1 })) }, 'DUPLICATE_PRODUCT_LINE'],
  ])('%s responde 400 e não grava nada', async (_caso, campo, code) => {
    const antes = await retrato();
    const r = await enviar(AJUSTES, { ...s.corpo('OPENING', [['a', 1, 1]]), ...campo });
    expect([r.status, r.body.code ?? 'VALIDATION']).toEqual([400, code]);
    expect(await retrato()).toEqual(antes);
  });

  it('500 linhas passam pelo corpo da requisição: a recusa é a da regra, com os produtos, e não a do tamanho', async () => {
    const lines = Array.from({ length: 500 }, () => ({ productRef: randomUUID(), qty: 1_000_000, unitCostCents: 1 }));
    const r = await enviar(AJUSTES, { ...s.corpo('OPENING', []), lines });
    expect([r.status, r.body.details?.products?.length]).toEqual([400, 500]);
  });

  it('mês fechado responde 422 e não grava nada', async () => {
    const p = await novo();
    await s.periodo('SOFT_CLOSED');
    const antes = await retrato();
    const r = await enviar(AJUSTES, s.corpo('OPENING', [[p, 10, 1_200]]));
    expect([r.status, r.body.code]).toEqual([422, 'ACCOUNTING_PERIOD_NOT_OPEN']);
    expect(await retrato()).toEqual(antes);
  });
});

describe('ciclo pela API', () => {
  it('sem valor → valorar → ver → estornar: cada leitura mostra o estado do momento', async () => {
    const p = await novo();
    await s.entradaManual(p, 10);
    const semValor = async () => (await ler(`${ESTOQUE}/unvalued`)).body.data.map((i: unknown) => UnvaluedItemSchema.parse(i)).filter((i: { productRef: string }) => i.productRef === p);
    expect(await semValor()).toEqual([{ productRef: p, physicalQty: 10, soldWithoutCostQty: 0, valuedQty: 0, unvaluedQty: 10 }]);

    const criado = await enviar(AJUSTES, s.corpo('VALUATION', [[p, 10, 1_200]]));
    expect([criado.status, criado.body.data.status]).toEqual([201, 'APPLIED']);
    expect(await semValor()).toEqual([]);
    const { id } = criado.body.data;
    expect((await ler(`${AJUSTES}/${id}`)).body).toEqual({ success: true, data: criado.body.data });
    const { lines, ...cabecalho } = criado.body.data;
    expect(StockAdjustmentListViewSchema.parse((await ler(AJUSTES, { limit: 1 })).body.data).items).toEqual([{ ...cabecalho, lineCount: lines.length }]);

    const estornado = await estornar(id, { reason: 'custo errado' });
    expect([estornado.status, estornado.body.data]).toMatchObject([200, { id, status: 'REVERSED', blockedReason: null }]);
    const antes = await retrato();
    expect((await estornar(id)).body.data).toEqual(estornado.body.data);
    expect(await retrato()).toEqual(antes);
    expect(await semValor()).toHaveLength(1);
    expect([await s.valorado(p), await s.fisico(p)]).toMatchObject([{ qty: 0, cents: 0 }, 10]);
  });

  it('parado por mês fechado: tentar com data fechada é 422, com data aberta termina; ou desistir devolve tudo', async () => {
    const [p, q] = [await novo(), await novo()];
    const parado = await carregarEParar(p);
    expect(await enviar(`${AJUSTES}/${parado}/retry`, { date: DIA_AJUSTE })).toMatchObject({ status: 422, body: { code: 'ACCOUNTING_PERIOD_NOT_OPEN' } });
    expect(await enviar(`${AJUSTES}/${parado}/retry`, { date: '2026-11-05' })).toMatchObject({ status: 200, body: { data: { status: 'APPLIED', occurredOn: '2026-11-05', blockedReason: null } } });

    await s.periodo('OPEN');
    const desistido = await carregarEParar(q);
    expect(await estornar(desistido)).toMatchObject({ status: 409, body: { code: 'INVALID_STATE' } });
    await s.periodo('OPEN');
    expect(await enviar(`${AJUSTES}/${desistido}/abort`, { reversalDate: DIA_ESTORNO })).toMatchObject({ status: 200, body: { data: { status: 'REVERSED', entryId: null, reversalEntryId: null } } });
    expect([await s.valorado(q), await s.fisico(q)]).toMatchObject([{ qty: 0, cents: 0 }, 0]);
  });

  it('estorno que não cabe responde 409 com os produtos e o motivo de cada um, e nada muda', async () => {
    const p = await novo();
    const { id } = await carregar(p);
    await s.vender(p, 3);
    const antes = await retrato();
    const r = await estornar(id);
    expect([r.status, r.body.code]).toEqual([409, 'REVERSAL_NEEDS_STOCK']);
    expect(r.body.details.products).toEqual([{ productRef: p, name: `Shampoo ${n}`, missingQty: 3, missingValueCents: 3_600, reason: 'REVERSAL_NEEDS_STOCK' }]);
    expect(await retrato()).toEqual(antes);
  });

  it.each([
    ['reverse', { reversalDate: '2026-13-01' }],
    ['reverse', { reversalDate: DIA_ESTORNO, motivo: 'x' }],
    ['abort', {}],
    ['retry', { date: '20/10/2026' }],
    ['retry', { reversalDate: DIA_ESTORNO }],
  ])('%s com %j responde 400', async (acao, corpo) => {
    expect((await enviar(`${AJUSTES}/qualquer/${acao}`, corpo)).status).toBe(400);
  });
});

describe('lista', () => {
  it('a página corta no limite, o total conta tudo e o mais novo vem primeiro (201 ajustes); limite acima de 200 é 400', async () => {
    const unitId = 'unit-aj-pagina';
    await seedUnit({ userId: s.user.id, id: unitId });
    await prisma.stockAdjustment.createMany({
      data: Array.from({ length: 201 }, (_, i) => ({
        userId: s.user.id, unitId, clientKey: randomUUID(), bodyHash: 'h', kind: 'OPENING', status: 'APPLIED', occurredOn: DIA_AJUSTE,
        valueCents: 100, postCents: 100, createdById: s.user.id, createdAt: new Date(2026, 9, 1, 0, 0, i),
      })),
    });
    const [p1, p2] = [await ler(AJUSTES, { unitId, limit: 200 }), await ler(AJUSTES, { unitId, limit: 200, page: 2 })].map((r) => StockAdjustmentListViewSchema.parse(r.body.data));
    expect([p1.items.length, p1.total, p2.items.length, p2.total]).toEqual([200, 201, 1, 201]);
    const ordem = (await prisma.stockAdjustment.findMany({ where: { unitId }, orderBy: { createdAt: 'desc' }, select: { id: true } })).map((a) => a.id);
    expect([...p1.items, ...p2.items].map((i) => i.id)).toEqual(ordem);
    expect((await ler(AJUSTES, { limit: 201 })).status).toBe(400);
    expect((await ler(AJUSTES, { status: 'APPLIED' })).status).toBe(400);
  });
});

describe('critério 21: quem alcança cada rota', () => {
  let id: string;
  const rotas = (unitId: string): Array<[string, (quem: Quem) => request.Test]> => [
    ['GET /unvalued', (q) => ler(`${ESTOQUE}/unvalued`, { unitId }, q)],
    ['GET /adjustments', (q) => ler(AJUSTES, { unitId }, q)],
    ['GET /adjustments/:id', (q) => ler(`${AJUSTES}/${id}`, { unitId }, q)],
    ['POST /adjustments', (q) => enviar(AJUSTES, { ...s.corpo('OPENING', [['a', 1, 1]]), unitId }, q)],
    ['POST retry', (q) => enviar(`${AJUSTES}/${id}/retry`, { unitId }, q)],
    ['POST abort', (q) => enviar(`${AJUSTES}/${id}/abort`, { unitId, reversalDate: DIA_ESTORNO }, q)],
    ['POST reverse', (q) => enviar(`${AJUSTES}/${id}/reverse`, { unitId, reversalDate: DIA_ESTORNO }, q)],
  ];
  const chamarTodas = async (unitId: string, quem: Quem) => {
    const antes = await retrato();
    const respostas: Array<[string, number, string | undefined]> = [];
    for (const [nome, chamar] of rotas(unitId)) {
      const r = await chamar(quem);
      respostas.push([nome, r.status, r.body.code]);
    }
    expect(await retrato()).toEqual(antes);
    return respostas;
  };
  const todas = (status: number, code?: string) => rotas('').map(([nome]) => [nome, status, code]);

  beforeAll(async () => {
    id = (await carregar(await novo())).id;
  });

  it('dono de outra conta: 404 em toda rota, na unidade alheia; na unidade dele, o id alheio também é 404', async () => {
    const outro = await seedUser({ username: 'aj-outro' });
    expect(await chamarTodas(s.unitId, outro)).toEqual(todas(404, 'UNIT_NOT_FOUND'));
    await seedUnit({ userId: outro.id, id: 'unit-aj-outro' });
    const comId = (await chamarTodas('unit-aj-outro', outro)).filter(([nome]) => !['GET /unvalued', 'GET /adjustments', 'POST /adjustments'].includes(nome));
    expect(comId.map(([, status]) => status)).toEqual([404, 404, 404, 404]);
  });

  it('funcionário: 403 MEMBER_ROUTE_NOT_ENABLED em toda rota; sem token, 401', async () => {
    const func = await seedUser({ username: 'aj-func' });
    const role = await prisma.tenantRole.create({ data: { tenantUserId: s.user.id, key: 'caixa', label: 'Caixa', capabilities: ['accounting.read'], tableGrants: [] } });
    await prisma.tenantMembership.create({ data: { tenantUserId: s.user.id, memberUserId: func.id, status: 'ACTIVE', invitedById: s.user.id, roles: { create: [{ roleId: role.id, assignedById: s.user.id }] } } });
    expect(await chamarTodas(s.unitId, func)).toEqual(todas(403, 'MEMBER_ROUTE_NOT_ENABLED'));
    expect((await request(app).get(AJUSTES).query({ unitId: s.unitId })).status).toBe(401);
    expect((await request(app).post(AJUSTES).send(s.corpo('OPENING', [['a', 1, 1]]))).status).toBe(401);
  });

  it('a unidade B do mesmo dono não vê nem mexe no ajuste da unidade A', async () => {
    const unitId = 'unit-aj-b';
    await seedUnit({ userId: s.user.id, id: unitId });
    expect((await ler(AJUSTES, { unitId })).body.data).toEqual({ items: [], total: 0 });
    const antes = await retrato();
    for (const [nome, chamar] of rotas(unitId).filter(([rota]) => rota.includes(':id') || /retry|abort|reverse/.test(rota))) {
      expect([nome, (await chamar(s.user)).status]).toEqual([nome, 404]);
    }
    expect(await retrato()).toEqual(antes);
  });
});
