/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-5: aplicar = pré-cheques de leitura e UMA transação com a intenção, as linhas e o movimento
 * do subrazão de todas elas. Recusa não deixa intenção; a mesma chave não grava duas vezes.
 */
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema } from '@test/helpers';
import { abrirSalao, type Salao } from '@test/helpers/stockAdjustment';
import { InventoryRepository } from '@/features/accounting/repositories/InventoryRepository';
import { StockAdjustmentRepository } from '@/features/accounting/repositories/StockAdjustmentRepository';

let s: Salao;
beforeAll(async () => {
  pushTestSchema();
  s = await abrirSalao(makeApp(), 'aj-aplicar');
}, 120_000);
afterEach(() => jest.restoreAllMocks());
afterAll(() => prisma.$disconnect());

describe('a transação da intenção', () => {
  it('grava o ajuste com data, nota e ator, as linhas e um INBOUND por linha, em centavos inteiros', async () => {
    const [a, b] = [await s.produto('Shampoo'), await s.produto('Máscara')];
    const r = await s.ajustar(s.corpo('OPENING', [[a, 10, 1_200], [b, 3, 333]], { note: 'estoque inicial' }));
    expect(r).toMatchObject({ kind: 'OPENING', occurredOn: '2026-10-15', valueCents: 12_999, coveredCents: 0, postCents: 12_999 });
    expect(r.lines).toEqual(expect.arrayContaining([{ productRef: a, qtyDelta: 10, valueCents: 12_000 }, { productRef: b, qtyDelta: 3, valueCents: 999 }]));
    expect(await s.valorado(a)).toEqual({ qty: 10, cents: 12_000, movimentos: 1 });
    expect(await s.valorado(b)).toEqual({ qty: 3, cents: 999, movimentos: 1 });
    const movs = await prisma.stockMovement.findMany({ where: { sourceId: r.id } });
    expect(movs.map((m) => [m.kind, m.sourceType, m.occurredAt.toISOString()])).toEqual(Array(2).fill(['INBOUND', 'inventory.adjustment', '2026-10-15T00:00:00.000Z']));
    expect(await prisma.stockAdjustment.findUniqueOrThrow({ where: { id: r.id } })).toMatchObject({ createdById: s.user.id, note: 'estoque inicial' });
  });

  it('falha na 2ª linha desfaz tudo: nem ajuste, nem linha, nem item, nem movimento da 1ª', async () => {
    const [a, b] = [await s.produto('Desfaz 1'), await s.produto('Desfaz 2')];
    const antes = { ajustes: await s.ajustes(), linhas: await prisma.stockAdjustmentLine.count(), movs: await prisma.stockMovement.count() };
    const real = InventoryRepository.prototype.createMovement;
    let n = 0;
    jest.spyOn(InventoryRepository.prototype, 'createMovement').mockImplementation(function (this: InventoryRepository, ...args) {
      n += 1;
      if (n === 2) throw new Error('disco cheio');
      return real.apply(this, args);
    });
    await expect(s.ajustar(s.corpo('OPENING', [[a, 1, 100], [b, 1, 100]]))).rejects.toThrow('disco cheio');
    expect(n).toBe(2);
    expect({ ajustes: await s.ajustes(), linhas: await prisma.stockAdjustmentLine.count(), movs: await prisma.stockMovement.count() }).toEqual(antes);
    expect(await s.valorado(a)).toBeNull();
  });
});

describe('mês fechado e reaberto', () => {
  it('lança e termina, com a razão automática do registro tardio no histórico (ITG 2000, item 36)', async () => {
    const p = await s.produto('Mês reaberto');
    const outubro = { userId: s.user.id, year: 2026, month: 10 };
    // A reabertura não limpa `closedAt`: aberto com ele preenchido é mês que já foi fechado.
    await prisma.accountingPeriod.updateMany({ where: { ...outubro, status: 'OPEN' }, data: { closedAt: new Date('2026-11-05T12:00:00Z') } });
    try {
      const r = await s.ajustar(s.corpo('OPENING', [[p, 2, 500]]));
      expect(r).toMatchObject({ status: 'APPLIED', blockedReason: null });
      const lancamento = await prisma.journalEntry.findFirstOrThrow({ where: { userId: s.user.id, sourceType: 'inventory.adjustment', sourceId: r.id } });
      expect(lancamento.description).toContain('registro extemporâneo; ocorrência em 15/10/2026');
    } finally {
      await prisma.accountingPeriod.updateMany({ where: outubro, data: { closedAt: null } });
    }
  });
});

describe('pré-cheques: recusa antes de gravar a intenção', () => {
  it('período fechado na data: ACCOUNTING_PERIOD_NOT_OPEN (o erro canônico do razão, 422) e nada grava', async () => {
    const p = await s.produto('Mês fechado');
    const antes = await s.ajustes();
    await expect(s.ajustar(s.corpo('OPENING', [[p, 1, 100]], { occurredOn: '2026-09-30' }))).rejects.toMatchObject({ statusCode: 422, errorCode: 'ACCOUNTING_PERIOD_NOT_OPEN' });
    expect(await s.ajustes()).toBe(antes);
    expect(await s.valorado(p)).toBeNull();
  });

  it('produto sem linha de estoque na unidade: 400 PRODUCT_UNIT_MISSING com o produto', async () => {
    const p = await s.produto('Sem linha');
    await prisma.dynamicTableData.deleteMany({ where: { dynamicTableId: s.tabelas.productUnits, data: { path: '$.productId', equals: p } } });
    const antes = await s.ajustes();
    await expect(s.ajustar(s.corpo('OPENING', [[p, 1, 100]]))).rejects.toMatchObject({ statusCode: 400, errorCode: 'PRODUCT_UNIT_MISSING', details: { products: [{ productRef: p }] } });
    expect(await s.ajustes()).toBe(antes);
  });
});

describe('a mesma chave', () => {
  it('repetida com o mesmo corpo (linhas em outra ordem) devolve o mesmo ajuste, sem segundo movimento', async () => {
    const [a, b] = [await s.produto('Repete 1'), await s.produto('Repete 2')];
    const corpo = s.corpo('OPENING', [[a, 2, 500], [b, 1, 700]]);
    const primeiro = await s.ajustar(corpo);
    const segundo = await s.ajustar({ ...corpo, lines: [...corpo.lines].reverse() });
    expect(segundo.id).toBe(primeiro.id);
    expect(await s.valorado(a)).toEqual({ qty: 2, cents: 1_000, movimentos: 1 });
  });

  it('com outro corpo: 409 ADJUSTMENT_KEY_REUSED e nada muda', async () => {
    const p = await s.produto('Outro corpo');
    const corpo = s.corpo('OPENING', [[p, 2, 500]]);
    await s.ajustar(corpo);
    await expect(s.ajustar({ ...corpo, lines: [{ productRef: p, qty: 3, unitCostCents: 500 }] })).rejects.toMatchObject({ statusCode: 409, errorCode: 'ADJUSTMENT_KEY_REUSED' });
    await expect(s.ajustar({ ...corpo, note: 'mudou' })).rejects.toMatchObject({ errorCode: 'ADJUSTMENT_KEY_REUSED' });
    expect(await s.valorado(p)).toEqual({ qty: 2, cents: 1_000, movimentos: 1 });
  });

  it('quem perde a corrida e já encontra as unidades do vencedor recebe o ajuste dele, não uma recusa', async () => {
    const p = await s.produto('Corrida perdida');
    const corpo = s.corpo('OPENING', [[p, 4, 250]]);
    // A segunda chamada não achou a chave; antes dos pré-cheques dela, a primeira termina inteira.
    const real = StockAdjustmentRepository.prototype.findByClientKey;
    let vencedor = '';
    jest.spyOn(StockAdjustmentRepository.prototype, 'findByClientKey').mockImplementationOnce(async function (this: StockAdjustmentRepository, ...args) {
      const nada = await real.apply(this, args);
      vencedor = (await s.ajustar(corpo)).id;
      return nada;
    });
    const r = await s.ajustar(corpo);
    expect(r).toMatchObject({ id: vencedor, status: 'APPLIED' });
    expect(await s.valorado(p)).toEqual({ qty: 4, cents: 1_000, movimentos: 1 });
  });

  it('duas chamadas ao mesmo tempo gravam um ajuste só', async () => {
    const p = await s.produto('Dois cliques');
    const corpo = s.corpo('OPENING', [[p, 4, 250]]);
    const antes = await s.ajustes();
    const rs = await Promise.allSettled([s.ajustar(corpo), s.ajustar(corpo), s.ajustar(corpo)]);
    // Quem perde a corrida recebe o mesmo ajuste ou "ocupado"; nunca um segundo ajuste.
    for (const r of rs) if (r.status === 'rejected') expect(r.reason).toMatchObject({ errorCode: 'ADJUSTMENT_BUSY' });
    expect(new Set(rs.flatMap((r) => (r.status === 'fulfilled' ? [r.value.id] : []))).size).toBe(1);
    expect(await s.ajustes()).toBe(antes + 1);
    expect(await s.valorado(p)).toEqual({ qty: 4, cents: 1_000, movimentos: 1 });
  });
});
