/**
 * L-20261209-150935-a742 — dois consumos simultâneos do mesmo saldo de pacote, no SQLite real: a guarda
 * `balanceCents >= amountCents` do `tryDecrement` deixa passar exatamente um.
 *
 * Run: npx jest src/features/packages/repositories/__tests__/PackageBalanceRepository.concurrency --selectProjects integration --runInBand
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb } from '@test/helpers';
import { PackageBalanceRepository } from '../PackageBalanceRepository';
import { PackageBalancePolicy } from '../../policies/PackageBalancePolicy';
import { PackageBalanceService } from '../../services/PackageBalanceService';
import type { AccountingScope } from '@/features/platform/public/accountingScope.types';

const scope: AccountingScope = {
  ownerUserId: 'u1',
  actorUserId: 'u1',
  unitId: 'unit-1',
  ledgerCode: 'DEFAULT',
  baseCurrencyCode: 'BRL',
  timeZone: 'America/Sao_Paulo',
};
const key = { userId: 'u1', unitId: 'unit-1', customerId: 'cust-1', packageId: 'pkg-1' };

beforeAll(() => {
  pushTestSchema();
}, 120000);
afterEach(async () => {
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

it('saldo 100, dois débitos de 80 em paralelo: um passa, sobra 20, uma movimentação', async () => {
  await prisma.user.create({ data: { id: 'u1', username: 'u1', email: 'u1@t.co', password: 'x' } });
  await prisma.customerPackageBalance.create({ data: { ...key, balanceCents: 100 } });
  // Consumo não lê validade, feriado nem perfil fiscal.
  const service = new PackageBalanceService(new PackageBalanceRepository(), new PackageBalancePolicy(), {} as never, {} as never);
  const debit = (saleId: string) =>
    service.debitForConsumption(scope, { customerId: 'cust-1', packageId: 'pkg-1', saleId, amountCents: 80 });

  const results = await Promise.allSettled([debit('sale-1'), debit('sale-2')]);

  expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  expect(String((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason)).toMatch(/Saldo de pacote insuficiente/);
  const balance = await prisma.customerPackageBalance.findFirstOrThrow({ where: key });
  expect(Number(balance.balanceCents)).toBe(20);
  expect(await prisma.packageBalanceMovement.count({ where: { ...key, kind: 'debit' } })).toBe(1);
});
