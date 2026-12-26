/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-8: depois da transação, físico → razão → fecho. Cada passo é idempotente, só executa quem
 * tem a posse, e o que parou no meio é retomado do ponto em que parou (critérios 1, 2, 3, 10, 11 e 12).
 */
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { makeApp, pushTestSchema } from '@test/helpers';
import { abrirSalao, DIA_AJUSTE, type Salao } from '@test/helpers/stockAdjustment';
import { DynamicTablePhysicalStockSync } from '@/features/accounting/services/PhysicalStockSync';
import { PostingService } from '@/features/accounting/services/PostingService';
import { DynamicTableRepository } from '@/features/dynamicTables/repositories/DynamicTableRepository';
import { DynamicTableService } from '@/features/dynamicTables/services/DynamicTableService';
import { ADJUSTMENT_PHYSICAL_BATCH } from '@/features/accounting/models/StockAdjustment.model';
import { StockAdjustmentRepository } from '@/features/accounting/repositories/StockAdjustmentRepository';

const app = makeApp();
let s: Salao;
let n = 0;
const servico = () => getFactory().getStockAdjustmentService();
const novo = (nome = 'Produto') => s.produto(`${nome} ${(n += 1)}`);
const linha = (id: string) => prisma.stockAdjustment.findUniqueOrThrow({ where: { id } });
const ultimo = () => prisma.stockAdjustment.findFirstOrThrow({ where: { userId: s.user.id }, orderBy: { createdAt: 'desc' } });
/** Deixa a intenção gravada e os passos por fazer: a chamada cai logo depois da transação. */
const cairDepoisDaTransacao = async (corpo: Parameters<Salao['ajustar']>[0]) => {
  const queda = jest.spyOn(DynamicTablePhysicalStockSync.prototype, 'recordAdjustmentInbounds').mockRejectedValue(new Error('processo caiu'));
  await expect(s.ajustar(corpo)).rejects.toThrow('processo caiu');
  queda.mockRestore();
  return ultimo();
};
/** `qtd` produtos de venda com linha de estoque zerada, direto no banco: pela API seriam segundos de preparo. */
let bloco = 0;
const muitos = async (salao: Salao, qtd: number) => {
  bloco += 1;
  const ids = Array.from({ length: qtd }, (_, i) => `c${String(bloco).padStart(3, '0')}volume${String(i).padStart(4, '0')}`);
  await prisma.dynamicTableData.createMany({ data: ids.map((id) => ({ id, dynamicTableId: salao.tabelas.products!, data: { name: id, usageType: 'Sale' } })) });
  await prisma.dynamicTableData.createMany({ data: ids.map((productId) => ({ dynamicTableId: salao.tabelas.productUnits!, data: { productId, unitId: salao.unitId, stock: 0 } })) });
  return ids;
};
/** Linhas físicas do ajuste e saldo físico somado dos produtos: iguais quando nenhuma linha entrou sem o saldo dela, nem ele duas vezes. */
const fisicoDe = async (salao: Salao, ids: string[]) => {
  const de = async (tabela: string) =>
    (await prisma.dynamicTableData.findMany({ where: { dynamicTableId: salao.tabelas[tabela], deletedAt: null } })).map((r) => r.data as Record<string, unknown>).filter((d) => ids.includes(String(d.productId)));
  const [linhas, saldos] = [await de('stockMovements'), await de('productUnits')];
  return { linhas: linhas.length, chaves: new Set(linhas.map((l) => l.detailKey)).size, saldo: saldos.reduce((t, d) => t + Number(d.stock), 0) };
};
/** O estado final de um ajuste sem dobro: uma linha física por produto e um lançamento. */
const conferirUmaVez = async (id: string, produtos: string[], qty: number, postCents: number) => {
  for (const p of produtos) {
    expect(await s.movimentosFisicos(p)).toHaveLength(1);
    expect(await s.fisico(p)).toBe(qty);
    expect(await s.valorado(p)).toMatchObject({ qty, movimentos: 1 });
  }
  expect(await s.lancamentos('inventory.adjustment', id)).toEqual([[['1.1.3.01', postCents, 0], ['2.3.4.01', 0, postCents]]]);
};

beforeAll(async () => {
  pushTestSchema();
  s = await abrirSalao(app, 'aj-passos');
}, 120_000);
afterEach(() => jest.restoreAllMocks());
afterAll(() => prisma.$disconnect());

describe('caminho feliz', () => {
  it('critério 1: carga de 10 a R$ 12,00 sobe físico, subrazão e razão, termina APPLIED e não abre diferença', async () => {
    const p = await novo('Shampoo');
    const antes = (await getFactory().getInventoryService().listInventoryView(s.scope(), { page: 1, limit: 50 })).ledgerDifferenceCents;
    const r = await s.ajustar(s.corpo('OPENING', [[p, 10, 1_200]]));
    expect(r).toMatchObject({ status: 'APPLIED', coveredCents: 0, postCents: 12_000, blockedReason: null });
    expect(r.entryId).toEqual(expect.any(String));
    await conferirUmaVez(r.id, [p], 10, 12_000);
    expect(await s.movimentosFisicos(p)).toEqual([expect.objectContaining({ type: 'In', reason: 'Adjustment', quantity: 10, cost: 120, detailKey: `ACCOUNTING_ADJUST:${r.id}:${p}` })]);
    expect((await getFactory().getInventoryService().listInventoryView(s.scope(), { page: 1, limit: 50 })).ledgerDifferenceCents).toBe(antes);
    expect(await linha(r.id)).toMatchObject({ leaseOwner: null, leaseUntil: null });
  });

  it('critério 2: depois da carga, a venda de 2 custeia sozinha R$ 24,00', async () => {
    const outro = await abrirSalao(app, 'aj-criterio-2');
    const p = await outro.produto('Shampoo');
    await outro.ajustar(outro.corpo('OPENING', [[p, 10, 1_200]]));
    const saleId = await outro.vender(p, 2);
    expect(await outro.lancamentos('sale.cogs', saleId)).toEqual([[['1.1.3.01', 0, 2_400], ['4.2', 2_400, 0]]]);
    expect(await outro.valorado(p)).toMatchObject({ qty: 8, cents: 9_600 });
    expect(await outro.saldo('1.1.3.01')).toBe(9_600);
    expect(await outro.fisico(p)).toBe(8);
  }, 60_000);

  it('critério 3: com balanço de R$ 100,00 lança só R$ 20,00, e 1.1.3.01 fica igual ao subrazão', async () => {
    const outro = await abrirSalao(app, 'aj-criterio-3');
    await getFactory().getPostingService().postEntry(outro.scope(), {
      unitId: outro.unitId, date: DIA_AJUSTE, description: 'Balanço', sourceType: 'ACCOUNTING_OPENING_BALANCE_IMPORT', sourceId: 'job',
      lines: [{ accountCode: '1.1.3.01', debitCents: 10_000, creditCents: 0 }, { accountCode: '2.3.2.01', debitCents: 0, creditCents: 10_000 }],
    });
    const [a, b, c] = [await outro.produto('A'), await outro.produto('B'), await outro.produto('C')];
    const primeira = await outro.ajustar(outro.corpo('OPENING', [[a, 10, 1_200]]));
    expect(await outro.lancamentos('inventory.adjustment', primeira.id)).toEqual([[['1.1.3.01', 2_000, 0], ['2.3.4.01', 0, 2_000]]]);
    expect(await outro.saldo('1.1.3.01')).toBe(12_000);
    expect((await outro.valorado(a))?.cents).toBe(12_000);
    await outro.ajustar(outro.corpo('OPENING', [[b, 5, 1_000]]));
    expect(await outro.saldo('1.1.3.01')).toBe(17_000);
    expect(await outro.saldo('2.3.4.01')).toBe(-7_000);

    // Totalmente coberto: sem lançamento, e ainda assim aplicado.
    await getFactory().getPostingService().postEntry(outro.scope(), {
      unitId: outro.unitId, date: DIA_AJUSTE, description: 'Balanço 2', sourceType: 'ACCOUNTING_OPENING_BALANCE_IMPORT', sourceId: 'job-2',
      lines: [{ accountCode: '1.1.3.01', debitCents: 500, creditCents: 0 }, { accountCode: '2.3.2.01', debitCents: 0, creditCents: 500 }],
    });
    const coberta = await outro.ajustar(outro.corpo('OPENING', [[c, 5, 100]]));
    expect(coberta).toMatchObject({ status: 'APPLIED', coveredCents: 500, postCents: 0, entryId: null });
    expect(await outro.lancamentos('inventory.adjustment', coberta.id)).toEqual([]);
    expect(await outro.fisico(c)).toBe(5);
  }, 60_000);

  it('dar valor ao que já existe lança no razão e não grava linha física', async () => {
    const p = await novo('Já tinha');
    await s.entradaManual(p, 4);
    const r = await s.ajustar(s.corpo('VALUATION', [[p, 4, 300]]));
    expect(r).toMatchObject({ status: 'APPLIED', postCents: 1_200 });
    await conferirUmaVez(r.id, [p], 4, 1_200); // a única linha física é a entrada manual
  });

  it('critério 10: repetir depois do APPLIED devolve o mesmo ajuste, sem segundo passo', async () => {
    const p = await novo();
    const corpo = s.corpo('OPENING', [[p, 3, 100]]);
    const r = await s.ajustar(corpo);
    await expect(s.ajustar(corpo)).resolves.toEqual(r);
    await conferirUmaVez(r.id, [p], 3, 300);
  });
});

describe('retomada do ponto em que parou', () => {
  it('critério 12: queda depois da transação e antes do físico deixa a intenção; a retomada termina com uma linha e um lançamento', async () => {
    const [a, b] = [await novo(), await novo()];
    const parado = await cairDepoisDaTransacao(s.corpo('OPENING', [[a, 2, 500], [b, 2, 500]]));
    expect(parado).toMatchObject({ status: 'APPLYING', entryId: null, leaseOwner: null });
    expect(await s.valorado(a)).toMatchObject({ qty: 2, cents: 1_000 });
    expect(await s.fisico(a)).toBe(0);
    await expect(servico().resume(s.scope(), parado.id)).resolves.toMatchObject({ status: 'APPLIED' });
    await conferirUmaVez(parado.id, [a, b], 2, 2_000);
  });

  it('queda entre o físico e o razão: repetir o pedido com a mesma chave retoma, sem segunda linha física', async () => {
    const p = await novo();
    const corpo = s.corpo('OPENING', [[p, 2, 500]]);
    jest.spyOn(PostingService.prototype, 'postEntry').mockRejectedValueOnce(new Error('processo caiu'));
    await expect(s.ajustar(corpo)).rejects.toThrow('processo caiu');
    const parado = await ultimo();
    expect(await s.fisico(p)).toBe(2);
    await expect(s.ajustar(corpo)).resolves.toMatchObject({ id: parado.id, status: 'APPLIED' });
    await conferirUmaVez(parado.id, [p], 2, 1_000);
  });

  it('queda no meio da gravação física: o saldo volta junto com a linha, e a retomada não soma duas vezes', async () => {
    const p = await novo();
    jest.spyOn(DynamicTableRepository.prototype, 'createData').mockRejectedValueOnce(new Error('processo caiu'));
    await expect(s.ajustar(s.corpo('OPENING', [[p, 2, 500]]))).rejects.toThrow('processo caiu');
    const parado = await ultimo();
    expect(await s.fisico(p)).toBe(0);
    await expect(servico().resume(s.scope(), parado.id)).resolves.toMatchObject({ status: 'APPLIED' });
    await conferirUmaVez(parado.id, [p], 2, 1_000);
  });

  it('queda no meio do segundo lote: ele volta inteiro, o primeiro fica, e a retomada grava só o que falta', async () => {
    const ids = await muitos(s, ADJUSTMENT_PHYSICAL_BATCH + 5);
    const real = DynamicTableRepository.prototype.createData;
    let gravadas = 0;
    const queda = jest.spyOn(DynamicTableRepository.prototype, 'createData').mockImplementation(async function (this: DynamicTableRepository, ...args) {
      if ((gravadas += 1) === ADJUSTMENT_PHYSICAL_BATCH + 3) throw new Error('processo caiu');
      return real.apply(this, args);
    });
    await expect(s.ajustar(s.corpo('OPENING', ids.map((id): [string, number, number] => [id, 2, 500])))).rejects.toThrow('processo caiu');
    queda.mockRestore();
    expect(await fisicoDe(s, ids)).toEqual({ linhas: ADJUSTMENT_PHYSICAL_BATCH, chaves: ADJUSTMENT_PHYSICAL_BATCH, saldo: 2 * ADJUSTMENT_PHYSICAL_BATCH });
    await expect(servico().resume(s.scope(), (await ultimo()).id)).resolves.toMatchObject({ status: 'APPLIED' });
    expect(await fisicoDe(s, ids)).toEqual({ linhas: ids.length, chaves: ids.length, saldo: 2 * ids.length });
  }, 30_000);

  it('disco parado por mais de 5 s no meio de um lote: o ajuste espera e termina, sem parar no caminho', async () => {
    const p = await novo();
    const real = DynamicTableRepository.prototype.createData;
    jest.spyOn(DynamicTableRepository.prototype, 'createData').mockImplementationOnce(async function (this: DynamicTableRepository, ...args) {
      await new Promise((ok) => { setTimeout(ok, 5_200); });
      return real.apply(this, args);
    });
    await expect(s.ajustar(s.corpo('OPENING', [[p, 2, 500]]))).resolves.toMatchObject({ status: 'APPLIED' });
    await conferirUmaVez((await ultimo()).id, [p], 2, 1_000);
  }, 30_000);

  it('retomada linha a linha: a que já tem linha física fica como está, onde quer que ela caia no lote', async () => {
    const [a, b, c] = [await novo(), await novo(), await novo()];
    const parado = await cairDepoisDaTransacao(s.corpo('OPENING', [[a, 2, 500], [b, 2, 500], [c, 2, 500]]));
    const fisico = new DynamicTablePhysicalStockSync(getFactory().getDynamicTableService(), new DynamicTableRepository(), { afterDataWrite: () => undefined });
    await fisico.recordAdjustmentInbounds(
      s.scope(),
      { adjustmentId: parado.id, occurredAt: new Date(`${DIA_AJUSTE}T00:00:00Z`), lines: [{ productRef: b, qty: 2, valueCents: 1_000 }] },
      async () => undefined,
    );
    await expect(servico().resume(s.scope(), parado.id)).resolves.toMatchObject({ status: 'APPLIED' });
    await conferirUmaVez(parado.id, [a, b, c], 2, 3_000);
  });

  it('queda entre o razão e o fecho: a retomada acha o lançamento que já existe e grava o entryId dele', async () => {
    const p = await novo();
    jest.spyOn(StockAdjustmentRepository.prototype, 'markApplied').mockRejectedValueOnce(new Error('processo caiu'));
    await expect(s.ajustar(s.corpo('OPENING', [[p, 2, 500]]))).rejects.toThrow('processo caiu');
    const parado = await ultimo();
    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { userId: s.user.id, sourceType: 'inventory.adjustment', sourceId: parado.id } });
    await expect(servico().resume(s.scope(), parado.id)).resolves.toMatchObject({ status: 'APPLIED', entryId: entry.id });
    await conferirUmaVez(parado.id, [p], 2, 1_000);
  });

  it('lançamento já feito e mês fechado antes do fecho: a retomada termina com o lançamento que existe', async () => {
    const p = await novo();
    jest.spyOn(StockAdjustmentRepository.prototype, 'markApplied').mockRejectedValueOnce(new Error('processo caiu'));
    await expect(s.ajustar(s.corpo('OPENING', [[p, 2, 500]]))).rejects.toThrow('processo caiu');
    const parado = await ultimo();
    await s.periodo('SOFT_CLOSED');
    try {
      await expect(servico().resume(s.scope(), parado.id)).resolves.toMatchObject({ status: 'APPLIED', entryId: expect.any(String), blockedReason: null });
    } finally {
      await s.periodo('OPEN');
    }
    await conferirUmaVez(parado.id, [p], 2, 1_000);
  });

  it('retomar o que já terminou devolve o ajuste; o de outro dono não existe', async () => {
    const p = await novo();
    const r = await s.ajustar(s.corpo('OPENING', [[p, 1, 100]]));
    await expect(servico().resume(s.scope(), r.id)).resolves.toEqual(r);
    await expect(servico().resume({ ...s.scope(), ownerUserId: 'outro' }, r.id)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('posse exclusiva', () => {
  it('critério 11: três retomadas ao mesmo tempo gravam uma linha física por produto e um lançamento', async () => {
    const [a, b] = [await novo(), await novo()];
    const parado = await cairDepoisDaTransacao(s.corpo('OPENING', [[a, 2, 500], [b, 2, 500]]));
    const rs = await Promise.allSettled([1, 2, 3].map(() => servico().resume(s.scope(), parado.id)));
    expect(rs.some((r) => r.status === 'fulfilled')).toBe(true);
    for (const r of rs) if (r.status === 'rejected') expect(r.reason).toMatchObject({ statusCode: 409, errorCode: 'ADJUSTMENT_BUSY' });
    await conferirUmaVez(parado.id, [a, b], 2, 2_000);
    expect(await linha(parado.id)).toMatchObject({ status: 'APPLIED' });
  });

  it('quem para entre a conta e o lançamento perde a posse e não lança: a posse é conferida dentro da transação do razão', async () => {
    const p = await novo();
    const real = PostingService.prototype.ensureOnDemandAccounts;
    jest.spyOn(PostingService.prototype, 'ensureOnDemandAccounts').mockImplementationOnce(async function (this: PostingService, ...args) {
      const out = await real.apply(this, args);
      await prisma.stockAdjustment.update({ where: { id: (await ultimo()).id }, data: { leaseOwner: 'outro' } });
      return out;
    });
    await expect(s.ajustar(s.corpo('OPENING', [[p, 2, 500]]))).rejects.toMatchObject({ errorCode: 'ADJUSTMENT_BUSY' });
    const { id } = await ultimo();
    expect(await s.lancamentos('inventory.adjustment', id)).toEqual([]);
    expect(await linha(id)).toMatchObject({ status: 'APPLYING', leaseOwner: 'outro' });
  });

  it('posse de outro ainda válida: 409 ADJUSTMENT_BUSY sem executar passo; vencida: toma e termina', async () => {
    const p = await novo();
    const parado = await cairDepoisDaTransacao(s.corpo('OPENING', [[p, 2, 500]]));
    const posse = (ms: number) => prisma.stockAdjustment.update({ where: { id: parado.id }, data: { leaseOwner: 'outro', leaseUntil: new Date(Date.now() + ms) } });
    await posse(60_000);
    await expect(servico().resume(s.scope(), parado.id)).rejects.toMatchObject({ statusCode: 409, errorCode: 'ADJUSTMENT_BUSY' });
    expect(await s.fisico(p)).toBe(0);
    expect(await linha(parado.id)).toMatchObject({ leaseOwner: 'outro', status: 'APPLYING' });
    await posse(-1);
    await expect(servico().resume(s.scope(), parado.id)).resolves.toMatchObject({ status: 'APPLIED' });
    await conferirUmaVez(parado.id, [p], 2, 1_000);
  });

  it('quem perde a posse entre ler e gravar o lote não grava: a renovação está na transação do lote', async () => {
    const p = await novo();
    const real = DynamicTableRepository.prototype.findRowsByFieldValues;
    let tomada = false;
    jest.spyOn(DynamicTableRepository.prototype, 'findRowsByFieldValues').mockImplementation(async function (this: DynamicTableRepository, ...args) {
      const linhas = await real.apply(this, args);
      if (args[1] === 'detailKey' && !tomada) {
        tomada = true;
        await prisma.stockAdjustment.update({ where: { id: (await ultimo()).id }, data: { leaseOwner: 'outro' } });
      }
      return linhas;
    });
    await expect(s.ajustar(s.corpo('OPENING', [[p, 2, 500]]))).rejects.toMatchObject({ errorCode: 'ADJUSTMENT_BUSY' });
    expect(tomada).toBe(true);
    expect(await s.fisico(p)).toBe(0);
    expect(await s.movimentosFisicos(p)).toEqual([]);
  });

  it.each([
    ['tomada por outro', { leaseOwner: 'outro', leaseUntil: new Date('2999-01-01T00:00:00Z') }],
    ['com menos de 30 s de folga', { leaseUntil: null as Date | null }],
  ])('posse %s entre dois lotes: o seguinte não grava, nada é lançado', async (_caso, mudanca) => {
    const ids = await muitos(s, ADJUSTMENT_PHYSICAL_BATCH + 1);
    const real = DynamicTableService.prototype.runInTransaction;
    jest.spyOn(DynamicTableService.prototype, 'runInTransaction').mockImplementationOnce(async function <T>(this: DynamicTableService, fn: (tx: Prisma.TransactionClient) => Promise<T>) {
      const r = await real.call(this, fn);
      await prisma.stockAdjustment.update({ where: { id: (await ultimo()).id }, data: { ...mudanca, leaseUntil: mudanca.leaseUntil ?? new Date(Date.now() + 20_000) } });
      return r as T;
    });
    await expect(s.ajustar(s.corpo('OPENING', ids.map((id): [string, number, number] => [id, 2, 500])))).rejects.toMatchObject({ errorCode: 'ADJUSTMENT_BUSY' });
    expect(await fisicoDe(s, ids)).toEqual({ linhas: ADJUSTMENT_PHYSICAL_BATCH, chaves: ADJUSTMENT_PHYSICAL_BATCH, saldo: 2 * ADJUSTMENT_PHYSICAL_BATCH });
    const { id } = await ultimo();
    expect(await s.lancamentos('inventory.adjustment', id)).toEqual([]);
    expect(await linha(id)).toMatchObject({ status: 'APPLYING', entryId: null });
  }, 30_000);
});

describe('o passo recusa por regra: a intenção fica, com o motivo', () => {
  it('período fecha entre a transação e o lançamento: APPLYING com ACCOUNTING_PERIOD_NOT_OPEN; reaberto, termina', async () => {
    const p = await novo();
    const parado = await cairDepoisDaTransacao(s.corpo('OPENING', [[p, 2, 500]]));
    await s.periodo('SOFT_CLOSED');
    await expect(servico().resume(s.scope(), parado.id)).resolves.toMatchObject({ status: 'APPLYING', blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN', entryId: null });
    expect(await linha(parado.id)).toMatchObject({ leaseOwner: null, leaseUntil: null });
    await s.periodo('OPEN');
    await expect(servico().resume(s.scope(), parado.id)).resolves.toMatchObject({ status: 'APPLIED', blockedReason: null });
    await conferirUmaVez(parado.id, [p], 2, 1_000);
  });

  it('físico recusado: APPLYING com PHYSICAL_BLOCKED e nada no razão', async () => {
    const p = await novo();
    const parado = await cairDepoisDaTransacao(s.corpo('OPENING', [[p, 2, 500]]));
    await prisma.dynamicTable.update({ where: { id: s.tabelas.stockMovements }, data: { internalName: 'stockMovementsFora' } });
    await expect(servico().resume(s.scope(), parado.id)).resolves.toMatchObject({ status: 'APPLYING', blockedReason: 'PHYSICAL_BLOCKED' });
    expect(await s.lancamentos('inventory.adjustment', parado.id)).toEqual([]);
    await prisma.dynamicTable.update({ where: { id: s.tabelas.stockMovements }, data: { internalName: 'stockMovements' } });
    await expect(servico().resume(s.scope(), parado.id)).resolves.toMatchObject({ status: 'APPLIED' });
    await conferirUmaVez(parado.id, [p], 2, 1_000);
  });
});

it('volume: 500 linhas terminam em até 30 s, com uma linha física e um movimento por produto', async () => {
  const cheio = await abrirSalao(app, 'aj-500');
  const ids = await muitos(cheio, 500);
  const inicio = Date.now();
  const r = await cheio.ajustar(cheio.corpo('OPENING', ids.map((id): [string, number, number] => [id, 3, 101])));
  const ms = Date.now() - inicio;
  expect(r).toMatchObject({ status: 'APPLIED', valueCents: 151_500 });
  expect(await prisma.stockMovement.count({ where: { sourceId: r.id } })).toBe(500);
  expect(await fisicoDe(cheio, ids)).toEqual({ linhas: 500, chaves: 500, saldo: 1_500 });
  expect(await cheio.saldo('1.1.3.01')).toBe(151_500);
  console.info(`ajuste de 500 linhas: ${ms} ms`);
  expect(ms).toBeLessThan(30_000);
}, 120_000);
