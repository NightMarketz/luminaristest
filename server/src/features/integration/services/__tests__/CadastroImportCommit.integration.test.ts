/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-12, IP-14 (preço) e IP-19 (`committed`), pela pilha real. Critérios 1, 2, 3, 4, 6, 7, 8,
 * 9, 11, 12, 18, as travas de estado e o tempo de um lote de 500.
 *
 * Run: npx jest src/features/integration/services/__tests__/CadastroImportCommit --selectProjects integration --runInBand
 */
import ExcelJS from 'exceljs';
import prisma from '@/lib/prisma';
import request from 'supertest';
import { pushTestSchema, resetDb, disconnectDb, seedUnit } from '@test/helpers';
import { getFactory } from '@/lib/factory';
import { DynamicTableWriteEffects } from '@/features/integration/services/DynamicTableWriteEffects';
import * as attachmentStorage from '@/lib/attachmentStorage';
import { DataExchangeRepository } from '@/features/accounting/repositories/DataExchangeRepository';
import {
  app, commit, csv, jobUrl, liveData, rowsOf, setupOwner, staged, tableId, upload, UNIT,
} from './cadastroImportFixtures';

const CUSTOMERS = 'IMPORT_CUSTOMERS';
const PRODUCTS = 'IMPORT_PRODUCTS';
const SERVICES = 'IMPORT_SERVICES';

beforeAll(() => {
  pushTestSchema();
}, 120000);
afterEach(async () => {
  jest.restoreAllMocks();
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

const jobOf = (id: string) => prisma.accountingDataExchangeJob.findUniqueOrThrow({ where: { id } });
const serviceFile = (n: number) =>
  csv('nome;categoria;preco;duracao_min', ...Array.from({ length: n }, (_, i) => `Servico ${i};Cabelo;10,00;30`));

const services = () => getFactory().getDynamicTableService();

describe('arquivo bruto (critério 19, primeira parte)', () => {
  it('sai do disco ao fim da confirmação', async () => {
    const { auth } = await setupOwner();
    const jobId = await staged(auth, CUSTOMERS, csv('nome', 'Ana'));
    const { storageKey } = await jobOf(jobId);
    expect(await attachmentStorage.fileExists(storageKey as string)).toBe(true);

    expect((await commit(auth, jobId)).body.data.status).toBe('COMMITTED');
    expect(await attachmentStorage.fileExists(storageKey as string)).toBe(false);
    expect((await jobOf(jobId)).storageKey).toBeNull();
  });

  it('se não sair, a confirmação vale do mesmo jeito e a chave fica para a rotina', async () => {
    const { owner, auth } = await setupOwner();
    const jobId = await staged(auth, CUSTOMERS, csv('nome', 'Ana'));
    jest.spyOn(DataExchangeRepository.prototype, 'clearCadastroStorageKey').mockRejectedValueOnce(new Error('disco preso'));

    const res = await commit(auth, jobId);
    expect([res.status, res.body.data.status]).toEqual([200, 'COMMITTED']);
    expect(await liveData(owner.id, 'customers')).toHaveLength(1);
    expect((await jobOf(jobId)).storageKey).not.toBeNull();

    await getFactory().getCadastroImportRetentionService().run();
    expect((await jobOf(jobId)).storageKey).toBeNull();
  });
});

describe('gravar (critérios 1, 2, 3, 9, 11, 12)', () => {
  it('CSV em Windows-1252 cria os clientes com acento e CPF no formato da tela; reenvio bloqueia e, forçado, atualiza', async () => {
    const { owner, auth } = await setupOwner();
    const file = Buffer.from(
      'nome;cpf_cnpj;email\r\nJosé;52998224725;jose@x.com\r\nAna;11144477735;\r\nBia;;\r\n',
      'latin1',
    );
    const jobId = await staged(auth, CUSTOMERS, file);
    const effect = jest.spyOn(DynamicTableWriteEffects.prototype, 'afterDataWrite');
    const res = await commit(auth, jobId);
    // Uma vez por lote, depois do commit (decisão comum 9).
    expect(effect.mock.calls).toEqual([[owner.id]]);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'COMMITTED', committedRows: 3, remaining: 0, failedRows: 0 });
    const data = await liveData(owner.id, 'customers');
    expect(data.map((r) => [r.data.name, r.data.taxId ?? null])).toEqual([
      ['José', '529.982.247-25'],
      ['Ana', '111.444.777-35'],
      ['Bia', null],
    ]);
    expect(data.every((r) => r.data.mainUnitId === UNIT)).toBe(true);
    const rows = await prisma.accountingDataExchangeRow.findMany({ where: { jobId }, orderBy: { rowNumber: 'asc' } });
    expect(rows.map((r) => [r.status, r.targetType, r.targetId, r.writtenVersion, r.previousVersion])).toEqual(
      data.map((r) => ['COMMITTED', 'DT_ROW', r.id, 1, null]),
    );
    expect((await jobOf(jobId)).committedAt).not.toBeNull();

    // Depois do fim, nada é gravado.
    expect((await commit(auth, jobId)).body.data).toMatchObject({ status: 'COMMITTED', committedRows: 3 });
    expect((await upload(auth, CUSTOMERS, file)).status).toBe(409);
    const again = await staged(auth, CUSTOMERS, file, { force: 'true' });
    const forced = await commit(auth, again);
    // Bia não tem chave: sempre cria.
    expect(forced.body.data).toMatchObject({ toUpdate: 2, toCreate: 1, committedRows: 3 });
    expect(await liveData(owner.id, 'customers')).toHaveLength(4);
  });

  it('célula vazia não apaga; CPF com máscara da tela casa com o número da planilha; versões ficam na linha', async () => {
    const { owner, user, auth } = await setupOwner();
    await services().createTableData(user, await tableId(owner.id, 'customers'), {
      data: { name: 'José', taxId: '012.345.678-90', phone: '(11) 98765-4321' },
    } as never);
    const jobId = await staged(auth, CUSTOMERS, csv('nome;cpf_cnpj;telefone', 'José Silva;1234567890;'));
    expect((await commit(auth, jobId)).body.data).toMatchObject({ status: 'COMMITTED', toUpdate: 1 });

    const [customer] = await liveData(owner.id, 'customers');
    expect(customer.data).toMatchObject({ name: 'José Silva', phone: '(11) 98765-4321', taxId: '012.345.678-90' });
    const row = await prisma.accountingDataExchangeRow.findFirstOrThrow({ where: { jobId } });
    expect([row.previousVersion, row.writtenVersion, customer.version]).toEqual([1, 2, 2]);
  });

  it('CNPJ com letras: o mesmo sem máscara atualiza, outro com os mesmos dígitos cria', async () => {
    const { owner, user, auth } = await setupOwner();
    await services().createTableData(user, await tableId(owner.id, 'customers'), {
      data: { name: 'Alfa', taxId: '12.ABC.345/01DE-35' },
    } as never);
    const jobId = await staged(auth, CUSTOMERS, csv(
      'nome;cpf_cnpj', 'Alfa Ltda;12abc34501de35', 'Outra;12.AAA.345/01FA-35', 'Errada;12.ABC.345/01DE-36',
    ));
    const res = await commit(auth, jobId);
    expect(res.body.data).toMatchObject({ status: 'PARTIAL', committedRows: 2, remaining: 0 });
    expect((await liveData(owner.id, 'customers')).map((r) => r.data.taxId)).toEqual([
      '12.ABC.345/01DE-35',
      '12.AAA.345/01FA-35',
    ]);
    expect((await rowsOf(auth, jobId))[2].errors[0].field).toBe('cpf_cnpj');
  });

  it('XLSX: preço em célula numérica e em texto com milhar gravam o mesmo valor (critério 4)', async () => {
    const { owner, auth } = await setupOwner();
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('s');
    ws.addRow(['nome', 'categoria', 'preco', 'duracao_min']);
    ws.addRow(['A', 'Cabelo', 1234.56, 30]);
    ws.addRow(['B', 'Cabelo', '1.234,56', 30]);
    ws.addRow(['C', 'Cabelo', 80, 30]);
    const file = Buffer.from(await wb.xlsx.writeBuffer());
    const jobId = await staged(auth, SERVICES, file, { filename: 's.xlsx' });
    expect((await commit(auth, jobId)).body.data.committedRows).toBe(3);
    expect((await liveData(owner.id, 'services')).map((r) => r.data.price)).toEqual([1234.56, 1234.56, 80]);
  });

  it('auditoria do fim: contagens e hash, sem nome, CPF, e-mail ou telefone', async () => {
    const { auth } = await setupOwner();
    const jobId = await staged(auth, CUSTOMERS, csv('nome;cpf_cnpj;email;telefone', 'Zulmira;52998224725;z@x.com;11987654321'));
    await commit(auth, jobId);
    const events = await prisma.auditEvent.findMany({ where: { eventType: 'cadastro_import.committed' } });
    expect(events).toHaveLength(1);
    expect(events[0].payload).not.toMatch(/Zulmira|529|z@x|98765/);
    expect(JSON.parse(events[0].payload as string)).toMatchObject({ jobId, committedRows: '1', failedRows: '0', remaining: '0' });
  });
});

describe('recusa de linha (critérios 6 e 18)', () => {
  it('só a linha recusada pela tabela fica FAILED, sem repetir o valor, e o resto segue', async () => {
    const { owner, user, auth } = await setupOwner();
    const jobId = await staged(auth, CUSTOMERS, csv('nome;email', 'Um;um@x.com', 'Dois;dois@x.com', 'Tres;tres@x.com'));
    // Entre a prévia e a confirmação alguém cadastrou o mesmo e-mail pela tela.
    await services().createTableData(user, await tableId(owner.id, 'customers'), {
      data: { name: 'Da tela', email: 'dois@x.com' },
    } as never);
    const res = await commit(auth, jobId);
    expect(res.body.data).toMatchObject({ status: 'PARTIAL', committedRows: 2, failedRows: 1, remaining: 0 });
    const failed = (await rowsOf(auth, jobId))[1];
    expect(failed.status).toBe('FAILED');
    expect(failed.errors).toEqual([expect.objectContaining({ field: 'email', code: 'DUPLICATE_VALUE' })]);
    const stored = await prisma.accountingDataExchangeRow.findFirstOrThrow({ where: { jobId, status: 'FAILED' } });
    expect(stored.errorMessage).not.toContain('dois@x.com');
    expect((await liveData(owner.id, 'customers')).map((r) => r.data.name)).toEqual(['Da tela', 'Um', 'Tres']);

    const file = await request(app).get(jobUrl(jobId, '/errors')).query({ format: 'csv' }).set(auth);
    expect(file.text).toContain('3;email;');
    expect(file.text).not.toContain('um@x.com');
  });

  it('codigo gravado por outra importação depois da prévia e atualização de registro apagado viram FAILED', async () => {
    const { owner, user, auth } = await setupOwner();
    const first = await staged(auth, SERVICES, csv('codigo;nome;categoria;preco;duracao_min', 'S1;Corte;Cabelo;10,00;30'));
    const second = await staged(auth, SERVICES, csv('codigo;nome;categoria;preco;duracao_min', 'S1;Corte 2;Cabelo;12,00;30'));
    await commit(auth, first);
    expect((await commit(auth, second)).body.data).toMatchObject({ status: 'PARTIAL', failedRows: 1 });
    expect((await rowsOf(auth, second))[0].errors[0].code).toBe('ALREADY_EXISTS');

    const third = await staged(auth, SERVICES, csv('codigo;nome;categoria;preco;duracao_min', 'S1;Corte 3;Cabelo;12,00;30'));
    const [service] = await liveData(owner.id, 'services');
    await services().deleteTableData(user, service.id);
    expect((await commit(auth, third)).body.data).toMatchObject({ status: 'PARTIAL', failedRows: 1 });
    expect((await rowsOf(auth, third))[0].errors[0].code).toBe('TARGET_DELETED');
    expect(await liveData(owner.id, 'services')).toHaveLength(0);
  });
});

describe('preço do produto por unidade (IP-14)', () => {
  it('60 produtos e 2 unidades: cada preço vai na linha de productUnits da unidade da planilha', async () => {
    const { owner, auth } = await setupOwner();
    await seedUnit({ userId: owner.id, id: 'cimpunit00000000000000002', name: 'Filial' });
    const lines = Array.from({ length: 60 }, (_, i) => `P${i};SKU-${i};${i + 1},50;${i % 2 ? 'Filial' : 'Matriz'}`);
    const jobId = await staged(auth, PRODUCTS, csv('nome;sku;preco_venda;unidade', ...lines));
    expect((await commit(auth, jobId)).body.data).toMatchObject({ status: 'COMMITTED', committedRows: 60 });

    const products = await liveData(owner.id, 'products');
    const stock = await liveData(owner.id, 'productUnits');
    expect(stock).toHaveLength(120);
    products.forEach((product) => {
      const i = Number(String(product.data.sku).slice(4));
      const unitId = i % 2 ? 'cimpunit00000000000000002' : UNIT;
      const own = stock.filter((s) => s.data.productId === product.id);
      expect(own.find((s) => s.data.unitId === unitId)!.data.salePrice).toBe(i + 1.5);
      expect(own.find((s) => s.data.unitId !== unitId)!.data.salePrice ?? null).toBeNull();
    });
    const row = await prisma.accountingDataExchangeRow.findFirstOrThrow({ where: { jobId, rowNumber: 2 } });
    expect(JSON.parse(row.relatedWrites!)).toEqual([expect.objectContaining({ previousVersion: 1, writtenVersion: 2 })]);
  });

  it('produto sem linha de estoque na unidade: a linha é recusada inteira e não diz que gravou o preço', async () => {
    const { owner, user, auth } = await setupOwner();
    await services().createTableData(user, await tableId(owner.id, 'products'), {
      data: { name: 'Antigo', sku: 'OLD', usageType: 'Sale' },
    } as never);
    await prisma.dynamicTableData.updateMany({
      where: { dynamicTableId: await tableId(owner.id, 'productUnits') },
      data: { deletedAt: new Date() },
    });
    const jobId = await staged(auth, PRODUCTS, csv('nome;sku;preco_venda', 'Antigo novo;OLD;9,90'));
    expect((await commit(auth, jobId)).body.data).toMatchObject({ status: 'PARTIAL', failedRows: 1, committedRows: 0 });
    expect((await rowsOf(auth, jobId))[0].errors[0]).toMatchObject({ field: 'preco_venda', code: 'PRICE_NOT_WRITTEN' });
    expect((await liveData(owner.id, 'products'))[0].data.name).toBe('Antigo');
  });
});

describe('lotes, queda e concorrência (critérios 7 e 8)', () => {
  it('1.200 linhas: remaining 700, 200 e 0; a quarta chamada não grava nada', async () => {
    const { owner, auth } = await setupOwner();
    const jobId = await staged(auth, SERVICES, serviceFile(1200));
    const answers = [];
    for (let i = 0; i < 4; i += 1) answers.push((await commit(auth, jobId)).body.data);
    expect(answers.map((a) => a.remaining)).toEqual([700, 200, 0, 0]);
    expect(answers.map((a) => a.status)).toEqual(['VALIDATED', 'VALIDATED', 'COMMITTED', 'COMMITTED']);
    expect(await liveData(owner.id, 'services')).toHaveLength(1200);
  }, 300000);

  it('falha depois de gravar o registro da linha 150: nada fica sem marca e o total termina em 300', async () => {
    const { owner, auth } = await setupOwner();
    const jobId = await staged(auth, SERVICES, serviceFile(300));
    const original = DataExchangeRepository.prototype.updateRow;
    let calls = 0;
    jest.spyOn(DataExchangeRepository.prototype, 'updateRow').mockImplementation(async function (
      this: DataExchangeRepository,
      ...args: Parameters<typeof original>
    ) {
      calls += 1;
      if (calls === 150) throw new Error('queda');
      return original.apply(this, args);
    });

    expect((await commit(auth, jobId)).status).toBe(500);
    expect(await liveData(owner.id, 'services')).toHaveLength(149);
    expect(await jobOf(jobId)).toMatchObject({ status: 'VALIDATED', committedRows: 149 });
    expect((await upload(auth, SERVICES, serviceFile(300))).body.details).toMatchObject({ previousJobId: jobId, remaining: 151 });

    expect((await commit(auth, jobId)).body.data).toMatchObject({ status: 'COMMITTED', committedRows: 300 });
    expect(await liveData(owner.id, 'services')).toHaveLength(300);
  }, 120000);

  it('COMMITTING vivo: 409 JOB_BUSY; parado há mais de 5 minutos: outra chamada retoma', async () => {
    const { auth } = await setupOwner();
    const jobId = await staged(auth, SERVICES, serviceFile(2));
    await prisma.accountingDataExchangeJob.update({ where: { id: jobId }, data: { status: 'COMMITTING' } });
    const busy = await commit(auth, jobId);
    expect(busy.status).toBe(409);
    expect(busy.body).toMatchObject({ code: 'JOB_BUSY', details: { jobId } });

    await prisma.accountingDataExchangeJob.update({
      where: { id: jobId }, data: { updatedAt: new Date(Date.now() - 6 * 60 * 1000) },
    });
    expect((await commit(auth, jobId)).body.data).toMatchObject({ status: 'COMMITTED', committedRows: 2 });
  });

  it('quem perde a vez no meio do lote para de gravar e não devolve o job', async () => {
    const { owner, auth } = await setupOwner();
    const jobId = await staged(auth, SERVICES, serviceFile(5));
    const original = DataExchangeRepository.prototype.runTransaction;
    let calls = 0;
    jest.spyOn(DataExchangeRepository.prototype, 'runTransaction').mockImplementation(async function (
      this: DataExchangeRepository,
      ...args: Parameters<typeof original>
    ) {
      calls += 1;
      // Outra chamada renova o sinal de vida antes da transação da terceira linha.
      if (calls === 3) {
        await prisma.accountingDataExchangeJob.update({ where: { id: jobId }, data: { updatedAt: new Date(Date.now() + 1000) } });
      }
      return original.apply(this, args) as never;
    });

    expect((await commit(auth, jobId)).body.code).toBe('JOB_BUSY');
    expect(await liveData(owner.id, 'services')).toHaveLength(2);
    expect(await jobOf(jobId)).toMatchObject({ status: 'COMMITTING', committedRows: 2 });
  });

  it('dois commits ao mesmo tempo não duplicam', async () => {
    const { owner, auth } = await setupOwner();
    const jobId = await staged(auth, SERVICES, serviceFile(40));
    const [a, b] = await Promise.all([commit(auth, jobId), commit(auth, jobId)]);
    expect([a.status, b.status].filter((s) => s === 200).length).toBeGreaterThanOrEqual(1);
    expect([a.status, b.status].every((s) => s === 200 || s === 409)).toBe(true);
    expect(await liveData(owner.id, 'services')).toHaveLength(40);
  });

  it('FAILED ou UNDONE: 409 INVALID_STATE; mais de 30 dias ou linha já limpa: 409 PREVIEW_EXPIRED; nada é gravado', async () => {
    const { owner, auth } = await setupOwner();
    const jobId = await staged(auth, SERVICES, serviceFile(2));
    const set = (data: object) => prisma.accountingDataExchangeJob.update({ where: { id: jobId }, data });

    for (const status of ['FAILED', 'UNDONE']) {
      await set({ status });
      expect((await commit(auth, jobId)).body).toMatchObject({ code: 'INVALID_STATE', details: { status } });
    }
    await set({ status: 'VALIDATED', createdAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) });
    expect((await commit(auth, jobId)).body.code).toBe('PREVIEW_EXPIRED');

    await set({ createdAt: new Date() });
    await prisma.accountingDataExchangeRow.updateMany({ where: { jobId }, data: { rawJson: '', normalizedJson: null } });
    expect((await commit(auth, jobId)).body.code).toBe('PREVIEW_EXPIRED');
    expect(await liveData(owner.id, 'services')).toHaveLength(0);
    expect((await jobOf(jobId)).status).toBe('VALIDATED');
  });
});

describe('não funcional', () => {
  it('um lote de 500 clientes com 5.000 já gravados: até 30 s', async () => {
    const { owner, auth } = await setupOwner();
    const dynamicTableId = await tableId(owner.id, 'customers');
    await prisma.dynamicTableData.createMany({
      data: Array.from({ length: 5000 }, (_, i) => ({ dynamicTableId, data: { name: `Antigo ${i}`, email: `a${i}@x.com` } })),
    });
    const lines = Array.from({ length: 500 }, (_, i) => `Novo ${i};n${i}@x.com;11987654321`);
    const jobId = await staged(auth, CUSTOMERS, csv('nome;email;telefone', ...lines));

    const started = Date.now();
    const res = await commit(auth, jobId);
    const elapsed = Date.now() - started;
    process.stdout.write(`MEDICAO commit 500x5000: ${elapsed} ms\n`);

    expect(res.body.data).toMatchObject({ status: 'COMMITTED', committedRows: 500 });
    expect(elapsed).toBeLessThanOrEqual(30000);
  }, 180000);
});
