/**
 * TESTE-GUARDA — lacuna L-20261222-140514-317d: cancelar uma venda comum deixava o amarre do PDV (1.1.2.01) divergente
 * pelo total da venda, porque o estorno nasce com sourceType 'reversal' e não contava como do feeder. PostingService,
 * repositório e SQLite REAIS, sem mock.
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import { pushTestSchema, seedUnit, seedUser } from '@test/helpers';

const UNIT = 'unit-tieout-cancelamento';
const DATA = '2026-10-15';
let userId: string;

const scope = () => resolveAccountingScopeInternal({ userId }, UNIT);
const posting = () => getFactory().getPostingService();
const lancar = (sourceType: string, sourceId: string, cents: number) =>
  posting().postEntry(scope(), {
    unitId: UNIT, date: DATA, description: sourceId, sourceType, sourceId,
    lines: [
      { accountCode: '1.1.2.01', debitCents: cents, creditCents: 0 },
      { accountCode: '3.1', debitCents: 0, creditCents: cents },
    ],
  });
const estornar = (lancamentoId: string) =>
  posting().reverseEntry(scope(), { unitId: UNIT, lancamentoId, reversalPostingDate: DATA, reason: 'cancelamento', automaticWriter: true });
const pdv = async () => {
  const { checks } = await getFactory().getTieOutDiagnosticService().tieOut(scope());
  const check = checks.find((c) => c.id === 'pos_receivable');
  if (!check) throw new Error('check pos_receivable ausente');
  return check;
};

beforeAll(async () => {
  pushTestSchema();
  userId = (await seedUser({ username: 'tieout-cancelamento' })).id;
  await seedUnit({ userId, id: UNIT });
  await prisma.accountingPeriod.create({ data: { userId, unitId: UNIT, year: 2026, month: 10, status: 'OPEN' } });
}, 120_000);
afterAll(() => prisma.$disconnect());

it('venda finalizada e depois cancelada: o amarre fecha em zero antes e depois', async () => {
  const venda = await lancar('sale.finalized', 'sale-1', 30_000);
  expect(await pdv()).toMatchObject({ balanced: true, ledgerCents: '30000', differenceCents: '0' });
  await estornar(venda.id);
  expect(await pdv()).toMatchObject({ balanced: true, ledgerCents: '0', differenceCents: '0' });
}, 60_000);

it('lançamento manual na conta segue acusado, e o estorno dele encerra a acusação', async () => {
  const manual = await lancar('manual', 'manual-1', 700);
  expect(await pdv()).toMatchObject({ balanced: false });
  await estornar(manual.id);
  expect(await pdv()).toMatchObject({ balanced: true, differenceCents: '0' });
}, 60_000);
