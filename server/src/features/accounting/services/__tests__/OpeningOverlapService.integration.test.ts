import type { DataExchangeJobResponse } from '../dataExchangeMappers';
/**
 * BE-INCR-ESTOQUE-COM-VALOR EV-16: guarda do dobro, sentido 2. O balanço de abertura importado, estornado ou refeito DEPOIS da carga
 * de estoque não soma o mesmo estoque duas vezes nem deixa de contar (critérios 19, 25, 26, 27 e 29).
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { abrirSalao, DIA_AJUSTE, type Salao } from '@test/helpers/stockAdjustment';
import { JournalEntryRepository } from '@/features/accounting/repositories/JournalEntryRepository';
import { StockAdjustmentRepository } from '@/features/accounting/repositories/StockAdjustmentRepository';
import { PostingService } from '@/features/accounting/services/PostingService';
import { runAccountingSyncReconcile } from '@/jobs/accountingSyncReconcile.job';

const app = makeApp();
const SETEMBRO = '2026-09-30';
const NOVEMBRO = '2026-11-05';
const DIA_ESTORNO = '2026-10-20';
let n = 0;
beforeAll(() => pushTestSchema(), 60_000);
afterEach(() => jest.restoreAllMocks());
afterAll(() => prisma.$disconnect());

/** Fecha como o sistema: `closedAt` fica depois de reaberto, e só o gravador automático lança sem razão digitada. */
const mes = (s: Salao, month: number, status: 'OPEN' | 'SOFT_CLOSED') => {
  const chave = { userId: s.user.id, unitId: s.unitId, year: 2026, month };
  const update = { status, ...(status === 'SOFT_CLOSED' && { closedAt: new Date() }) };
  return prisma.accountingPeriod.upsert({ where: { userId_unitId_year_month: chave }, create: { ...chave, ...update }, update });
};
const salao = async () => {
  const s = await abrirSalao(app, `aj-sobreposicao-${(n += 1)}`);
  for (const m of [9, 11]) await mes(s, m, 'OPEN');
  return s;
};
const posting = () => getFactory().getPostingService();
const carregar = async (s: Salao, qty = 10, custo = 1_200, occurredOn = DIA_AJUSTE) => s.ajustar(s.corpo('OPENING', [[await s.produto(`P${(n += 1)}`), qty, custo]], { occurredOn }));
const estornarCarga = (s: Salao, id: string) => getFactory().getStockAdjustmentService().reverse(s.scope(), id, { unitId: s.unitId, reversalDate: DIA_ESTORNO });
const tentar = (s: Salao, id: string, date?: string) => getFactory().getStockAdjustmentService().resume(s.scope(), id, { date });
let respostaDoCommit: DataExchangeJobResponse;
/** A planilha do balanço pela importação de verdade; devolve o lançamento que ela fez. */
const importar = async (s: Salao, cents: number, { date = DIA_AJUSTE, conta = '1.1.3.01' } = {}) => {
  const csv = `accountCode,postingDate,description,debitCents,creditCents\n${conta},${date},Balanço ${(n += 1)},${cents},0\n2.3.2.01,${date},Capital,0,${cents}\n`;
  const servico = getFactory().getDataExchangeImportService();
  const job = await servico.uploadAndValidate(s.scope(), 'IMPORT_OPENING_BALANCES', { buffer: Buffer.from(csv), originalname: 'balanco.csv', mimetype: 'text/csv' });
  respostaDoCommit = await servico.commit(s.scope(), job.id);
  expect(respostaDoCommit).toMatchObject({ status: 'COMMITTED', committedRows: 2 });
  return prisma.journalEntry.findFirstOrThrow({ where: { userId: s.user.id, unitId: s.unitId, sourceType: 'ACCOUNTING_OPENING_BALANCE_IMPORT' }, orderBy: { createdAt: 'desc' } });
};
/** A compensação cai logo depois da importação, que não falha por isso (`importar` confere): o balanço fica no razão à espera da passada. */
const importarSemCompensar = (s: Salao, cents = 10_000, date = DIA_AJUSTE) => {
  jest.spyOn(StockAdjustmentRepository.prototype, 'findCovering').mockRejectedValueOnce(new Error('banco ocupado'));
  return importar(s, cents, { date });
};
const estornarBalanco = (s: Salao, id: string, date = DIA_ESTORNO) => posting().reverseEntry(s.scope(), { unitId: s.unitId, lancamentoId: id, reversalPostingDate: date, reason: 'balanço refeito' });
/** `[1.1.3.01 devedor, 2.3.4.01 credor]`, em centavos. */
const saldos = async (s: Salao) => [await s.saldo('1.1.3.01'), 0 - (await s.saldo('2.3.4.01'))];
/** Compensações (`overlap`) e descobertos (`uncovered`) do ajuste, na ordem em que nasceram: tipo:n, efeito em 1.1.3.01, dia, estado. */
const guardas = async (s: Salao, id: string) =>
  (
    await prisma.journalEntry.findMany({
      where: { userId: s.user.id, unitId: s.unitId, sourceId: { startsWith: `${id}:` }, sourceType: { startsWith: 'inventory.opening_' } },
      include: { postings: { include: { account: true } } },
      orderBy: { createdAt: 'asc' },
    })
  ).map((e) => {
    const p = e.postings.find((x) => x.account.code === '1.1.3.01')!;
    return [`${e.sourceType!.slice('inventory.opening_'.length)}:${e.sourceId!.split(':')[1]}`, Number(p.debitCents - p.creditCents), e.date.toISOString().slice(0, 10), e.status];
  });
const pendencia = (s: Salao, id: string) => prisma.reconcilePendingItem.findFirst({ where: { userId: s.user.id, unitId: s.unitId, sourceType: 'inventory.opening_overlap', sourceId: id } });
const linha = (id: string) => prisma.stockAdjustment.findUniqueOrThrow({ where: { id } });
/** Tudo o que uma passada poderia escrever na unidade. */
const retrato = async (s: Salao) => {
  const where = { userId: s.user.id, unitId: s.unitId };
  return JSON.stringify([
    await prisma.journalEntry.findMany({ where, orderBy: { id: 'asc' } }),
    await prisma.stockAdjustment.findMany({ where, orderBy: { id: 'asc' } }),
    await prisma.reconcilePendingItem.findMany({ where, orderBy: { id: 'asc' } }),
    await prisma.account.count({ where }),
  ], (_k, v) => (typeof v === 'bigint' ? String(v) : v));
};
const passarSemEscrever = async (s: Salao) => {
  const antes = await retrato(s);
  for (let i = 0; i < 2; i++) await runAccountingSyncReconcile();
  expect(await retrato(s)).toBe(antes);
};
/** `acao` roda no instante entre a conta da guarda e o lançamento dela. */
const antesDoLancamento = (metodo: 'postEntry' | 'reverseEntry', acao: () => Promise<unknown>) => {
  const real = PostingService.prototype[metodo] as (...args: unknown[]) => Promise<unknown>;
  jest.spyOn(PostingService.prototype, metodo).mockImplementationOnce(async function (this: unknown, ...args: unknown[]) {
    await acao();
    return real.apply(this, args);
  } as never);
};

describe('balanço importado depois da carga', () => {
  it('critérios 19 e 25: compensa o que já estava no razão, uma vez só; a carga seguinte não é coberta de novo', async () => {
    const s = await salao();
    const { id } = await carregar(s);
    await importar(s, 10_000);
    expect(await guardas(s, id)).toEqual([['overlap:1', -10_000, DIA_AJUSTE, 'Posted']]);
    expect(await s.lancamentos('inventory.opening_overlap', `${id}:1`)).toEqual([[['1.1.3.01', 0, 10_000], ['2.3.4.01', 10_000, 0]]]);
    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { sourceId: `${id}:1` } });
    expect(entry.description).toBe('Ajuste do sistema: estoque já contado na carga inicial');
    expect(await saldos(s)).toEqual([12_000, 2_000]);
    expect(respostaDoCommit.openingGuard).toEqual({
      compensatedCents: 10_000,
      uncoveredCents: 0,
      entries: [{ entryId: entry.id, kind: 'compensation', date: DIA_AJUSTE, cents: 10_000 }],
      stopped: [],
    });
    // A faixa da conta provisória lê a mesma coisa pela lista do estoque.
    const lista = await request(app).get('/api/accounting/inventory').query({ unitId: s.unitId }).set(authHeader(s.user));
    expect(lista.body.data.openingGuard).toEqual(respostaDoCommit.openingGuard);
    await passarSemEscrever(s);
    expect(await carregar(s, 5, 1_000)).toMatchObject({ coveredCents: 0, postCents: 5_000 });
    expect(await saldos(s)).toEqual([17_000, 7_000]);
    await passarSemEscrever(s);
  }, 90_000);

  it('a importação que caiu antes de compensar é terminada pela passada, com a data mais nova entre a carga e o balanço', async () => {
    const s = await salao();
    const [a, b] = [await carregar(s, 10, 1_200), await carregar(s, 10, 500, NOVEMBRO)];
    await importarSemCompensar(s, 14_000, DIA_ESTORNO);
    expect(await saldos(s)).toEqual([31_000, 17_000]);
    await runAccountingSyncReconcile();
    expect([await guardas(s, a.id), await guardas(s, b.id)]).toEqual([[['overlap:1', -12_000, DIA_ESTORNO, 'Posted']], [['overlap:1', -2_000, NOVEMBRO, 'Posted']]]);
    expect(await saldos(s)).toEqual([17_000, 3_000]);
  }, 90_000);

  it('critério 26: estornar a carga desfaz também a compensação; o balanço fica inteiro e nada volta na passada', async () => {
    const s = await salao();
    const { id } = await carregar(s);
    await importar(s, 10_000);
    await expect(estornarCarga(s, id)).resolves.toMatchObject({ status: 'REVERSED', reversalEntryId: expect.any(String) });
    expect(await guardas(s, id)).toEqual([['overlap:1', -10_000, DIA_AJUSTE, 'Reversed']]);
    expect(await saldos(s)).toEqual([10_000, 0]);
    await passarSemEscrever(s);
  }, 90_000);

  it('critério 26: balanço estornado pelo contador: a passada seguinte estorna a compensação, na data desse estorno', async () => {
    const s = await salao();
    const { id } = await carregar(s);
    const balanco = await importar(s, 10_000);
    await estornarBalanco(s, balanco.id, NOVEMBRO);
    await runAccountingSyncReconcile();
    expect(await guardas(s, id)).toEqual([['overlap:1', -10_000, DIA_AJUSTE, 'Reversed']]);
    const { reversedBy } = await prisma.journalEntry.findFirstOrThrow({ where: { sourceId: `${id}:1` }, include: { reversedBy: true } });
    expect(reversedBy!.date.toISOString().slice(0, 10)).toBe(NOVEMBRO);
    expect(await saldos(s)).toEqual([12_000, 12_000]);
    await passarSemEscrever(s);
  }, 90_000);

  it('balanço sem linha de estoque, de outra unidade ou de outra conta não muda nada', async () => {
    const [s, outro] = [await salao(), await salao()];
    const { id } = await carregar(s);
    await importar(s, 10_000, { conta: '1.1.1.01' });
    await importar(outro, 10_000);
    const vizinha = { ...s, unitId: 'vizinha', scope: () => ({ ...s.scope(), unitId: 'vizinha' }) };
    await mes(vizinha, 10, 'OPEN');
    await importar(vizinha, 10_000);
    await passarSemEscrever(s);
    expect([await guardas(s, id), await saldos(s)]).toEqual([[], [12_000, 12_000]]);
  }, 90_000);

  it('quem nunca usou o ajuste importa como antes: a única consulta a mais é a que diz que não há ajuste', async () => {
    const s = await salao();
    const leitura = jest.spyOn(JournalEntryRepository.prototype, 'findAccountEffectBySource');
    const semAjuste = jest.spyOn(StockAdjustmentRepository.prototype, 'findCovering');
    await importar(s, 10_000);
    await runAccountingSyncReconcile();
    const doSalao = (espia: jest.SpyInstance) => espia.mock.calls.filter(([scope]) => scope.ownerUserId === s.user.id).length;
    expect([doSalao(semAjuste), doSalao(leitura)]).toEqual([1, 0]);
    expect('openingGuard' in respostaDoCommit).toBe(false);
    expect([await s.saldo('1.1.3.01'), await prisma.account.count({ where: { userId: s.user.id, code: '2.3.4.01' } })]).toEqual([10_000, 0]);
  }, 90_000);
});

describe('balanço estornado e refeito', () => {
  it('critério 29: a cobertura que sumiu é lançada, a do balanço novo é compensada, e estornar a carga desfaz as duas', async () => {
    const s = await salao();
    const balanco = await importar(s, 10_000);
    const { id, coveredCents } = await carregar(s);
    expect([coveredCents, await saldos(s)]).toEqual([10_000, [12_000, 2_000]]);
    await estornarBalanco(s, balanco.id);
    await runAccountingSyncReconcile();
    expect(await guardas(s, id)).toEqual([['uncovered:1', 10_000, DIA_ESTORNO, 'Posted']]);
    expect(await s.lancamentos('inventory.opening_uncovered', `${id}:1`)).toEqual([[['1.1.3.01', 10_000, 0], ['2.3.4.01', 0, 10_000]]]);
    const { description } = await prisma.journalEntry.findFirstOrThrow({ where: { sourceId: `${id}:1` } });
    expect(description).toBe('Ajuste do sistema: o balanço que cobria este estoque foi estornado');
    expect(await saldos(s)).toEqual([12_000, 12_000]);
    await passarSemEscrever(s);
    const refeito = await importar(s, 6_000);
    expect(await saldos(s)).toEqual([12_000, 6_000]);
    // Estornar e refeito de novo: o número segue contando os estornados.
    await estornarBalanco(s, refeito.id);
    await runAccountingSyncReconcile();
    await importar(s, 6_000);
    expect((await guardas(s, id)).map(([chave, cents, , status]) => [chave, cents, status])).toEqual([
      ['uncovered:1', 10_000, 'Posted'],
      ['overlap:1', -6_000, 'Reversed'],
      ['overlap:2', -6_000, 'Posted'],
    ]);
    expect(await saldos(s)).toEqual([12_000, 6_000]);
    await passarSemEscrever(s);
    await estornarCarga(s, id);
    expect(await saldos(s)).toEqual([6_000, 0]);
    await passarSemEscrever(s);
  }, 120_000);

  it('o mês fecha no meio do estorno da carga: a guarda já foi desfeita, e com data nova o resto termina sem repetir', async () => {
    const s = await salao();
    const { id } = await carregar(s);
    await importar(s, 10_000);
    const real = PostingService.prototype.reverseEntry;
    jest.spyOn(PostingService.prototype, 'reverseEntry').mockImplementationOnce(async function (this: PostingService, ...args) {
      const r = await real.apply(this, args);
      await mes(s, 10, 'SOFT_CLOSED');
      return r;
    });
    await expect(estornarCarga(s, id)).resolves.toMatchObject({ status: 'REVERSING', blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN' });
    expect((await guardas(s, id)).map((g) => g[3])).toEqual(['Reversed']);
    await runAccountingSyncReconcile();
    await expect(tentar(s, id, NOVEMBRO)).resolves.toMatchObject({ status: 'REVERSED' });
    expect([await saldos(s), await guardas(s, id)]).toEqual([[10_000, 0], [['overlap:1', -10_000, DIA_AJUSTE, 'Reversed']]]);
  }, 90_000);
});

describe('mês fechado', () => {
  it('critério 27: importa, nada é lançado e fica a pendência com o motivo; com data em mês aberto lança uma vez e a pendência fecha', async () => {
    const s = await salao();
    const { id } = await carregar(s);
    await mes(s, 10, 'SOFT_CLOSED');
    await importar(s, 10_000, { date: SETEMBRO });
    expect([await guardas(s, id), await saldos(s)]).toEqual([[], [22_000, 12_000]]);
    expect(await pendencia(s, id)).toMatchObject({ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', reasonDetail: expect.stringContaining('fechado'), resolvedAt: null, attempts: 1 });
    expect(await linha(id)).toMatchObject({ status: 'APPLIED', blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN' });
    expect(respostaDoCommit.openingGuard).toEqual({ compensatedCents: 0, uncoveredCents: 0, entries: [], stopped: [{ adjustmentId: id, reason: 'ACCOUNTING_PERIOD_NOT_OPEN' }] });

    // Recusado de novo: a pendência continua. Mês fechado é 422; antes da carga ou do balanço, 400.
    await expect(tentar(s, id)).resolves.toMatchObject({ status: 'APPLIED', blockedReason: 'ACCOUNTING_PERIOD_NOT_OPEN' });
    await expect(tentar(s, id, DIA_ESTORNO)).rejects.toMatchObject({ statusCode: 422, errorCode: 'ACCOUNTING_PERIOD_NOT_OPEN' });
    await expect(tentar(s, id, SETEMBRO)).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining(DIA_AJUSTE) });
    expect([await guardas(s, id), (await pendencia(s, id))!.resolvedAt]).toEqual([[], null]);

    await expect(tentar(s, id, NOVEMBRO)).resolves.toMatchObject({ status: 'APPLIED', blockedReason: null, occurredOn: DIA_AJUSTE });
    expect(await guardas(s, id)).toEqual([['overlap:1', -10_000, NOVEMBRO, 'Posted']]);
    expect([await saldos(s), (await pendencia(s, id))!.resolvedAt]).toEqual([[12_000, 2_000], expect.any(Date)]);
    await expect(tentar(s, id, NOVEMBRO)).resolves.toMatchObject({ status: 'APPLIED' });
    await passarSemEscrever(s);
  }, 90_000);

  it('o parado não segura o outro nem lhe entrega a sua parte; o mês reabre e reprocessar pela bandeja termina', async () => {
    const s = await salao();
    const [a, b] = [await carregar(s, 10, 1_200), await carregar(s, 10, 500, NOVEMBRO)];
    await mes(s, 10, 'SOFT_CLOSED');
    await importar(s, 15_000, { date: SETEMBRO });
    expect([await guardas(s, a.id), await guardas(s, b.id)]).toEqual([[], [['overlap:1', -3_000, NOVEMBRO, 'Posted']]]);
    const item = (await pendencia(s, a.id))!;
    expect([item.resolvedAt, await pendencia(s, b.id)]).toEqual([null, null]);
    const reprocessar = () => getFactory().getReconcilePendingService().rescan(s.scope(), { unitId: s.unitId, ids: [item.id] });
    await expect(reprocessar()).resolves.toMatchObject({ resolved: 0, stillPending: 1 });
    expect(await pendencia(s, a.id)).toMatchObject({ reasonCode: 'ACCOUNTING_PERIOD_NOT_OPEN', attempts: 2 });
    await mes(s, 10, 'OPEN');
    await expect(reprocessar()).resolves.toMatchObject({ resolved: 1, stillPending: 0 });
    expect([await guardas(s, a.id), await saldos(s)]).toEqual([[['overlap:1', -12_000, DIA_AJUSTE, 'Posted']], [17_000, 2_000]]);
    expect(await linha(a.id)).toMatchObject({ blockedReason: null });
    await passarSemEscrever(s);
  }, 90_000);

  it('a parada deixa de ser precisa: estornar o balanço ou a carga fecha a pendência sem lançar', async () => {
    const s = await salao();
    const [a, b] = [await carregar(s), await carregar(s)];
    await mes(s, 10, 'SOFT_CLOSED');
    const balanco = await importar(s, 24_000, { date: SETEMBRO });
    expect([await pendencia(s, a.id), await pendencia(s, b.id)]).toEqual([expect.objectContaining({ resolvedAt: null }), expect.objectContaining({ resolvedAt: null })]);
    await getFactory().getStockAdjustmentService().reverse(s.scope(), a.id, { unitId: s.unitId, reversalDate: NOVEMBRO });
    expect((await pendencia(s, a.id))!.resolvedAt).toEqual(expect.any(Date));
    await estornarBalanco(s, balanco.id, NOVEMBRO);
    await runAccountingSyncReconcile();
    expect([(await pendencia(s, b.id))!.resolvedAt, (await linha(b.id)).blockedReason]).toEqual([expect.any(Date), null]);
    expect([await guardas(s, a.id), await guardas(s, b.id), await saldos(s)]).toEqual([[], [], [12_000, 12_000]]);
  }, 90_000);
});

describe('duas escritas ao mesmo tempo e queda no meio', () => {
  it('outra passada, o estorno da carga ou o do balanço entre a conta e o lançamento: a guarda relê sob a trava e não lança a mais', async () => {
    const s = await salao();
    const a = await carregar(s);
    await importarSemCompensar(s);
    antesDoLancamento('postEntry', () => runAccountingSyncReconcile());
    await runAccountingSyncReconcile();
    await Promise.all([1, 2, 3].map(() => getFactory().getOpeningOverlapService().settleUnit(s.scope())));
    expect([await guardas(s, a.id), await saldos(s)]).toEqual([[['overlap:1', -10_000, DIA_AJUSTE, 'Posted']], [12_000, 2_000]]);

    const outro = await salao();
    const b = await carregar(outro);
    const balanco = await importarSemCompensar(outro);
    antesDoLancamento('postEntry', () => estornarBalanco(outro, balanco.id));
    await runAccountingSyncReconcile();
    expect([await guardas(outro, b.id), await saldos(outro)]).toEqual([[], [12_000, 12_000]]);
    await importarSemCompensar(outro);
    antesDoLancamento('postEntry', () => estornarCarga(outro, b.id));
    await runAccountingSyncReconcile();
    expect([await guardas(outro, b.id), await saldos(outro)]).toEqual([[], [10_000, 0]]);
  }, 120_000);

  it('passada no meio do estorno da carga não compensa de novo o que ele acabou de desfazer', async () => {
    const s = await salao();
    const { id } = await carregar(s);
    await importar(s, 10_000);
    const real = PostingService.prototype.reverseEntry;
    jest.spyOn(PostingService.prototype, 'reverseEntry').mockImplementationOnce(async function (this: PostingService, ...args) {
      const r = await real.apply(this, args);
      await runAccountingSyncReconcile();
      return r;
    });
    await expect(estornarCarga(s, id)).resolves.toMatchObject({ status: 'REVERSED' });
    expect([(await guardas(s, id)).length, await saldos(s)]).toEqual([1, [10_000, 0]]);
  }, 90_000);

  it('lançamento que não muda a cobertura não é repetido: para na primeira vez e vira pendência', async () => {
    const s = await salao();
    const { id } = await carregar(s);
    const balanco = await importarSemCompensar(s);
    const lancar = jest.spyOn(PostingService.prototype, 'postEntry').mockResolvedValue({ ...balanco, postings: [] });
    await expect(getFactory().getOpeningOverlapService().settleUnit(s.scope())).resolves.toMatchObject({ failed: 1 });
    expect([lancar.mock.calls.length, await pendencia(s, id)]).toEqual([1, expect.objectContaining({ reasonCode: 'FAILED', resolvedAt: null })]);
    lancar.mockRestore();
    await runAccountingSyncReconcile();
    expect([(await guardas(s, id)).length, (await pendencia(s, id))!.resolvedAt]).toEqual([1, expect.any(Date)]);
  }, 90_000);

  it('queda depois do lançamento: a passada seguinte acha o que existe, não repete e fecha a pendência', async () => {
    const s = await salao();
    const { id } = await carregar(s);
    await importarSemCompensar(s);
    const real = PostingService.prototype.postEntry;
    jest.spyOn(PostingService.prototype, 'postEntry').mockImplementationOnce(async function (this: PostingService, ...args) {
      await real.apply(this, args);
      throw new Error('processo caiu');
    });
    await runAccountingSyncReconcile();
    expect(await pendencia(s, id)).toMatchObject({ reasonCode: 'FAILED', resolvedAt: null });
    await runAccountingSyncReconcile();
    expect([await guardas(s, id), (await pendencia(s, id))!.resolvedAt]).toEqual([[['overlap:1', -10_000, DIA_AJUSTE, 'Posted']], expect.any(Date)]);
    await passarSemEscrever(s);
  }, 90_000);
});
