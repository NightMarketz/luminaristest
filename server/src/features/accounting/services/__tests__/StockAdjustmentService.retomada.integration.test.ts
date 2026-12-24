/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-12, EV-13 e EV-14: tentar de novo (com data nova enquanto o lançamento não existe), a passada do reconcile
 * que termina o que parou, e as vendas que esperavam o valor do produto (critérios 7, 8 e 13).
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { ConflictError } from '@/lib/errors';
import { makeApp, pushTestSchema } from '@test/helpers';
import { abrirSalao, DIA_AJUSTE, type Salao } from '@test/helpers/stockAdjustment';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { DynamicTablePhysicalStockSync } from '@/features/accounting/services/PhysicalStockSync';
import { PostingService } from '@/features/accounting/services/PostingService';
import { ReconcilePendingService } from '@/features/accounting/services/ReconcilePendingService';
import { ReconcilePendingRepository } from '@/features/accounting/repositories/ReconcilePendingRepository';
import { StockAdjustmentRepository } from '@/features/accounting/repositories/StockAdjustmentRepository';
import { reconcileStockAdjustments, runAccountingSyncReconcile } from '@/jobs/accountingSyncReconcile.job';

const NOVEMBRO = '2026-11-05';
const DIA_ESTORNO = '2026-10-20';
let s: Salao;
let n = 0;
beforeAll(async () => {
  pushTestSchema();
  s = await abrirSalao(makeApp(), 'aj-retomada');
  await prisma.accountingPeriod.create({ data: { userId: s.user.id, unitId: s.unitId, year: 2026, month: 11, status: 'OPEN' } });
}, 120_000);
afterEach(async () => {
  jest.restoreAllMocks();
  await s.periodo('OPEN');
});
afterAll(() => prisma.$disconnect());

const servico = () => getFactory().getStockAdjustmentService();
const tentar = (id: string, date?: string) => servico().resume(s.scope(), id, { date });
const estornar = (id: string) => servico().reverse(s.scope(), id, { unitId: s.unitId, reversalDate: DIA_ESTORNO });
const desistir = (id: string) => servico().abort(s.scope(), id, { unitId: s.unitId, reversalDate: DIA_ESTORNO });
const novo = (nome = 'Produto') => s.produto(`${nome} ${(n += 1)}`);
const linha = (id: string) => prisma.stockAdjustment.findUniqueOrThrow({ where: { id } });
const ultimo = () => prisma.stockAdjustment.findFirstOrThrow({ where: { userId: s.user.id }, orderBy: { createdAt: 'desc' } });
const carregar = (p: string) => s.ajustar(s.corpo('OPENING', [[p, 10, 1_200]]));
const lancamento = (id: string | null) => prisma.journalEntry.findUniqueOrThrow({ where: { id: id! } });
/** O processo cai na próxima vez que chegar neste passo. */
const cai = (alvo: object, metodo: string) => jest.spyOn(alvo as never, metodo as never).mockRejectedValueOnce(new Error('processo caiu') as never);
/** O mês fecha logo depois do passo físico: o lançamento é recusado e a intenção fica. */
const fechaDepoisDoFisico = (metodo: 'recordAdjustmentInbounds' | 'recordAdjustmentReversals') => {
  const real = DynamicTablePhysicalStockSync.prototype[metodo] as (...args: unknown[]) => Promise<void>;
  jest.spyOn(DynamicTablePhysicalStockSync.prototype, metodo).mockImplementationOnce(async function (this: unknown, ...args: unknown[]) {
    await real.apply(this, args);
    await s.periodo('SOFT_CLOSED');
  });
};
const cargaBloqueada = async (p: string) => {
  fechaDepoisDoFisico('recordAdjustmentInbounds');
  const r = await carregar(p);
  expect(r).toMatchObject({ status: 'APPLYING', blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN', entryId: null });
  return r.id;
};
const recusaSemMudar = async (id: string, chamada: () => Promise<unknown>, erro: object) => {
  const antes = await linha(id);
  await expect(chamada()).rejects.toMatchObject(erro);
  expect(await linha(id)).toEqual(antes);
};
const pendencia = (sourceType: string, sourceId: string) => prisma.reconcilePendingItem.findFirst({ where: { userId: s.user.id, unitId: s.unitId, sourceType, sourceId } });

describe('tentar de novo (EV-12)', () => {
  it('critério 13: mês fechado antes do lançamento; com data em mês aberto termina APPLIED, com o lançamento nessa data e uma vez só', async () => {
    const p = await novo();
    const id = await cargaBloqueada(p);
    await expect(tentar(id)).resolves.toMatchObject({ status: 'APPLYING', blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN' });
    await recusaSemMudar(id, () => tentar(id, '2026-10-16'), { statusCode: 422, errorCode: 'ACCOUNTING_PERIOD_NOT_OPEN' });
    const r = await tentar(id, NOVEMBRO);
    expect(r).toMatchObject({ status: 'APPLIED', occurredOn: NOVEMBRO, blockedReason: null, entryId: expect.any(String) });
    expect((await lancamento(r.entryId)).date).toEqual(new Date(NOVEMBRO));
    expect(await s.lancamentos('inventory.adjustment', id)).toEqual([[['1.1.3.01', 12_000, 0], ['2.3.4.01', 0, 12_000]]]);
    expect([await s.valorado(p), await s.fisico(p)]).toEqual([{ qty: 10, cents: 12_000, movimentos: 1 }, 10]);
  });

  it('lançamento que já existe: data nova é 409 e não muda nada; sem data, ou com a mesma, termina', async () => {
    const p = await novo();
    cai(StockAdjustmentRepository.prototype, 'markApplied');
    await expect(carregar(p)).rejects.toThrow('processo caiu');
    const { id } = await ultimo();
    await recusaSemMudar(id, () => tentar(id, NOVEMBRO), { statusCode: 409, errorCode: 'INVALID_STATE', message: expect.stringContaining(DIA_AJUSTE) });
    await expect(tentar(id, DIA_AJUSTE)).resolves.toMatchObject({ status: 'APPLIED', occurredOn: DIA_AJUSTE });
    expect(await s.lancamentos('inventory.adjustment', id)).toHaveLength(1);
  });

  it('estorno parado no mês fechado aceita data nova; depois do lançamento do estorno, não', async () => {
    const [p, outro] = [await novo(), await novo()];
    const [{ id }, { id: idOutro }] = [await carregar(p), await carregar(outro)];
    fechaDepoisDoFisico('recordAdjustmentReversals');
    await expect(estornar(id)).resolves.toMatchObject({ status: 'REVERSING', blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN' });
    const r = await tentar(id, NOVEMBRO);
    expect(r).toMatchObject({ status: 'REVERSED', occurredOn: DIA_AJUSTE, reversalEntryId: expect.any(String) });
    expect((await lancamento(r.reversalEntryId)).date).toEqual(new Date(NOVEMBRO));
    expect(await linha(id)).toMatchObject({ reversalDate: NOVEMBRO });
    expect([await s.valorado(p), await s.fisico(p)]).toEqual([{ qty: 0, cents: 0, movimentos: 2 }, 0]);

    await s.periodo('OPEN');
    cai(StockAdjustmentRepository.prototype, 'markReversed');
    await expect(estornar(idOutro)).rejects.toThrow('processo caiu');
    await recusaSemMudar(idOutro, () => tentar(idOutro, NOVEMBRO), { statusCode: 409, errorCode: 'INVALID_STATE', message: expect.stringContaining(DIA_ESTORNO) });
    await expect(tentar(idOutro)).resolves.toMatchObject({ status: 'REVERSED' });
  }, 30_000);

  it('terminado volta como está, com data ou sem; posse viva é 409 ADJUSTMENT_BUSY sem trocar a data; de outra conta é 404', async () => {
    const pronto = await carregar(await novo());
    for (const date of [undefined, NOVEMBRO]) await expect(tentar(pronto.id, date)).resolves.toEqual(pronto);

    const id = await cargaBloqueada(await novo());
    await prisma.stockAdjustment.update({ where: { id }, data: { leaseOwner: 'outro', leaseUntil: new Date(Date.now() + 60_000) } });
    for (const date of [undefined, NOVEMBRO]) await recusaSemMudar(id, () => tentar(id, date), { statusCode: 409, errorCode: 'ADJUSTMENT_BUSY' });
    const alheio = resolveAccountingScopeInternal({ userId: 'outra-conta' }, s.unitId);
    for (const date of [undefined, NOVEMBRO]) await recusaSemMudar(id, () => servico().resume(alheio, id, { date }), { statusCode: 404 });
    await prisma.stockAdjustment.update({ where: { id }, data: { leaseOwner: null, leaseUntil: null } });
    await expect(tentar(id, NOVEMBRO)).resolves.toMatchObject({ status: 'APPLIED' });
  }, 30_000);
});

describe('vendas que esperavam o valor do produto (EV-14)', () => {
  /** Venda finalizada sem custo, com a pendência que o reconcile deixou; a linha da venda é de antes da janela dele. */
  const venderSemCusto = async (p: string, qty = 2) => {
    const saleId = await s.vender(p, qty);
    await new ReconcilePendingRepository().upsertPending(s.scope(), { sourceType: 'sale.cogs', sourceId: saleId, reasonCode: 'STOCK_NOT_VALUED', reasonDetail: 'sem valor' });
    await prisma.dynamicTableData.update({ where: { id: saleId }, data: { updatedAt: new Date('2026-10-19T12:00:00Z') } });
    return saleId;
  };
  const produtoVendidoSemCusto = async (vendas = 1) => {
    const p = await novo();
    await s.entradaManual(p, 10);
    const saleIds: string[] = [];
    for (let i = 0; i < vendas; i++) saleIds.push(await venderSemCusto(p));
    return { p, saleIds };
  };
  const valorar = (p: string) => s.ajustar(s.corpo('VALUATION', [[p, 10, 1_200]]));
  /** Quantas vezes a venda foi custeada: `[lançamentos, movimentos de saída]`. */
  const custos = async (saleId: string) => [(await s.lancamentos('sale.cogs', saleId)).length, await prisma.stockMovement.count({ where: { sourceId: saleId, kind: 'COGS' } })];
  const aberta = async (saleId: string) => (await pendencia('sale.cogs', saleId))!.resolvedAt === null;
  /** `depois` roda no fim da retomada da primeira venda. */
  const depoisDaPrimeiraVenda = (depois: () => Promise<unknown>) => {
    const real = ReconcilePendingService.prototype.rescan;
    return jest.spyOn(ReconcilePendingService.prototype, 'rescan').mockImplementationOnce(async function (this: ReconcilePendingService, ...args) {
      const r = await real.apply(this, args);
      await depois();
      return r;
    });
  };

  it('critério 7: a venda antiga ganha o custo na mesma chamada, sem que a linha dela seja regravada', async () => {
    const { p, saleIds: [saleId] } = await produtoVendidoSemCusto();
    const antes = await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: saleId } });
    await expect(valorar(p)).resolves.toMatchObject({ status: 'APPLIED' });
    expect(await s.lancamentos('sale.cogs', saleId)).toEqual([[['1.1.3.01', 0, 2_400], ['4.2', 2_400, 0]]]);
    expect([await s.valorado(p), await s.fisico(p)]).toMatchObject([{ qty: 8, cents: 9_600 }, 8]);
    expect(await aberta(saleId)).toBe(false);
    expect(await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: saleId } })).toEqual(antes);
  });

  it('critério 8: venda devolvida, antes do ajuste ou no meio da retomada, não ganha custo nem baixa', async () => {
    const { p, saleIds } = await produtoVendidoSemCusto(3);
    await s.devolver(saleIds[0]);
    const retomadas = depoisDaPrimeiraVenda(() => s.devolver(saleIds[2]));
    await expect(valorar(p)).resolves.toMatchObject({ status: 'APPLIED' });
    expect(retomadas).toHaveBeenCalledTimes(1);
    expect([await custos(saleIds[0]), await custos(saleIds[1]), await custos(saleIds[2])]).toEqual([[0, 0], [1, 1], [0, 0]]);
    expect([await s.valorado(p), await s.fisico(p)]).toMatchObject([{ qty: 8, cents: 9_600 }, 8]);
  }, 30_000);

  it('venda que falha, por exceção ou por outro produto sem valor, fica pendente e não segura a outra nem o fecho', async () => {
    const { p, saleIds } = await produtoVendidoSemCusto(2);
    const semValor = await novo('Sem valor');
    await s.entradaManual(semValor, 5);
    const mista = await s.linha('sales', { unitId: s.unitId, date: '2026-10-19', status: 'Draft', simpleCustomer: true, simpleCustomerName: 'Bia' });
    for (const productId of [p, semValor]) await s.linha('saleItems', { saleId: mista, type: 'Product', productId, description: 'item', quantity: 1, unitPrice: 50 });
    await prisma.dynamicTableData.update({ where: { id: mista }, data: { data: { ...((await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: mista } })).data as object), status: 'Finalized' } } });
    await new ReconcilePendingRepository().upsertPending(s.scope(), { sourceType: 'sale.cogs', sourceId: mista, reasonCode: 'STOCK_NOT_VALUED', reasonDetail: 'sem valor' });
    cai(ReconcilePendingService.prototype, 'rescan');
    await expect(valorar(p)).resolves.toMatchObject({ status: 'APPLIED', blockedReason: null });
    expect([await custos(saleIds[0]), await custos(saleIds[1]), await custos(mista)]).toEqual([[0, 0], [1, 1], [0, 0]]);
    expect([await aberta(saleIds[0]), await aberta(saleIds[1]), await aberta(mista)]).toEqual([true, false, true]);
  }, 30_000);

  it('queda antes das vendas ou antes do fecho: tentar de novo custeia cada venda uma vez só', async () => {
    for (const passo of ['vendas', 'fecho'] as const) {
      const { p, saleIds: [saleId] } = await produtoVendidoSemCusto();
      if (passo === 'fecho') cai(StockAdjustmentRepository.prototype, 'markApplied');
      else {
        const real = PostingService.prototype.postEntry;
        jest.spyOn(PostingService.prototype, 'postEntry').mockImplementationOnce(async function (this: PostingService, ...args) {
          await real.apply(this, args);
          throw new Error('processo caiu');
        });
      }
      await expect(valorar(p)).rejects.toThrow('processo caiu');
      expect(await custos(saleId)).toEqual(passo === 'fecho' ? [1, 1] : [0, 0]);
      await expect(tentar((await ultimo()).id)).resolves.toMatchObject({ status: 'APPLIED' });
      expect(await custos(saleId)).toEqual([1, 1]);
      expect(await s.valorado(p)).toMatchObject({ qty: 8, cents: 9_600 });
    }
  }, 30_000);

  it('venda de mês fechado: a baixa sai do estoque e a pendência passa a dizer que o mês está fechado; reaberto, reprocessar lança uma vez só', async () => {
    const { p, saleIds: [saleId] } = await produtoVendidoSemCusto();
    await s.periodo('SOFT_CLOSED');
    await expect(s.ajustar(s.corpo('VALUATION', [[p, 10, 1_200]], { occurredOn: NOVEMBRO }))).resolves.toMatchObject({ status: 'APPLIED' });
    const item = await pendencia('sale.cogs', saleId);
    expect(item).toMatchObject({ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', attempts: 2, resolvedAt: null });
    expect(item!.reasonDetail).not.toBe('sem valor');
    expect([await custos(saleId), await s.valorado(p)]).toMatchObject([[0, 1], { qty: 8, cents: 9_600 }]);
    await s.periodo('OPEN');
    await getFactory().getReconcilePendingService().rescan(s.scope(), { unitId: s.unitId, ids: [item!.id] });
    expect([await custos(saleId), await aberta(saleId)]).toEqual([[1, 1], false]);
  });

  it('estornar ou desistir durante a retomada das vendas é 409, e ela termina', async () => {
    const { p, saleIds } = await produtoVendidoSemCusto(2);
    const recusas: unknown[] = [];
    depoisDaPrimeiraVenda(async () => {
      const { id } = await ultimo();
      for (const chamada of [estornar, desistir]) recusas.push(await chamada(id).catch((e: ConflictError) => e.errorCode));
    });
    await expect(valorar(p)).resolves.toMatchObject({ status: 'APPLIED' });
    expect(recusas).toEqual(['INVALID_STATE', 'ADJUSTMENT_BUSY']);
    expect([await custos(saleIds[0]), await custos(saleIds[1])]).toEqual([[1, 1], [1, 1]]);
  }, 30_000);

  it('quem perde a posse entre duas vendas para ali: nem a outra venda, nem o fecho', async () => {
    const { p, saleIds } = await produtoVendidoSemCusto(2);
    depoisDaPrimeiraVenda(async () => prisma.stockAdjustment.update({ where: { id: (await ultimo()).id }, data: { leaseOwner: 'outro', leaseUntil: new Date(Date.now() + 60_000) } }));
    await expect(valorar(p)).rejects.toMatchObject({ errorCode: 'ADJUSTMENT_BUSY' });
    const { id, ...parado } = await ultimo();
    expect(parado).toMatchObject({ status: 'APPLYING', leaseOwner: 'outro' });
    expect([await custos(saleIds[0]), await custos(saleIds[1])]).toEqual([[1, 1], [0, 0]]);
    await prisma.stockAdjustment.update({ where: { id }, data: { leaseUntil: new Date(0) } });
    await expect(tentar(id)).resolves.toMatchObject({ status: 'APPLIED' });
    expect([await custos(saleIds[0]), await custos(saleIds[1])]).toEqual([[1, 1], [1, 1]]);
  }, 30_000);
});

describe('passada do reconcile (EV-13)', () => {
  const envelhecer = (id: string, minutos: number, posse: Date | null = null) =>
    prisma.stockAdjustment.update({ where: { id }, data: { updatedAt: new Date(Date.now() - minutos * 60_000), leaseUntil: posse, leaseOwner: posse && 'outro' } });

  it('termina o que parou há mais de 5 minutos, indo ou voltando; não toca no recente nem no que alguém está fazendo', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      cai(PostingService.prototype, i === 3 ? 'reverseEntry' : 'postEntry');
      if (i === 3) await expect(estornar((await carregar(await novo())).id)).rejects.toThrow('processo caiu');
      else await expect(carregar(await novo())).rejects.toThrow('processo caiu');
      ids.push((await ultimo()).id);
    }
    const [parado, recente, emAndamento, voltando] = ids;
    await envelhecer(parado, 6);
    await envelhecer(recente, 4);
    await envelhecer(emAndamento, 6, new Date(Date.now() + 60_000));
    await envelhecer(voltando, 6);
    await runAccountingSyncReconcile();
    expect((await Promise.all(ids.map(linha))).map((a) => a.status)).toEqual(['APPLIED', 'APPLYING', 'APPLYING', 'REVERSED']);
    expect(await pendencia('inventory.adjustment', parado)).toBeNull();
    await envelhecer(emAndamento, 6, new Date(0));
    for (const id of [recente, emAndamento]) await tentar(id);
  }, 60_000);

  it('bloqueado vira pendência com o motivo; o mês reabre e reprocessar a pendência termina o ajuste e a resolve', async () => {
    const id = await cargaBloqueada(await novo());
    await s.periodo('OPEN');
    const outro = await cargaBloqueada(await novo());
    for (const a of [id, outro]) await envelhecer(a, 6);
    await runAccountingSyncReconcile();
    const item = await pendencia('inventory.adjustment', id);
    expect(item).toMatchObject({ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', reasonDetail: expect.stringContaining('fechado'), resolvedAt: null });
    // O motivo é o da última tentativa: o que parava antes pode já não ser o que para agora.
    await prisma.reconcilePendingItem.update({ where: { id: item!.id }, data: { reasonCode: 'PHYSICAL_BLOCKED', reasonDetail: 'antes' } });
    await expect(getFactory().getReconcilePendingService().rescan(s.scope(), { unitId: s.unitId, ids: [item!.id] })).resolves.toEqual({ attempted: 1, resolved: 0, stillPending: 1 });
    expect(await pendencia('inventory.adjustment', id)).toMatchObject({ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', reasonDetail: item!.reasonDetail, attempts: 2 });
    await s.periodo('OPEN');
    await expect(getFactory().getReconcilePendingService().rescan(s.scope(), { unitId: s.unitId, ids: [item!.id] })).resolves.toEqual({ attempted: 1, resolved: 1, stillPending: 0 });
    expect([(await linha(id)).status, (await pendencia('inventory.adjustment', id))!.resolvedAt]).toEqual(['APPLIED', expect.any(Date)]);
    // Resolvida também quando quem termina é a pessoa, e quando ela desiste.
    await expect(desistir(outro)).resolves.toMatchObject({ status: 'REVERSED' });
    expect((await pendencia('inventory.adjustment', outro))!.resolvedAt).toEqual(expect.any(Date));
  }, 60_000);

  it('um ajuste que falha não para os outros; quem está ocupado não vira pendência', async () => {
    const respostas: Record<string, () => Promise<{ status: 'APPLIED' | 'APPLYING'; blockedReason: string | null }>> = {
      cai: async () => { throw new Error('banco ocupado'); },
      ocupado: async () => { throw new ConflictError('em andamento', 'ADJUSTMENT_BUSY'); },
      fisico: async () => ({ status: 'APPLYING', blockedReason: 'PHYSICAL_BLOCKED' }),
      tomado: async () => ({ status: 'APPLYING', blockedReason: null }),
      pronto: async () => ({ status: 'APPLIED', blockedReason: null }),
    };
    const reportPending = jest.fn(async () => undefined);
    const summary = await reconcileStockAdjustments({
      listStalled: async () => Object.keys(respostas).map((adjustmentId) => ({ ownerUserId: 'dono', unitId: 'u1', adjustmentId })),
      resume: (scope, id) => (expect(scope).toMatchObject({ ownerUserId: 'dono', unitId: 'u1' }), respostas[id]()),
      reportPending,
    });
    expect(summary).toMatchObject({ total: 5, synced: 1, blocked: 1, failed: 1, idempotentHits: 2 });
    expect(reportPending.mock.calls).toMatchObject([
      [{ sourceType: 'inventory.adjustment', sourceId: 'cai', reasonCode: 'FAILED', reasonDetail: 'banco ocupado' }],
      [{ sourceType: 'inventory.adjustment', sourceId: 'fisico', reasonCode: 'PHYSICAL_BLOCKED', reasonDetail: expect.stringContaining('estoque físico') }],
    ]);
  });
});
