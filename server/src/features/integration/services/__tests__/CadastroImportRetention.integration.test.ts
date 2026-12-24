/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-18 (critério 19) — guarda e limpeza do arquivo e dos dados pessoais da prévia, em SQLite
 * e disco reais.
 */
import prisma from '@/lib/prisma';
import { pushTestSchema } from '@test/helpers/db';
import * as storage from '@/lib/attachmentStorage';
import { DataExchangeRepository } from '@/features/accounting/repositories/DataExchangeRepository';
import { resolveAccountingScopeInternal } from '@/features/accounting/models/resolveAccountingScopeInternal';
import { UserRepository } from '@/features/users/repositories/UserRepository';
import { CadastroImportRetentionService } from '@/features/integration/services/CadastroImportRetentionService';
import { decodeRowIssues, encodeRowIssues } from '@/features/integration/dtos/CadastroImportDto';
import { CadastroImportRetentionScheduler } from '@/jobs/CadastroImportRetentionScheduler';

const DONO = 'u-cad-ip18';
const scope = resolveAccountingScopeInternal({ userId: DONO }, 'unit-a');
const repo = new DataExchangeRepository();
const log = { event: jest.fn() };
const service = new CadastroImportRetentionService(repo, storage, log);
const CPF = '529.982.247-25';

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

async function novoJob(
  age: number,
  over: { status?: string; kind?: string; userId?: string; updatedAt?: Date; file?: boolean } = {},
): Promise<{ id: string; storageKey: string | null }> {
  const userId = over.userId ?? DONO;
  const saved = over.file === false ? null : await storage.saveFile(userId, 'data-exchange', 'ip18', 'planilha.csv', Buffer.from(`nome;cpf\nAna;${CPF}\n`));
  const job = await prisma.accountingDataExchangeJob.create({
    data: {
      userId,
      unitId: scope.unitId,
      direction: 'IMPORT',
      kind: over.kind ?? 'IMPORT_CUSTOMERS',
      status: over.status ?? 'VALIDATED',
      requestedById: userId,
      originalName: 'planilha.csv',
      sha256: 'a'.repeat(64),
      storageKey: saved?.storageKey ?? null,
      totalRows: 1,
      createdAt: daysAgo(age),
      updatedAt: over.updatedAt ?? daysAgo(age),
    },
  });
  return { id: job.id, storageKey: job.storageKey };
}

const linha = (jobId: string, over: Record<string, unknown> = {}) =>
  prisma.accountingDataExchangeRow.create({
    data: {
      userId: DONO,
      unitId: scope.unitId,
      jobId,
      rowNumber: 2,
      rawJson: JSON.stringify({ nome: 'Ana', cpf_cnpj: CPF }),
      normalizedJson: JSON.stringify({ name: 'Ana', taxId: CPF }),
      status: 'VALID',
      action: 'CREATE',
      externalCode: 'C-1',
      ...over,
    },
  });

const jobDe = (id: string) => prisma.accountingDataExchangeJob.findUniqueOrThrow({ where: { id } });
const linhasDe = (jobId: string) => prisma.accountingDataExchangeRow.findMany({ where: { jobId }, orderBy: { rowNumber: 'asc' } });

describe('IP-18: limpeza da importação de cadastro', () => {
  beforeAll(async () => {
    pushTestSchema();
    await prisma.user.create({ data: { id: DONO, username: DONO, email: `${DONO}@test.local`, password: 'x' } });
  }, 120000);

  beforeEach(async () => {
    await prisma.accountingDataExchangeJob.deleteMany({});
    log.event.mockClear();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('com 8 dias sem confirmar, o arquivo sai e as linhas ficam inteiras', async () => {
    const velho = await novoJob(8);
    const novo = await novoJob(6);
    await linha(velho.id);

    await service.run();

    expect(await storage.fileExists(velho.storageKey!)).toBe(false);
    expect((await jobDe(velho.id)).storageKey).toBeNull();
    expect((await linhasDe(velho.id))[0].rawJson).toContain(CPF);
    expect(await storage.fileExists(novo.storageKey!)).toBe(true);
    expect((await jobDe(novo.id)).storageKey).toBe(novo.storageKey);
  });

  it('confirmado sai o arquivo mesmo antes dos 7 dias; limpar não mexe no updatedAt', async () => {
    const job = await novoJob(1, { status: 'COMMITTED' });
    const antes = (await jobDe(job.id)).updatedAt;

    await service.run();

    expect(await storage.fileExists(job.storageKey!)).toBe(false);
    expect((await jobDe(job.id)).updatedAt).toEqual(antes);
  });

  it('com 31 dias, os dados pessoais saem e o que o desfazer e o arquivo de erros usam fica', async () => {
    const job = await novoJob(31, { status: 'PARTIAL' });
    const relatedWrites = JSON.stringify([{ tableId: 't', rowId: 'r', previousVersion: 1, writtenVersion: 2 }]);
    await linha(job.id, { status: 'COMMITTED', targetId: 'reg-1', writtenVersion: 3, previousVersion: 2, relatedWrites });
    await linha(job.id, {
      rowNumber: 3,
      status: 'INVALID',
      normalizedJson: null,
      ...encodeRowIssues(
        [
          { field: 'nome', code: 'REQUIRED', message: 'Preencha a coluna "nome".' },
          { field: 'unidade', code: 'UNIT_NOT_FOUND', message: 'A coluna "unidade" não serve ("Sala da Ana").' },
        ],
        [
          { code: 'TAX_ID_PADDED', message: 'Completamos com zeros à esquerda: confira o CPF' },
          { code: 'AVISO_NOVO', message: `Texto que repete o ${CPF}` },
        ],
      ),
    });
    await linha(job.id, {
      rowNumber: 4,
      status: 'FAILED',
      errorCode: 'TABLE_REFUSED',
      field: 'email',
      errorMessage: "The value 'ana@x.com' for field 'E-mail' already exists and must be unique.",
    });

    await service.run();

    const [gravada, invalida, falhou] = await linhasDe(job.id);
    expect(gravada).toMatchObject({
      rawJson: '', normalizedJson: null, rowNumber: 2, status: 'COMMITTED', targetId: 'reg-1', externalCode: 'C-1',
      writtenVersion: 3, previousVersion: 2, relatedWrites, errorMessage: null,
    });
    expect(invalida).toMatchObject({ errorCode: 'REQUIRED', field: 'nome' });
    const issues = decodeRowIssues(invalida.errorMessage);
    expect(issues.errors.map((e) => [e.field, e.code])).toEqual([['nome', 'REQUIRED'], ['unidade', 'UNIT_NOT_FOUND']]);
    expect(issues.errors[0].message).toBe('Preencha a coluna "nome".');
    expect(issues.warnings.map((w) => w.code)).toEqual(['TAX_ID_PADDED', 'AVISO_NOVO']);
    expect(issues.warnings[0].message).toBe('Completamos com zeros à esquerda: confira o CPF');
    // Texto fora do formato (ou com valor digitado) vira o motivo genérico, ainda legível por `decodeRowIssues`.
    expect(decodeRowIssues(falhou.errorMessage).errors).toEqual([
      expect.objectContaining({ field: 'email', code: 'TABLE_REFUSED' }),
    ]);
    const tudo = JSON.stringify(await linhasDe(job.id));
    for (const pessoal of [CPF, 'Ana', 'ana@x.com']) expect(tudo).not.toContain(pessoal);
    expect(await jobDe(job.id)).toMatchObject({ sha256: 'a'.repeat(64), totalRows: 1, storageKey: null });
    // `codigo` continua achando o mesmo cadastro numa importação futura.
    expect((await repo.findExternalCodeTargets(DONO, 'IMPORT_CUSTOMERS', ['C-1'])).get('C-1')).toEqual(['reg-1']);
    expect(await repo.listCadastroJobIdsWithPersonalData(scope, [job.id])).toEqual(new Set());
  });

  it('com 29 dias as linhas ficam e o job ainda conta como tendo dado pessoal; rodar duas vezes não muda nada', async () => {
    const job = await novoJob(29);
    await linha(job.id);

    await service.run();
    const depois = await linhasDe(job.id);
    expect(await service.run()).toEqual({ files: 0, rows: 0, failedJobIds: [] });

    expect(await linhasDe(job.id)).toEqual(depois);
    expect(depois[0].rawJson).toContain(CPF);
    expect(await repo.listCadastroJobIdsWithPersonalData(scope, [job.id])).toEqual(new Set([job.id]));
  });

  it('não toca job contábil nem confirmação viva; a parada há mais de 5 minutos é limpa', async () => {
    const contabil = await novoJob(40, { kind: 'IMPORT_JOURNAL_ENTRIES', status: 'COMMITTED' });
    const vivo = await novoJob(40, { status: 'COMMITTING', updatedAt: new Date() });
    const preso = await novoJob(40, { status: 'COMMITTING', updatedAt: daysAgo(1) });
    for (const job of [contabil, vivo, preso]) await linha(job.id);

    await service.run();

    for (const job of [contabil, vivo]) {
      expect((await linhasDe(job.id))[0].rawJson).toContain(CPF);
      expect(await storage.fileExists(job.storageKey!)).toBe(true);
      expect((await jobDe(job.id)).storageKey).toBe(job.storageKey);
    }
    expect((await linhasDe(preso.id))[0].rawJson).toBe('');
    expect(await storage.fileExists(preso.storageKey!)).toBe(false);
  });

  it('arquivo que já não existe não é erro; uma falha não para as outras e o job falho fica para a próxima', async () => {
    const sumido = await novoJob(8);
    await storage.deleteFile(sumido.storageKey!);
    const falha = await novoJob(31);
    const ok = await novoJob(31);
    await linha(falha.id);
    await linha(ok.id);
    const comDefeito = new CadastroImportRetentionService(
      repo,
      { deleteFile: async (key) => (key === falha.storageKey ? Promise.reject(new Error('EACCES')) : storage.deleteFile(key)) },
      log,
    );

    const resumo = await comDefeito.run();

    expect(resumo.failedJobIds).toEqual([falha.id]);
    expect((await jobDe(sumido.id)).storageKey).toBeNull();
    expect((await linhasDe(ok.id))[0].rawJson).toBe('');
    // O arquivo não saiu: a chave fica, senão ele se perderia no disco. As linhas saem assim mesmo.
    expect((await jobDe(falha.id)).storageKey).toBe(falha.storageKey);
    expect((await linhasDe(falha.id))[0].rawJson).toBe('');
    expect((await service.run()).failedJobIds).toEqual([]);
    expect((await jobDe(falha.id)).storageKey).toBeNull();
  });

  it('"Resetar sistema": apaga os jobs de cadastro, as linhas e o arquivo do dono; contábil e outro dono ficam', async () => {
    await prisma.user.create({ data: { id: 'u-outro18', username: 'u-outro18', email: 'o18@test.local', password: 'x' } });
    const meu = await novoJob(1);
    const vivo = await novoJob(1, { status: 'COMMITTING', updatedAt: new Date() });
    const contabil = await novoJob(1, { kind: 'IMPORT_JOURNAL_ENTRIES' });
    const alheio = await novoJob(1, { userId: 'u-outro18' });
    await linha(meu.id);

    await service.purgeByOwner(DONO);

    expect((await prisma.accountingDataExchangeJob.findMany({ select: { id: true } })).map((j) => j.id).sort()).toEqual(
      [contabil.id, alheio.id].sort(),
    );
    expect(await prisma.accountingDataExchangeRow.count()).toBe(0);
    for (const job of [meu, vivo]) expect(await storage.fileExists(job.storageKey!)).toBe(false);
    for (const job of [contabil, alheio]) expect(await storage.fileExists(job.storageKey!)).toBe(true);
  });

  it('"Resetar sistema" com arquivo que não sai: limpa as linhas e guarda a chave para a rotina', async () => {
    const job = await novoJob(1);
    await linha(job.id);
    const comDefeito = new CadastroImportRetentionService(repo, { deleteFile: async () => Promise.reject(new Error('EACCES')) }, log);

    await comDefeito.purgeByOwner(DONO);

    expect((await linhasDe(job.id))[0]).toMatchObject({ rawJson: '', normalizedJson: null });
    expect((await jobDe(job.id)).storageKey).toBe(job.storageKey);
    expect(log.event).toHaveBeenCalledWith('warn', 'job.failed', expect.any(String), expect.objectContaining({ jobIds: [job.id] }));
  });

  it('expurgo de conta: as linhas saem com o usuário e a chave do arquivo está na lista de remoção', async () => {
    const userId = 'u-expurgo18';
    await prisma.user.create({ data: { id: userId, username: userId, email: 'e18@test.local', password: 'x' } });
    const job = await novoJob(1, { userId });
    await linha(job.id, { userId });
    const users = new UserRepository();

    expect(await users.getStorageKeys(userId)).toEqual([job.storageKey]);
    await users.deleteUser(userId);

    expect(await prisma.accountingDataExchangeJob.count({ where: { userId } })).toBe(0);
    expect(await prisma.accountingDataExchangeRow.count({ where: { userId } })).toBe(0);
    await storage.deleteFile(job.storageKey!);
  });

  it('o scheduler alerta quando um job falha, sem derrubar o tick, e fica quieto quando tudo passa', async () => {
    const alert = jest.fn();
    await new CadastroImportRetentionScheduler({
      run: async () => ({ files: 1, rows: 0, failedJobIds: ['j1'] }), log, alert,
    }).runOnce();
    expect(alert).toHaveBeenCalledWith(expect.objectContaining({ source: 'cadastro_import_retention', event: 'job_failed' }));
    alert.mockClear();
    await new CadastroImportRetentionScheduler({ run: async () => ({ files: 1, rows: 2, failedJobIds: [] }), log, alert }).runOnce();
    expect(alert).not.toHaveBeenCalled();
  });
});
