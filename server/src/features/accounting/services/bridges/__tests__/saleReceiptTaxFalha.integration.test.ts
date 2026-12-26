/**
 * BE-INCR-PAIS-NA-BORDA-F5 P4 — a porta do imposto pelo recebimento FALHA depois do commit do razão. O critério 5 do BRIEF
 * (nada fica gravado) não cabe aqui: o recebimento é o 2º commit, não fatal. O que tem de valer é o inverso: o razão fica
 * inteiro, os estornos que vêm DEPOIS da porta (CMV) acontecem, e o reconcile refaz o que o país deixou de guardar.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader } from '@test/helpers';
import { ApplicationFactory } from '@/lib/factory';
import { resolveAccountingScopeInternal } from '@/features/platform/public/resolveAccountingScopeInternal';
import { dateOnlyFromDayNumber, dayNumberFromDateOnly, scopeToday } from '@/features/platform/public/dates';
import { saleReceiptTaxBr } from '@/features/accounting/paises/br/adapters/SaleReceiptTaxBr';
import { backfillRecebimentos } from '@/features/accounting/services/bridges/ReceitaFiscalRecebimentoBridge';
import { maybeSyncSaleFinalized } from '@/features/accounting/services/bridges/SaleSalesAccountingBridge';
import { maybeSyncSaleSettled } from '@/features/accounting/services/bridges/SaleSettlementBridge';
import { maybeReverseSale } from '@/features/accounting/services/bridges/SaleReversalBridge';

const app = makeApp();
let user: { id: string; username: string };
let tables: Record<'sales' | 'saleItems' | 'units', string>;
let unitId: string;
let hoje: string;

const row = (t: keyof typeof tables, data: Record<string, unknown>) => prisma.dynamicTableData.create({ data: { dynamicTableId: tables[t], data: data as never } });
const scope = () => resolveAccountingScopeInternal({ userId: user.id }, unitId);
const lancamentos = async (saleId: string) =>
  Object.fromEntries((await prisma.journalEntry.findMany({ where: { userId: user.id, unitId, sourceId: saleId } })).map((e) => [e.sourceType, e.status]));
const recebimentos = (saleId: string) => prisma.receitaFiscalRecebimento.findMany({ where: { saleId }, select: { status: true, valorCents: true } });

beforeAll(async () => {
  pushTestSchema();
  const u = await prisma.user.create({ data: { name: 'srt', username: 'sale-receipt-tax', email: 'sale-receipt-tax@test.local', password: 'x', role: 'USER' } });
  user = { id: u.id, username: u.username };
  expect((await request(app).post('/api/dashboard/create').set(authHeader(user)).send({ suiteKey: 'beautySalon', unit: { name: 'Matriz' } })).status).toBe(201);
  const byName = async (n: string) => (await prisma.dynamicTable.findFirstOrThrow({ where: { userId: user.id, internalName: n } })).id;
  tables = { sales: await byName('sales'), saleItems: await byName('saleItems'), units: await byName('units') };
  unitId = (await row('units', { name: 'Porta que falha', cnpj: '11222333000181' })).id;
  hoje = scopeToday(scope());
  await ApplicationFactory.getInstance().getPostingService().ensureChartOfAccounts(scope());
  for (const ym of new Set([dateOnlyFromDayNumber(dayNumberFromDateOnly(hoje) - 1).slice(0, 7), hoje.slice(0, 7)])) {
    await prisma.accountingPeriod.create({ data: { userId: user.id, unitId, year: Number(ym.slice(0, 4)), month: Number(ym.slice(5, 7)), status: 'OPEN', openedAt: new Date() } });
  }
}, 180_000);
afterEach(() => jest.restoreAllMocks());
afterAll(() => prisma.$disconnect());

it('a porta falha na liquidação e no cancelamento: razão completo, CMV estornado, e o reconcile refaz o recebimento', async () => {
  const productRef = 'prod-shampoo';
  await prisma.inventoryItem.create({ data: { userId: user.id, unitId, productRef, qtyOnHand: 10, totalValueCents: 4000, status: 'ACTIVE' } });
  const ontem = dateOnlyFromDayNumber(dayNumberFromDateOnly(hoje) - 1);
  const data = { status: 'Finalized', unitId, totalAmount: 50, currency: 'BRL', date: `${ontem}T00:00:00.000Z`, paymentStatus: 'Paid', paymentMethod: 'Pix', paidAt: `${hoje}T15:00:00.000Z` };
  const sale = await row('sales', data);
  await row('saleItems', { saleId: sale.id, type: 'Product', productId: productRef, description: 'Shampoo', quantity: 2, unitPrice: 25 });
  await maybeSyncSaleFinalized({ userId: user.id }, tables.sales, { id: sale.id, data });
  const porta = jest.spyOn(saleReceiptTaxBr, 'espelhar').mockRejectedValue(new Error('fiscal fora do ar'));

  // Liquidação: o lançamento fica, o recebimento não existe; a passada sob demanda o cria uma vez.
  await maybeSyncSaleSettled({ userId: user.id }, tables.sales, { id: sale.id, data });
  expect(porta).toHaveBeenCalledTimes(1);
  expect(await lancamentos(sale.id)).toEqual({ 'sale.finalized': 'Posted', 'sale.cogs': 'Posted', 'sale.settled': 'Posted' });
  expect(await recebimentos(sale.id)).toEqual([]);
  await backfillRecebimentos(scope());
  expect(await recebimentos(sale.id)).toEqual([{ status: 'ACTIVE', valorCents: 5000n }]);

  // Cancelamento: a porta falha ANTES do estorno do CMV, que tem de acontecer assim mesmo.
  const cancelada = { ...data, status: 'Cancelled' };
  await prisma.dynamicTableData.update({ where: { id: sale.id }, data: { data: cancelada as never } });
  await maybeReverseSale({ userId: user.id }, tables.sales, { id: sale.id, data: cancelada });
  expect(porta).toHaveBeenCalledTimes(2);
  expect(await lancamentos(sale.id)).toEqual({ 'sale.finalized': 'Reversed', 'sale.cogs': 'Reversed', 'sale.settled': 'Reversed' });
  expect(await recebimentos(sale.id)).toEqual([{ status: 'ACTIVE', valorCents: 5000n }]);
  await backfillRecebimentos(scope());
  expect(await recebimentos(sale.id)).toEqual([{ status: 'REVERTED', valorCents: 5000n }]);
}, 60_000);
