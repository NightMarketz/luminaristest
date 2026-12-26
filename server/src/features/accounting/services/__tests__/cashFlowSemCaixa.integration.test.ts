/**
 * L-20261223-133210-863f (dono, 25/12/2026: "Tirar e citar em nota"; CPC 03 (R2), itens 43 e 44) — o que não toca o
 * caixa sai das seções e vai para a nota. Razão real (SQLite, centavos em BigInt).
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, seedUnit, seedUser } from '@test/helpers';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';

const ASOF = new Date('2026-06-30T23:59:59.999Z');
const PLANO = [
  ['caixa', '1.1.1.02', 'Asset'],
  ['receber', '1.1.2.01', 'Asset'],
  ['estoque', '1.1.3.01', 'Asset'],
  ['imob', '1.2.3.01', 'Asset'],
  ['depacum', '1.2.3.02', 'Asset'],
  ['fornec', '2.1.1.01', 'Liability'],
  ['divid', '2.1.7.01', 'Liability'],
  ['irrf', '2.1.7.03', 'Liability'],
  ['lucros', '2.3.1.01', 'Equity'],
  ['capital', '2.3.2.01', 'Equity'],
  ['reserva', '2.3.3.01', 'Equity'],
  ['receita', '3.1', 'Revenue'],
  ['despesa', '4.1', 'Expense'],
] as const;
type Conta = (typeof PLANO)[number][0];
/** [conta, débito − crédito] */
type Perna = [Conta, bigint];

let donoId: string;
let unidade = 0;

async function relatorio(lancamentos: Array<{ pernas: Perna[]; data?: string; sourceType?: string; status?: string }>) {
  const unitId = `unit-sem-caixa-${++unidade}`;
  await seedUnit({ userId: donoId, id: unitId });
  const ids = {} as Record<Conta, string>;
  for (const [chave, code, nature] of PLANO) {
    ids[chave] = (await prisma.account.create({ data: { userId: donoId, unitId, code, name: chave, nature } })).id;
  }
  for (const [n, l] of lancamentos.entries()) {
    expect(l.pernas.reduce((a, [, v]) => a + v, 0n)).toBe(0n);
    await prisma.journalEntry.create({
      data: {
        userId: donoId,
        unitId,
        date: new Date(l.data ?? '2026-03-10T00:00:00.000Z'),
        description: `lançamento ${n}`,
        status: l.status ?? 'Posted',
        sourceType: l.sourceType ?? 'manual',
        postings: {
          create: l.pernas.map(([c, v]) => ({
            userId: donoId,
            unitId,
            accountId: ids[c],
            debitCents: v > 0n ? v : 0n,
            creditCents: v < 0n ? -v : 0n,
          })),
        },
      },
    });
  }
  const r = await getFactory().getCashFlowReportService().cashFlowStatement(resolveAccountingScopeInternal({ userId: donoId }, unitId), ASOF);
  const linhas = (s: { accounts: Array<{ name: string; amountCents: string }> }) => Object.fromEntries(s.accounts.map((a) => [a.name, a.amountCents]));
  // O que não pode falhar: a soma das seções é a variação do caixa, exata.
  expect(r.reconciliation.reconciles).toBe(true);
  expect(BigInt(r.operating.totalCents) + BigInt(r.investing.totalCents) + BigInt(r.financing.totalCents)).toBe(
    BigInt(r.closingCashCents) - BigInt(r.openingCashCents),
  );
  return {
    r,
    op: linhas(r.operating),
    inv: linhas(r.investing),
    fin: linhas(r.financing),
    nota: r.nonCash.items.map((i) => [i.name, i.amountCents]),
    total: r.nonCash.totalCents,
  };
}

beforeAll(async () => {
  pushTestSchema();
  donoId = (await seedUser({ username: 'dono-sem-caixa' })).id;
}, 60_000);

afterAll(() => prisma.$disconnect());

it('carga inicial de estoque: sai de Operações e de Financiamento e vai para a nota', async () => {
  const x = await relatorio([{ pernas: [['estoque', 5_000n], ['capital', -5_000n]] }]);
  expect([x.op, x.fin]).toEqual([{}, {}]);
  expect(x.nota).toEqual([['estoque', '5000']]);
  expect(x.total).toBe('5000');
  expect(x.r.nonCash.items[0]).toMatchObject({ code: '1.1.3.01', description: 'lançamento 0', date: '2026-03-10' });
});

it('balanço de abertura num lançamento só: o patrimônio entra só pelo que tocou o caixa', async () => {
  const x = await relatorio([
    { sourceType: 'ACCOUNTING_OPENING_BALANCE_IMPORT', pernas: [['caixa', 10_000n], ['estoque', 5_000n], ['capital', -15_000n]] },
  ]);
  expect([x.op, x.inv, x.fin]).toEqual([{}, {}, { capital: '10000' }]);
  expect([x.nota, x.total]).toEqual([[['estoque', '5000']], '5000']);
});

it('várias pernas de patrimônio e centavo indivisível, em valores grandes: rateia sem perder centavo', async () => {
  const g = 3_000_000_000_000_000n; // peso × caixa passa de 2^53
  const x = await relatorio([
    {
      pernas: [['caixa', 100n], ['imob', 3n * g - 100n], ['capital', -g], ['reserva', -g], ['lucros', -g]],
    },
  ]);
  expect(Object.values(x.fin).map(Number).reduce((a, b) => a + b, 0)).toBe(100);
  expect(Object.values(x.fin).sort()).toEqual(['33', '33', '34']);
  expect(x.inv).toEqual({});
  expect(x.total).toBe(String(3n * g - 100n));
});

it('sinais dos dois lados: patrimônio debitado e creditado, e passivo trazido na abertura', async () => {
  const x = await relatorio([
    { pernas: [['caixa', 100n], ['estoque', 80n], ['fornec', -30n], ['lucros', 40n], ['capital', -190n]] },
  ]);
  expect([x.op, x.fin]).toEqual([{}, { capital: '100' }]);
  expect([x.nota, x.total]).toEqual([[['estoque', '80'], ['fornec', '-30']], '50']);
});

it('caixa saindo com bem entrando: só o dinheiro fica no patrimônio', async () => {
  const x = await relatorio([{ pernas: [['caixa', -200n], ['imob', 500n], ['capital', -300n]] }]);
  expect([x.inv, x.fin]).toEqual([{}, { capital: '-200' }]);
  expect(x.total).toBe('500');
});

it('venda a prazo, depreciação e aporte em dinheiro não mudam', async () => {
  const x = await relatorio([
    { pernas: [['receber', 900n], ['receita', -900n]] },
    { pernas: [['despesa', 70n], ['depacum', -70n]] },
    { pernas: [['caixa', 1_000n], ['capital', -1_000n]] },
  ]);
  expect(x.op).toEqual({ receber: '-900', receita: '900', despesa: '-70' });
  expect([x.inv, x.fin, x.nota]).toEqual([{ depacum: '70' }, { capital: '1000' }, []]);
});

it('estoque que entrou sem caixa e saiu no custo: o custo continua na seção', async () => {
  const x = await relatorio([
    { pernas: [['estoque', 500n], ['capital', -500n]] },
    { pernas: [['despesa', 500n], ['estoque', -500n]] },
  ]);
  expect(x.op).toEqual({ estoque: '500', despesa: '-500' });
  expect([x.fin, x.total]).toEqual([{}, '500']);
});

it('distribuição de lucros: a declaração vai para a nota e o pagamento segue nas mesmas seções', async () => {
  const x = await relatorio([
    { pernas: [['lucros', 1_000n], ['divid', -900n], ['irrf', -100n]] },
    { pernas: [['divid', 900n], ['caixa', -900n]] },
    { pernas: [['irrf', 100n], ['caixa', -100n]] },
  ]);
  expect([x.fin, x.op]).toEqual([{ divid: '-900' }, { irrf: '-100' }]);
  expect([x.nota, x.total]).toEqual([[['divid', '-900'], ['irrf', '-100']], '-1000']);
});

it('transferência entre contas de patrimônio não aparece', async () => {
  const x = await relatorio([{ pernas: [['lucros', 50n], ['reserva', -50n]] }]);
  expect([x.fin, x.nota, x.total]).toEqual([{}, [], '0']);
});

it('estorno na janela zera a nota; rascunho, encerramento e outro ano ficam de fora', async () => {
  const x = await relatorio([
    { status: 'Reversed', pernas: [['estoque', 5_000n], ['capital', -5_000n]] },
    { sourceType: 'reversal', data: '2026-04-01T00:00:00.000Z', pernas: [['estoque', -5_000n], ['capital', 5_000n]] },
    { status: 'Draft', pernas: [['estoque', 7n], ['capital', -7n]] },
    { sourceType: 'closing', pernas: [['estoque', 9n], ['lucros', -9n]] },
    { data: '2025-12-31T00:00:00.000Z', pernas: [['estoque', 11n], ['capital', -11n]] },
  ]);
  expect([x.fin, x.total]).toEqual([{}, '0']);
  expect(x.r.nonCash.items.map((i) => i.amountCents)).toEqual(['5000', '-5000']);
});
