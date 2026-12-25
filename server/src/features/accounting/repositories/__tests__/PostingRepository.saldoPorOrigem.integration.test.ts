/**
 * `sumLiveBalanceBySource` (BE-INCR-ESTOQUE-COM-VALOR EV-9): quanto o balanço de abertura importado já debitou em Estoques. O
 * ajuste de estoque decide dinheiro com este número: estorno, outra origem, outra conta e outra unidade não podem entrar.
 */
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import type { AccountingScope } from '@/features/platform/public/accountingScope.types';
import { OPENING_BALANCE_IMPORT_SOURCE_TYPE as BALANCO } from '@/features/accounting/models/DataExchange.model';
import { PostingRepository } from '@/features/accounting/repositories/PostingRepository';
import { pushTestSchema, seedUnit, seedUser } from '@test/helpers';

let userId: string;
const scope = (unitId: string): AccountingScope => ({ ownerUserId: userId, actorUserId: userId, unitId, ledgerCode: 'DEFAULT', baseCurrencyCode: 'BRL', timeZone: 'America/Sao_Paulo' });
const lancar = (unitId: string, sourceType: string, sourceId: string, debito: string, credito: string, cents: number) =>
  getFactory().getPostingService().postEntry(scope(unitId), {
    unitId, date: '2026-10-15', description: sourceId, sourceType, sourceId,
    lines: [{ accountCode: debito, debitCents: cents, creditCents: 0 }, { accountCode: credito, debitCents: 0, creditCents: cents }],
  });
const saldo = (unitId = 'u1') => new PostingRepository().sumLiveBalanceBySource(scope(unitId), '1.1.3.01', BALANCO);

beforeAll(async () => {
  pushTestSchema();
  userId = (await seedUser({ username: 'saldo-origem' })).id;
  for (const unitId of ['u1', 'u2']) {
    await seedUnit({ userId, id: unitId });
    await prisma.accountingPeriod.create({ data: { userId, unitId, year: 2026, month: 10, status: 'OPEN' } });
  }
}, 120_000);
afterAll(() => prisma.$disconnect());

it('soma débito menos crédito só da conta, da origem e da unidade pedidas', async () => {
  expect(await saldo()).toBe(0);
  await lancar('u1', BALANCO, 'b1', '1.1.3.01', '2.3.2.01', 10_000);
  await lancar('u1', BALANCO, 'b2', '2.3.2.01', '1.1.3.01', 1_500);
  await lancar('u1', 'manual', 'm1', '1.1.3.01', '2.3.2.01', 700);
  await lancar('u1', BALANCO, 'b3', '1.1.1.01', '2.3.2.01', 90);
  await lancar('u2', BALANCO, 'b4', '1.1.3.01', '2.3.2.01', 40);
  expect(await saldo()).toBe(8_500);
  expect(await saldo('u2')).toBe(40);
}, 60_000);

it('balanço estornado sai inteiro: nem o original nem o estorno contam', async () => {
  const b = await lancar('u1', BALANCO, 'b5', '1.1.3.01', '2.3.2.01', 3_000);
  expect(await saldo()).toBe(11_500);
  await getFactory().getPostingService().reverseEntry(scope('u1'), { unitId: 'u1', lancamentoId: b.id, reversalPostingDate: '2026-10-15', reason: 'refeito' });
  expect(await saldo()).toBe(8_500);
}, 60_000);
