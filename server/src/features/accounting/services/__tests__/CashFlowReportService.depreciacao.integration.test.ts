/**
 * TESTE-GUARDA — lacuna L-20261225-165624-9a19: a depreciação do mês saía no fluxo de caixa como entrada de Investimento, e o
 * caixa operacional ficava menor no mesmo valor. PostingService, repositório e SQLite REAIS, sem mock.
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import { DEPRECIATION_SOURCE_TYPE } from '@/features/accounting/services/DepreciationService';
import { pushTestSchema, seedUnit, seedUser } from '@test/helpers';

const UNIT = 'unit-dfc-depreciacao';
const DATA = '2026-10-15';
let userId: string;

const scope = () => resolveAccountingScopeInternal({ userId }, UNIT);
const lancar = (sourceType: string, sourceId: string, debito: string, credito: string, cents: number) =>
  getFactory().getPostingService().postEntry(scope(), {
    unitId: UNIT, date: DATA, description: sourceId, sourceType, sourceId,
    lines: [
      { accountCode: debito, debitCents: cents, creditCents: 0 },
      { accountCode: credito, debitCents: 0, creditCents: cents },
    ],
  });
const dfc = () => getFactory().getCashFlowReportService().cashFlowStatement(scope(), new Date('2026-10-31T23:59:59.999Z'));

beforeAll(async () => {
  pushTestSchema();
  userId = (await seedUser({ username: 'dfc-depreciacao' })).id;
  await seedUnit({ userId, id: UNIT });
  await prisma.accountingPeriod.create({ data: { userId, unitId: UNIT, year: 2026, month: 10, status: 'OPEN' } });
  await getFactory().getPostingService().ensureChartOfAccounts(scope());
  const s = scope();
  for (const [code, name, nature] of [['1.2.1', 'Equipamentos', 'Asset'], ['1.2.9', 'Depreciação acumulada', 'Asset'], ['4.90', 'Depreciação', 'Expense']]) {
    await prisma.account.create({ data: { userId: s.ownerUserId, unitId: UNIT, code, name, nature, acceptsEntries: true } });
  }
}, 120_000);
afterAll(() => prisma.$disconnect());

it('a cota do mês volta como ajuste no Operacional e não aparece em Investimento', async () => {
  await lancar('manual', 'servico', '1.1.1.01', '3.1', 100_000);
  await lancar('manual', 'compra-do-bem', '1.2.1', '1.1.1.01', 60_000);
  const antes = await dfc();
  const cota = await lancar(DEPRECIATION_SOURCE_TYPE, 'bem-1:2026-10', '4.90', '1.2.9', 1_000);
  const depois = await dfc();

  expect(antes).toMatchObject({ operating: { totalCents: '100000', adjustmentsCents: '0' }, investing: { totalCents: '-60000' } });
  expect(depois).toMatchObject({
    operating: { netResultCents: '99000', adjustmentsCents: '1000', totalCents: '100000' },
    investing: { totalCents: '-60000' },
    closingCashCents: '40000',
    reconciliation: { reconciles: true },
  });
  expect(depois.investing.accounts.map((a) => a.code)).toEqual(['1.2.1']);

  await getFactory().getPostingService().reverseEntry(scope(), {
    unitId: UNIT, lancamentoId: cota.id, reversalPostingDate: DATA, reason: 'cota errada', automaticWriter: true,
  });
  expect(await dfc()).toMatchObject({
    operating: { netResultCents: '100000', adjustmentsCents: '0', totalCents: '100000' },
    investing: { totalCents: '-60000' },
    reconciliation: { reconciles: true },
  });
}, 60_000);
