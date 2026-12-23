/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-12: tentar de novo um ajuste parado, com data nova só enquanto o lançamento não existe (critério 13).
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { makeApp, pushTestSchema } from '@test/helpers';
import { abrirSalao, DIA_AJUSTE, type Salao } from '@test/helpers/stockAdjustment';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { DynamicTablePhysicalStockSync } from '@/features/accounting/services/PhysicalStockSync';
import { StockAdjustmentRepository } from '@/features/accounting/repositories/StockAdjustmentRepository';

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
