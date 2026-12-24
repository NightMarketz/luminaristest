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

describe('repositório da importação de cadastro (o que as próximas peças usam)', () => {
  const DONO2 = 'u-cad-repo';
  const s2 = resolveAccountingScopeInternal({ userId: DONO2 }, 'unit-a');
  const outraUnidade = resolveAccountingScopeInternal({ userId: DONO2 }, 'unit-b');
  const outroDono = resolveAccountingScopeInternal({ userId: 'u-outro' }, 'unit-a');

  const novoJob = (over: Partial<Parameters<DataExchangeRepository['createJob']>[0]> = {}) =>
    repo.createJob({
      userId: DONO2,
      unitId: s2.unitId,
      direction: 'IMPORT',
      kind: 'IMPORT_CUSTOMERS',
      status: 'VALIDATED',
      requestedById: DONO2,
      ...over,
    });
  const linha = (jobId: string, rowNumber: number, over: Partial<Parameters<DataExchangeRepository['createRows']>[0][0]> = {}) => ({
    userId: DONO2,
    unitId: s2.unitId,
    jobId,
    rowNumber,
    rawJson: '{}',
    status: 'VALID' as const,
    action: 'CREATE' as const,
    ...over,
  });

  beforeAll(async () => {
    await prisma.user.create({ data: { id: DONO2, username: DONO2, email: `${DONO2}@test.local`, password: 'x' } });
  });

  it('cria em bloco 501 linhas, conta por estado e ação e devolve as próximas N VALID na ordem do arquivo', async () => {
    const j = await novoJob();
    const linhas = Array.from({ length: 501 }, (_, i) =>
      linha(j.id, i + 2, i === 0 ? { status: 'INVALID', action: null } : i === 1 ? { action: 'UPDATE', externalCode: 'C1' } : {}),
    );
    expect(await repo.createRows(linhas)).toBe(501);

    const contagem = await repo.countCadastroRows(s2, [j.id]);
    const de = (status: string, action: string | null) => contagem.find((c) => c.status === status && c.action === action)?.count;
    expect([de('INVALID', null), de('VALID', 'UPDATE'), de('VALID', 'CREATE')]).toEqual([1, 1, 499]);

    const lote = await repo.findNextValidRows(s2, j.id, 500);
    expect([lote.length, lote[0].rowNumber, lote[0].externalCode, lote[499].rowNumber]).toEqual([500, 3, 'C1', 502]);

    const pagina = await repo.listCadastroRows(s2, j.id, { page: 3, limit: 200 });
    expect([pagina.total, pagina.items.length, pagina.items[0].rowNumber]).toEqual([501, 101, 402]);
    expect((await repo.listCadastroRows(s2, j.id, { status: 'INVALID', page: 1, limit: 100 })).total).toBe(1);
  });

  it('job de outro dono, de outra unidade ou contábil não aparece em nenhuma leitura de cadastro', async () => {
    const j = await novoJob();
    await repo.createRows([linha(j.id, 2)]);
    for (const alheio of [outraUnidade, outroDono]) {
      expect(await repo.findCadastroJob(alheio, j.id)).toBeNull();
      expect((await repo.listCadastroRows(alheio, j.id, { page: 1, limit: 100 })).total).toBe(0);
      expect((await repo.listCadastroJobs(alheio, { page: 1, limit: 50 })).total).toBe(0);
      expect(await repo.findNextValidRows(alheio, j.id, 10)).toEqual([]);
    }
    const contabilJob = await novoJob({ kind: 'IMPORT_JOURNAL_ENTRIES' });
    expect(await repo.findCadastroJob(s2, contabilJob.id)).toBeNull();
    expect((await repo.listCadastroJobs(s2, { page: 1, limit: 50 })).items.map((i) => i.id)).not.toContain(contabilJob.id);
    expect((await repo.listCadastroJobs(s2, { kind: 'IMPORT_PRODUCTS', page: 1, limit: 50 })).total).toBe(0);
  });

  it('troca de estado: só um vence; COMMITTING parado há mais de 5 minutos é retomado', async () => {
    const j = await novoJob();
    const agora = () => ({ from: ['VALIDATED' as const], to: 'COMMITTING' as const, staleBefore: new Date(Date.now() - 5 * 60_000) });
    expect(await repo.transitionCadastroJob(s2, j.id, agora())).toBe(true);
    expect(await repo.transitionCadastroJob(s2, j.id, agora())).toBe(false);

    await prisma.accountingDataExchangeJob.update({ where: { id: j.id }, data: { updatedAt: new Date(Date.now() - 6 * 60_000) } });
    expect(await repo.transitionCadastroJob(outroDono, j.id, agora())).toBe(false);
    expect(await repo.transitionCadastroJob(s2, j.id, agora())).toBe(true);
    expect(await repo.transitionCadastroJob(s2, j.id, agora())).toBe(false); // a retomada renovou o relógio

    await repo.transitionCadastroJob(s2, j.id, { from: ['COMMITTING'], to: 'VALIDATED', data: { committedRows: 500 } });
    expect(await repo.findCadastroJob(s2, j.id)).toMatchObject({ status: 'VALIDATED', committedRows: 500 });
  });

  it('job anterior do mesmo arquivo: concluído ou parado no meio conta; só validado, desfeito ou de outro tipo não', async () => {
    const sha256 = 'b'.repeat(64);
    const prior = () => repo.findPriorCadastroJob(s2, 'IMPORT_CUSTOMERS', sha256);
    await novoJob({ sha256 });
    await novoJob({ sha256, status: 'UNDONE' });
    await novoJob({ sha256, status: 'COMMITTED', kind: 'IMPORT_PRODUCTS' });
    expect(await prior()).toBeNull();

    const meio = await novoJob({ sha256 });
    await repo.transitionCadastroJob(s2, meio.id, { from: ['VALIDATED'], to: 'VALIDATED', data: { committedRows: 500 } });
    expect((await prior())?.id).toBe(meio.id);
    const feito = await novoJob({ sha256, status: 'PARTIAL' });
    expect((await prior())?.id).toBe(feito.id);
  });

  it('externalCode: várias chaves de uma vez, só linha COMMITTED ou KEPT do mesmo dono e tipo, o mais novo primeiro', async () => {
    const grava = async (kind: 'IMPORT_CUSTOMERS' | 'IMPORT_PRODUCTS', code: string, targetId: string, status = 'COMMITTED') => {
      const j = await novoJob({ kind, unitId: 'unit-b' });
      await prisma.accountingDataExchangeRow.create({
        data: { userId: DONO2, unitId: 'unit-b', jobId: j.id, rowNumber: 2, rawJson: '{}', status, externalCode: code, targetId },
      });
      await new Promise((r) => setTimeout(r, 5));
    };
    await grava('IMPORT_CUSTOMERS', 'A', 'velho');
    await grava('IMPORT_CUSTOMERS', 'A', 'novo');
    await grava('IMPORT_CUSTOMERS', 'B', 'desfeito', 'UNDONE');
    await grava('IMPORT_CUSTOMERS', 'C', 'mantido', 'KEPT');
    await grava('IMPORT_PRODUCTS', 'B', 'produto');

    const codigos = ['A', 'B', 'C', ...Array.from({ length: 5000 }, (_, i) => `X${i}`)];
    expect(await repo.findExternalCodeTargets(DONO2, 'IMPORT_CUSTOMERS', codigos)).toEqual(new Map([['A', ['novo', 'velho']], ['C', ['mantido']]]));
    expect((await repo.findExternalCodeTargets('u-outro', 'IMPORT_CUSTOMERS', ['A'])).size).toBe(0);
  });
});
