/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-10 e EV-11: estornar um ajuste aplicado e desistir de um que parou no meio. Recusa não muda nada; queda em
 * qualquer intervalo se retoma sem repetir; o que volta é só o que o ajuste gravou, ao valor original.
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { makeApp, pushTestSchema } from '@test/helpers';
import { abrirSalao, DIA_AJUSTE, type Salao } from '@test/helpers/stockAdjustment';
import { DynamicTablePhysicalStockSync } from '@/features/accounting/services/PhysicalStockSync';
import { PostingService } from '@/features/accounting/services/PostingService';
import { StockAdjustmentRepository } from '@/features/accounting/repositories/StockAdjustmentRepository';

const DIA_ESTORNO = '2026-10-20';
let s: Salao;
let n = 0;
beforeAll(async () => {
  pushTestSchema();
  s = await abrirSalao(makeApp(), 'aj-estorno');
}, 120_000);
afterEach(() => jest.restoreAllMocks());
afterAll(() => prisma.$disconnect());

const servico = () => getFactory().getStockAdjustmentService();
const novo = (nome = 'Produto') => s.produto(`${nome} ${(n += 1)}`);
const estornar = (id: string, over: { reversalDate?: string; reason?: string } = {}) => servico().reverse(s.scope(), id, { unitId: s.unitId, reversalDate: DIA_ESTORNO, ...over });
const desistir = (id: string, reversalDate = DIA_ESTORNO) => servico().abort(s.scope(), id, { unitId: s.unitId, reversalDate });
const carregar = async (p: string, qty = 10, custo = 1_200) => (await s.ajustar(s.corpo('OPENING', [[p, qty, custo]]))).id;
const linha = (id: string) => prisma.stockAdjustment.findUniqueOrThrow({ where: { id } });
const ultimo = () => prisma.stockAdjustment.findFirstOrThrow({ where: { userId: s.user.id }, orderBy: { createdAt: 'desc' } });
/** Entrada a outro custo, só com o que a compra faz no subrazão e no físico. */
const comprar = async (p: string, qty: number, cents: number) => {
  await getFactory().getInventoryService().receiveStock(s.scope(), { productRef: p, qty, totalValueCents: cents, occurredAt: new Date(DIA_AJUSTE), sourceType: 'inventory.inbound', sourceId: `titulo-${p}-${(n += 1)}` });
  await s.entradaManual(p, qty);
};
/** Tudo o que uma recusa não pode mudar. */
const foto = async (id: string, ...produtos: string[]) => ({
  ajuste: await linha(id).then(({ updatedAt: _u, ...a }) => a),
  valorado: await Promise.all(produtos.map((p) => s.valorado(p))),
  fisico: await Promise.all(produtos.map((p) => s.fisico(p))),
  linhasFisicas: (await Promise.all(produtos.map((p) => s.movimentosFisicos(p)))).flat().length,
  lancamentos: await prisma.journalEntry.count({ where: { userId: s.user.id } }),
  trilha: await prisma.auditEvent.count({ where: { scopeUserId: s.user.id } }),
});
const recusaSemMudar = async (id: string, p: string, chamada: () => Promise<unknown>, erro: object) => {
  const antes = await foto(id, p);
  await expect(chamada()).rejects.toMatchObject(erro);
  expect(await foto(id, p)).toEqual(antes);
};
const saidas = async (p: string) => (await s.movimentosFisicos(p)).filter((m) => m.type === 'Out' && String(m.detailKey ?? '').endsWith(':R')).map((m) => m.quantity);
/** A carga parou no lançamento: o mês fechou entre a transação e ele; depois o mês reabre. */
const cargaParada = async (p: string, qty = 10, custo = 1_200) => {
  jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('processo caiu'));
  await expect(carregar(p, qty, custo)).rejects.toThrow('processo caiu');
  const { id, status } = await ultimo();
  expect(status).toBe('APPLYING');
  return id;
};
/** Estorno de uma carga de `qty` a `cents` terminado, uma vez só, com o produto de volta a zero. */
const conferirVolta = async (id: string, p: string, qty: number, cents: number) => {
  const { entryId } = await linha(id);
  expect(await linha(id)).toMatchObject({ status: 'REVERSED', reversalEntryId: expect.any(String), blockedReason: null, leaseOwner: null });
  expect(await s.valorado(p)).toEqual({ qty: 0, cents: 0, movimentos: 2 });
  expect(await s.fisico(p)).toBe(0);
  expect(await saidas(p)).toEqual([qty]);
  expect(await s.lancamentos('reversal', entryId!)).toEqual([[['1.1.3.01', 0, cents], ['2.3.4.01', cents, 0]]]);
};

describe('estorno de ajuste aplicado (EV-10)', () => {
  it('critério 14: sem venda, volta o subrazão ao valor original, o razão e o físico; repetir devolve o mesmo', async () => {
    const p = await novo();
    const id = await carregar(p);
    const r = await estornar(id, { reason: 'custo digitado errado' });
    expect(r).toMatchObject({ id, status: 'REVERSED', blockedReason: null, reversalEntryId: expect.any(String) });
    await conferirVolta(id, p, 10, 12_000);
    const mov = await prisma.stockMovement.findFirstOrThrow({ where: { sourceId: `${id}:reversal` } });
    expect(mov).toMatchObject({ kind: 'REVERSAL', sourceType: 'inventory.adjustment', qtyDelta: -10, valueCentsDelta: -12_000n, occurredAt: new Date(DIA_ESTORNO) });
    const estorno = await prisma.journalEntry.findUniqueOrThrow({ where: { id: r.reversalEntryId! } });
    expect(estorno).toMatchObject({ date: new Date(DIA_ESTORNO), description: expect.stringContaining('motivo: custo digitado errado') });
    const antes = await foto(id, p);
    await expect(estornar(id)).resolves.toEqual(r);
    expect(await foto(id, p)).toEqual(antes);
  });

  it('a trilha tem aplicado e estornado, sem nome de produto nem o motivo digitado', async () => {
    const p = await novo('Nome Secreto');
    const id = await carregar(p, 2, 500);
    const { reversalEntryId } = await estornar(id, { reason: 'pedido da Ana Souza' });
    const eventos = await prisma.auditEvent.findMany({ where: { targetId: { in: [id, reversalEntryId!] } }, orderBy: { seq: 'asc' } });
    expect(eventos.map((e) => e.eventType)).toEqual(['inventory.adjustment_applied', 'inventory.adjustment_reversed', 'entry.reversed']);
    expect(JSON.parse(eventos[1].payload)).toEqual({ kind: 'OPENING', lineCount: '1', valueCents: '1000', reversalDate: DIA_ESTORNO, reasonPresent: 'true' });
    expect(eventos.map((e) => e.payload).join()).not.toMatch(/Secreto|Souza/);
  });

  it('critério 15: 4 das 10 vendidas: 409 REVERSAL_NEEDS_STOCK com o produto e o que falta, e nada muda', async () => {
    const [p, inteiro] = [await novo('Vendido'), await novo('Inteiro')];
    const { id } = await s.ajustar(s.corpo('OPENING', [[p, 10, 1_200], [inteiro, 3, 100]]));
    await s.vender(p, 4);
    await recusaSemMudar(id, p, () => estornar(id), {
      statusCode: 409,
      errorCode: 'REVERSAL_NEEDS_STOCK',
      message: expect.stringMatching(/estornar.*Vendido \d+ \(faltam 4 un\.\)/),
      details: { products: [{ productRef: p, missingQty: 4, reason: 'REVERSAL_NEEDS_STOCK' }] },
    });
    expect(await s.valorado(inteiro)).toEqual({ qty: 3, cents: 300, movimentos: 1 });
  }, 30_000);

  it('critérios 16 e 32: valor que não cobre a linha, e valor que sobraria sem unidade: 409 com o código próprio, sem mudar nada', async () => {
    const [barato, caro] = [await novo('Barato'), await novo('Caro')];
    const [idBarato, idCaro] = [await carregar(barato), await carregar(caro)];
    await comprar(barato, 10, 6_000);
    await comprar(caro, 10, 15_000);
    await s.vender(barato, 10); // média 900: ficam 10 un. e 9000
    await s.vender(caro, 10); // média 1350: ficam 10 un. e 13500
    await recusaSemMudar(idBarato, barato, () => estornar(idBarato), {
      statusCode: 409, errorCode: 'REVERSAL_NEEDS_VALUE', details: { products: [{ productRef: barato, missingQty: 0, missingValueCents: 3_000 }] },
    });
    await recusaSemMudar(idCaro, caro, () => estornar(idCaro), {
      statusCode: 409, errorCode: 'REVERSAL_LEAVES_VALUE', details: { products: [{ productRef: caro, leftValueCents: 1_500 }] },
    });
  }, 60_000);

  it('unidade que saiu ou está reservada só no físico também recusa: o ajuste não entra em REVERSING para ficar preso', async () => {
    const [saiu, reservado] = [await novo('Saiu'), await novo('Reservado')];
    const [idSaiu, idReservado] = [await carregar(saiu), await carregar(reservado)];
    await s.linha('stockMovements', { productId: saiu, unitId: s.unitId, type: 'Out', quantity: 3, reason: 'Adjustment' });
    await prisma.dynamicTableData.updateMany({
      where: { dynamicTableId: s.tabelas.productUnits, data: { path: '$.productId', equals: reservado } },
      data: { data: { productId: reservado, unitId: s.unitId, stock: 10, reserved: 2 } },
    });
    await recusaSemMudar(idSaiu, saiu, () => estornar(idSaiu), { errorCode: 'REVERSAL_NEEDS_STOCK', details: { products: [{ productRef: saiu, missingQty: 3 }] } });
    await recusaSemMudar(idReservado, reservado, () => estornar(idReservado), { errorCode: 'REVERSAL_NEEDS_STOCK', details: { products: [{ productRef: reservado, missingQty: 2 }] } });
  });

  it('critério 28: carga estornada se refaz com outro custo, também depois de venda cancelada', async () => {
    const p = await novo();
    const antes = await s.saldo('1.1.3.01');
    const id = await carregar(p);
    // Hoje a venda desfeita devolve só o físico; quem devolve o valorado e o custo é a E-1 (BRIEF da devolução, item 1), por estas chamadas.
    const saleId = await s.vender(p, 2);
    await s.devolver(saleId);
    await expect(estornar(id)).rejects.toMatchObject({ errorCode: 'REVERSAL_NEEDS_STOCK' });
    await getFactory().getInventoryService().reverseStockForSale(s.scope(), { saleId, reversalEventId: `sale.cancelled:${saleId}`, reversalDate: new Date(DIA_ESTORNO) });
    const cmv = (await getFactory().getPostingService().findEntryBySource(s.scope(), 'sale.cogs', saleId))!;
    await getFactory().getPostingService().reverseEntry(s.scope(), { unitId: s.unitId, lancamentoId: cmv.id, reversalPostingDate: DIA_ESTORNO, reason: 'venda desfeita', automaticWriter: true });
    await estornar(id);
    await expect(s.ajustar(s.corpo('OPENING', [[p, 10, 1_500]]))).resolves.toMatchObject({ status: 'APPLIED' });
    expect(await s.valorado(p)).toMatchObject({ qty: 10, cents: 15_000 });
    expect(await s.fisico(p)).toBe(10);
    expect((await s.saldo('1.1.3.01')) - antes).toBe(15_000);
  }, 30_000);

  it('critério 30: estornar a valoração não mexe no físico, e o produto volta à lista "sem valor"', async () => {
    const p = await novo();
    await s.entradaManual(p, 10);
    const { id } = await s.ajustar(s.corpo('VALUATION', [[p, 10, 1_200]]));
    await expect(estornar(id)).resolves.toMatchObject({ status: 'REVERSED' });
    expect(await s.valorado(p)).toEqual({ qty: 0, cents: 0, movimentos: 2 });
    expect(await s.fisico(p)).toBe(10);
    expect(await s.movimentosFisicos(p)).toHaveLength(1); // só a entrada manual
    expect(await servico().listUnvalued(s.scope())).toContainEqual({ productRef: p, physicalQty: 10, soldWithoutCostQty: 0, valuedQty: 0, unvaluedQty: 10 });
  });
});

describe('refazer a carga com compra viva do mesmo produto (EV-6)', () => {
  const contasAPagar = () => getFactory().getPayableService();
  const comprarPeloContasAPagar = (p: string, qty: number, amountCents: number) =>
    contasAPagar().createPayable(s.scope(), {
      unitId: s.unitId, supplierName: 'Distribuidora', documentNumber: `NF-${(n += 1)}`, description: 'mercadoria', issueDate: DIA_AJUSTE, dueDate: '2026-11-15',
      amountCents, inventoryProductRef: p, inventoryQty: qty,
    });

  it('critério 33: a recusa manda cancelar a compra, sem oferecer a valoração; e o caminho que ela diz funciona até o fim', async () => {
    const [p, semValor] = [await novo('Comprado'), await novo('Sem valor')];
    const id = await carregar(p);
    const compra = await comprarPeloContasAPagar(p, 5, 7_500);
    await estornar(id);
    expect([await s.valorado(p), await s.fisico(p)]).toMatchObject([{ qty: 5, cents: 7_500 }, 5]);

    const recusa = await s.ajustar(s.corpo('OPENING', [[p, 10, 1_300]])).catch((e) => e);
    expect(recusa).toMatchObject({ statusCode: 400, errorCode: 'OPENING_NOT_ALLOWED', details: { products: [{ productRef: p, reason: 'HAS_PHYSICAL_STOCK' }] } });
    expect(recusa.message).toMatch(/cancele a compra.*lance a compra de novo \(Comprado/);
    expect(recusa.message).not.toMatch(/dar valor/);
    await expect(s.ajustar(s.corpo('VALUATION', [[p, 1, 1_300]]))).rejects.toMatchObject({ statusCode: 400, errorCode: 'NOTHING_TO_VALUE' });

    // Dois produtos recusados por motivos diferentes: cada um com o seu caminho.
    await s.entradaManual(semValor, 2);
    const mista = await s.ajustar(s.corpo('OPENING', [[p, 1, 100], [semValor, 1, 100]])).catch((e) => e);
    expect(mista.message).toMatch(/dar valor ao que já existe" \(Sem valor \d+\); .*cancele a compra.*\(Comprado \d+\)/);

    await contasAPagar().cancelPayable(s.scope(), compra.id, { unitId: s.unitId, reversalDate: DIA_ESTORNO, reason: 'refazer a carga' });
    await expect(s.ajustar(s.corpo('OPENING', [[p, 10, 1_300]]))).resolves.toMatchObject({ status: 'APPLIED' });
    await comprarPeloContasAPagar(p, 5, 7_500);
    expect([await s.valorado(p), await s.fisico(p)]).toMatchObject([{ qty: 15, cents: 20_500 }, 15]);
  }, 60_000);
});

describe('desistir de ajuste que parou no meio (EV-11)', () => {
  it('critério 17: 4 das 10 já vendidas: 409 ABORT_NEEDS_STOCK, continua APPLYING e ainda termina', async () => {
    const p = await novo();
    const id = await cargaParada(p);
    await s.vender(p, 4);
    await recusaSemMudar(id, p, () => desistir(id), { statusCode: 409, errorCode: 'ABORT_NEEDS_STOCK', details: { products: [{ productRef: p, missingQty: 4 }] } });
    expect((await linha(id)).status).toBe('APPLYING');
    await expect(servico().resume(s.scope(), id)).resolves.toMatchObject({ status: 'APPLIED' });
  }, 30_000);

  it('critério 32: a desistência que deixaria valor sem unidade é o mesmo REVERSAL_LEAVES_VALUE', async () => {
    const p = await novo();
    const id = await cargaParada(p);
    await comprar(p, 10, 15_000);
    await s.vender(p, 10);
    await recusaSemMudar(id, p, () => desistir(id), { statusCode: 409, errorCode: 'REVERSAL_LEAVES_VALUE' });
  }, 30_000);

  it('critério 18: parada no lançamento e sem venda: REVERSED, subrazão e físico de volta, nenhum lançamento', async () => {
    const p = await novo();
    const id = await cargaParada(p);
    expect(await s.fisico(p)).toBe(10);
    await expect(desistir(id)).resolves.toMatchObject({ status: 'REVERSED', entryId: null, reversalEntryId: null });
    expect(await s.valorado(p)).toEqual({ qty: 0, cents: 0, movimentos: 2 });
    expect(await s.fisico(p)).toBe(0);
    expect(await s.lancamentos('inventory.adjustment', id)).toEqual([]);
    expect(await prisma.auditEvent.findMany({ where: { targetId: id }, select: { eventType: true } })).toEqual([{ eventType: 'inventory.adjustment_aborted' }]);
  });

  it('parada antes ou no meio do físico: contra-linha só do que existe', async () => {
    const [a, b] = [await novo(), await novo()];
    const real = DynamicTablePhysicalStockSync.prototype.recordAdjustmentInbounds;
    jest.spyOn(DynamicTablePhysicalStockSync.prototype, 'recordAdjustmentInbounds').mockImplementationOnce(async function (this: DynamicTablePhysicalStockSync, scope, params, guard) {
      await real.call(this, scope, { ...params, lines: params.lines.filter((l) => l.productRef === a) }, guard);
      throw new Error('processo caiu');
    });
    await expect(s.ajustar(s.corpo('OPENING', [[a, 2, 500], [b, 3, 500]]))).rejects.toThrow('processo caiu');
    const { id } = await ultimo();
    await expect(desistir(id)).resolves.toMatchObject({ status: 'REVERSED' });
    expect([await saidas(a), await saidas(b)]).toEqual([[2], []]);
    expect([await s.fisico(a), await s.fisico(b)]).toEqual([0, 0]);
    expect([(await s.valorado(a))?.qty, (await s.valorado(b))?.qty]).toEqual([0, 0]);
  });

  it('parada entre o lançamento e o fecho: o lançamento que o ajuste não conhece também é estornado', async () => {
    const p = await novo();
    jest.spyOn(StockAdjustmentRepository.prototype, 'markApplied').mockRejectedValueOnce(new Error('processo caiu'));
    await expect(carregar(p, 2, 500)).rejects.toThrow('processo caiu');
    const { id, entryId } = await ultimo();
    expect(entryId).toBeNull();
    const { reversalEntryId } = await desistir(id);
    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { sourceType: 'inventory.adjustment', sourceId: id } });
    expect(entry).toMatchObject({ status: 'Reversed', reversedById: reversalEntryId });
  });
});

describe('estado, período e dono', () => {
  it('estornar APPLYING e desistir de APPLIED: 409 INVALID_STATE; ajuste de outro dono ou outra unidade: 404', async () => {
    const [parado, pronto] = [await cargaParada(await novo()), await carregar(await novo(), 1, 100)];
    await expect(estornar(parado)).rejects.toMatchObject({ statusCode: 409, errorCode: 'INVALID_STATE' });
    await expect(desistir(pronto)).rejects.toMatchObject({ statusCode: 409, errorCode: 'INVALID_STATE' });
    for (const alheio of [{ ...s.scope(), ownerUserId: 'outro' }, { ...s.scope(), unitId: 'outra' }]) {
      await expect(servico().reverse(alheio, pronto, { unitId: alheio.unitId, reversalDate: DIA_ESTORNO })).rejects.toMatchObject({ statusCode: 404 });
      await expect(servico().abort(alheio, parado, { unitId: alheio.unitId, reversalDate: DIA_ESTORNO })).rejects.toMatchObject({ statusCode: 404 });
    }
    expect([(await linha(parado)).status, (await linha(pronto)).status]).toEqual(['APPLYING', 'APPLIED']);
  });

  it('data em período fechado: 422 nos dois, sem mudar nada', async () => {
    const [p, q] = [await novo(), await novo()];
    const [id, parado] = [await carregar(p, 1, 100), await cargaParada(q, 1, 100)];
    const erro = { statusCode: 422, errorCode: 'ACCOUNTING_PERIOD_NOT_OPEN' };
    await recusaSemMudar(id, p, () => estornar(id, { reversalDate: '2026-09-30' }), erro);
    await recusaSemMudar(parado, q, () => desistir(parado, '2026-09-30'), erro);
  });

  it('período fecha depois da intenção: REVERSING com ACCOUNTING_PERIOD_NOT_OPEN; reaberto, o mesmo pedido termina', async () => {
    const p = await novo();
    const id = await carregar(p);
    const real = DynamicTablePhysicalStockSync.prototype.recordAdjustmentReversals;
    jest.spyOn(DynamicTablePhysicalStockSync.prototype, 'recordAdjustmentReversals').mockImplementationOnce(async function (this: DynamicTablePhysicalStockSync, ...args) {
      await real.apply(this, args);
      await s.periodo('SOFT_CLOSED');
    });
    await expect(estornar(id, { reason: 'erro de custo' })).resolves.toMatchObject({ status: 'REVERSING', blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN', reversalEntryId: null });
    await s.periodo('OPEN');
    await expect(estornar(id, { reversalDate: '2026-10-21' })).rejects.toMatchObject({ statusCode: 409, errorCode: 'INVALID_STATE', message: expect.stringContaining(DIA_ESTORNO) });
    const { reversalEntryId } = await estornar(id);
    await conferirVolta(id, p, 10, 12_000);
    expect((await prisma.journalEntry.findUniqueOrThrow({ where: { id: reversalEntryId! } })).description).toContain('motivo: erro de custo'); // quem termina não recebeu o motivo
  });
});

describe('queda e concorrência no estorno', () => {
  it('queda em cada intervalo do estorno: a retomada termina sem repetir nada', async () => {
    const quedas = [
      () => jest.spyOn(DynamicTablePhysicalStockSync.prototype, 'recordAdjustmentReversals').mockRejectedValueOnce(new Error('processo caiu')),
      () => jest.spyOn(PostingService.prototype, 'reverseEntry').mockRejectedValueOnce(new Error('processo caiu')),
      () => jest.spyOn(StockAdjustmentRepository.prototype, 'markReversed').mockRejectedValueOnce(new Error('processo caiu')),
    ];
    for (const cair of quedas) {
      const p = await novo();
      const id = await carregar(p);
      cair();
      await expect(estornar(id)).rejects.toThrow('processo caiu');
      expect(await linha(id)).toMatchObject({ status: 'REVERSING', leaseOwner: null });
      await expect(servico().resume(s.scope(), id)).resolves.toMatchObject({ status: 'REVERSED' });
      await conferirVolta(id, p, 10, 12_000);
    }
  }, 60_000);

  it('três pedidos ao mesmo tempo, com uma retomada no meio: um estorno só', async () => {
    const p = await novo();
    const id = await carregar(p);
    const rs = await Promise.allSettled([estornar(id), estornar(id), servico().resume(s.scope(), id), estornar(id)]);
    expect(rs.some((r) => r.status === 'fulfilled')).toBe(true);
    for (const r of rs) if (r.status === 'rejected') expect(r.reason).toMatchObject({ statusCode: 409, errorCode: 'ADJUSTMENT_BUSY' });
    await conferirVolta(id, p, 10, 12_000);
  }, 30_000);

  it('desistir enquanto outro executa os passos: 409 ADJUSTMENT_BUSY; quem perdeu a posse não lança depois da desistência', async () => {
    const p = await novo();
    const real = PostingService.prototype.ensureOnDemandAccounts;
    jest.spyOn(PostingService.prototype, 'ensureOnDemandAccounts').mockImplementationOnce(async function (this: PostingService, ...args) {
      const { id } = await ultimo();
      await expect(desistir(id)).rejects.toMatchObject({ errorCode: 'ADJUSTMENT_BUSY' });
      // O executor travou aqui além da posse; outra pessoa desiste e o executor volta.
      await prisma.stockAdjustment.update({ where: { id }, data: { leaseUntil: new Date(Date.now() - 1_000) } });
      await expect(desistir(id)).resolves.toMatchObject({ status: 'REVERSED' });
      return real.apply(this, args);
    });
    await expect(carregar(p)).rejects.toMatchObject({ errorCode: 'ADJUSTMENT_BUSY' });
    const { id, status } = await ultimo();
    expect(status).toBe('REVERSED');
    expect(await s.lancamentos('inventory.adjustment', id)).toEqual([]);
    expect(await s.valorado(p)).toMatchObject({ qty: 0, cents: 0 });
    expect(await s.fisico(p)).toBe(0);
  }, 30_000);

  it('quem perde a posse no meio do estorno não grava mais: nem contra-linha, nem lançamento, nem o fecho', async () => {
    const p = await novo();
    const id = await carregar(p);
    const real = DynamicTablePhysicalStockSync.prototype.recordAdjustmentReversals;
    const tomar = () => prisma.stockAdjustment.update({ where: { id }, data: { leaseOwner: 'outro' } });
    jest.spyOn(DynamicTablePhysicalStockSync.prototype, 'recordAdjustmentReversals').mockImplementationOnce(async function (this: DynamicTablePhysicalStockSync, ...args) {
      await real.apply(this, args);
      await tomar();
    });
    await expect(estornar(id)).rejects.toMatchObject({ errorCode: 'ADJUSTMENT_BUSY' });
    expect(await linha(id)).toMatchObject({ status: 'REVERSING', leaseOwner: 'outro' });
    expect(await s.lancamentos('reversal', (await linha(id)).entryId!)).toEqual([]);
  });
});
