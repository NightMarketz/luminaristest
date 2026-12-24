/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-5: job de cadastro mora na mesma tabela do contábil. Cada leitor contábil (lista, leitura,
 * escrita, varredura de presos e reset) é provado aqui em SQLite real.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema } from '@test/helpers/db';
import { DataExchangeRepository } from '@/features/accounting/repositories/DataExchangeRepository';
import { AccountingScopeResetRepository } from '@/features/accounting/repositories/AccountingScopeResetRepository';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';

const DONO = 'u-cad-ip5';
const scope = resolveAccountingScopeInternal({ userId: DONO }, 'unit-cad');
const repo = new DataExchangeRepository();

const job = (kind: string, status: string) =>
  prisma.accountingDataExchangeJob.create({
    data: { userId: DONO, unitId: scope.unitId, direction: 'IMPORT', kind, status, requestedById: DONO },
  });

describe('IP-5: os leitores contábeis não enxergam job de cadastro', () => {
  let cadastro: string;
  let contabil: string;

  beforeAll(async () => {
    pushTestSchema();
    await prisma.user.create({ data: { id: DONO, username: DONO, email: `${DONO}@test.local`, password: 'x' } });
    cadastro = (await job('IMPORT_CUSTOMERS', 'PROCESSING')).id;
    contabil = (await job('IMPORT_JOURNAL_ENTRIES', 'PROCESSING')).id;
    await prisma.accountingDataExchangeRow.create({
      data: { userId: DONO, unitId: scope.unitId, jobId: cadastro, rowNumber: 2, rawJson: '{}', status: 'VALID' },
    });
  }, 120000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('lista, também quando o chamador pede o tipo de cadastro', async () => {
    const todos = await repo.listJobs(scope, { page: 1, limit: 20 });
    expect(todos.items.map((j) => j.id)).toEqual([contabil]);
    expect(todos.total).toBe(1);
    expect((await repo.listJobs(scope, { kind: 'IMPORT_CUSTOMERS', page: 1, limit: 20 })).total).toBe(0);
  });

  it('leitura por id (linhas, download, commit e entrega partem dela) devolve null; a escrita recusa', async () => {
    expect(await repo.findJobById(scope, cadastro)).toBeNull();
    expect((await repo.findJobById(scope, contabil))?.id).toBe(contabil);
    await expect(repo.updateJob(scope, cadastro, { status: 'COMMITTED' })).rejects.toThrow(/não encontrado/);
  });

  it('a varredura de PROCESSING preso só leva o contábil a FAILED', async () => {
    const vencidos = await repo.failStaleProcessing(new Date(Date.now() + 60_000));
    expect(vencidos.map((j) => j.id)).toEqual([contabil]);
    expect((await prisma.accountingDataExchangeJob.findUnique({ where: { id: cadastro } }))?.status).toBe('PROCESSING');
  });

  it('o reset contábil não conta importação de cadastro como movimento', async () => {
    const reset = new AccountingScopeResetRepository();
    const blocking = await reset.runTransaction((tx) => reset.countBlocking(DONO, tx));
    expect(blocking).toEqual([{ table: 'AccountingDataExchangeJob', count: 1 }]);
  });
});
