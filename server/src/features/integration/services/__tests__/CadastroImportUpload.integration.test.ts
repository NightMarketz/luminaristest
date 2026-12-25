/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-8, IP-13, IP-14 (leitura) e IP-19 (`uploaded`), pela pilha real. Critérios 2 (409), 6
 * (prévia), 10, 11, 14, 15, 16, 17 e o tempo de 5.000 linhas.
 *
 * Run: npx jest src/features/integration/services/__tests__/CadastroImportUpload --selectProjects integration --runInBand
 */
import fs from 'node:fs';
import request from 'supertest';
import path from 'node:path';
import prisma from '@/lib/prisma';
import { ATTACHMENTS_DIR } from '@/config/env';
import { pushTestSchema, resetDb, disconnectDb, seedUnit, authHeader } from '@test/helpers';
import * as storage from '@/lib/attachmentStorage';
import { getFactory } from '@/lib/factory';
import { serializeTable } from '@/lib/spreadsheet';
import { app, csv, liveData, rowsOf, setupOwner, tableId, upload, UNIT } from './cadastroImportFixtures';

const CUSTOMERS = 'IMPORT_CUSTOMERS';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const THREE = csv(
  'nome;cpf_cnpj;email;telefone',
  'José;529.982.247-25;jose@x.com;11987654321',
  'Ana;111.444.777-35;ana@x.com;',
  'Bia;;bia@x.com;',
);

const jobs = () => prisma.accountingDataExchangeJob.findMany({ orderBy: { createdAt: 'asc' } });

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

/** Arquivos guardados para o dono, qualquer que seja o job. */
function storedFiles(ownerId: string): string[] {
  const dir = path.join(ATTACHMENTS_DIR, ownerId);
  if (!fs.existsSync(dir)) return [];
  return (fs.readdirSync(dir, { recursive: true }) as string[]).filter((f) => fs.statSync(path.join(dir, f)).isFile());
}

describe('envio e prévia', () => {
  it('guarda job VALIDATED, linhas, arquivo e auditoria sem dado pessoal; não grava cadastro', async () => {
    const { owner, auth } = await setupOwner();
    const res = await upload(auth, CUSTOMERS, THREE, { filename: 'clientes da Ana.csv' });

    expect(res.status).toBe(201);
    expect(res.body.data.job).toMatchObject({
      kind: CUSTOMERS, status: 'VALIDATED', totalRows: 3, validRows: 3, invalidRows: 0, toCreate: 3, toUpdate: 0,
      committedRows: 0, remaining: 3, originalName: 'clientes da Ana.csv',
    });
    expect(res.body.data.warnings).toEqual([]);
    expect(await liveData(owner.id, 'customers')).toHaveLength(0);

    const [job] = await jobs();
    expect(job.storageKey).not.toContain('Ana');
    expect(await storage.fileExists(job.storageKey!)).toBe(true);
    expect(storedFiles(owner.id)).toHaveLength(1);
    const [event] = await prisma.auditEvent.findMany({ where: { eventType: 'cadastro_import.uploaded' } });
    expect(event.payload).not.toMatch(/José|Ana|bia@x|529|98765|clientes/);
    expect(JSON.parse(event.payload as string)).toMatchObject({ jobId: job.id, totalRows: '3', validRows: '3' });
  });

  it('prévia de produtos: repetido no arquivo e preço inválido saem com linha, campo e mensagem; uso nasce venda', async () => {
    const { auth } = await setupOwner();
    const res = await upload(auth, 'IMPORT_PRODUCTS', csv(
      'nome;sku;preco_venda;cor', 'A;S1;10,00;azul', 'B;S2;abc;', 'C;S1;5,00;', 'D;;7,00;', 'E;S5;;',
    ));
    expect(res.body.data.job).toMatchObject({ totalRows: 5, validRows: 3, invalidRows: 2, toCreate: 3 });
    expect(res.body.data.warnings).toEqual([expect.objectContaining({ code: 'UNKNOWN_COLUMN' })]);
    const rows = await rowsOf(auth, res.body.data.job.id);
    expect(rows.filter((r) => r.status === 'INVALID').map((r) => [r.rowNumber, r.errors[0].field])).toEqual([
      [3, 'preco_venda'],
      [4, 'sku'],
    ]);
    const stored = await prisma.accountingDataExchangeRow.findFirstOrThrow({ where: { rowNumber: 2 } });
    expect(JSON.parse(stored.normalizedJson!)).toMatchObject({ data: { usageType: 'Sale' }, unitData: { salePrice: 10 } });
  });

  it('serviços sem categoria ou duracao_min são inválidas; unidade inexistente é inválida e vazia vale a da sessão', async () => {
    const { auth } = await setupOwner();
    const services = await upload(auth, 'IMPORT_SERVICES', csv(
      'nome;categoria;preco;duracao_min', 'Corte;;80,00;45', 'Escova;Cabelo;50,00;',
    ));
    const errors = (await rowsOf(auth, services.body.data.job.id)).map((r) => r.errors.map((e) => e.field));
    expect(errors).toEqual([['categoria'], ['duracao_min']]);

    const customers = await upload(auth, CUSTOMERS, csv('nome;unidade', 'Caio;Filial 9', 'Duda;'));
    const rows = await rowsOf(auth, customers.body.data.job.id);
    expect(rows.map((r) => r.status)).toEqual(['INVALID', 'VALID']);
    expect(rows[0].errors[0]).toMatchObject({ field: 'unidade', code: 'UNIT_NOT_FOUND' });
    const stored = await prisma.accountingDataExchangeRow.findFirstOrThrow({ where: { jobId: customers.body.data.job.id, rowNumber: 3 } });
    expect(JSON.parse(stored.normalizedJson!).data.mainUnitId).toBe(UNIT);
  });

  it('cadastro que já existe vira UPDATE, ou SKIP em CREATE_ONLY', async () => {
    const { owner, user, auth } = await setupOwner();
    await getFactory().getDynamicTableService().createTableData(user, await tableId(owner.id, 'customers'), {
      data: { name: 'José', taxId: '529.982.247-25' },
    } as never);
    const update = await upload(auth, CUSTOMERS, csv('nome;cpf_cnpj', 'José;52998224725'));
    expect(update.body.data.job).toMatchObject({ toUpdate: 1, toCreate: 0 });
    const skip = await upload(auth, CUSTOMERS, csv('nome;cpf_cnpj', 'José;52998224725'), { mode: 'CREATE_ONLY' });
    expect(skip.body.data.job).toMatchObject({ toSkip: 1, toUpdate: 0, validRows: 1 });
  });

  it('cadastro apagado ou de outro dono não casa, nem pelo CPF nem pelo código da planilha', async () => {
    const { owner, user, auth } = await setupOwner();
    const customers = await prisma.dynamicTable.findUniqueOrThrow({ where: { id: await tableId(owner.id, 'customers') } });
    const service = getFactory().getDynamicTableService();
    const jose = await service.createTableData(user, customers.id, { data: { name: 'José', taxId: '529.982.247-25' } } as never);
    const first = await upload(auth, CUSTOMERS, csv('codigo;nome', 'C-1;José'));
    await prisma.accountingDataExchangeRow.updateMany({
      where: { jobId: first.body.data.job.id }, data: { status: 'COMMITTED', targetId: jose.id },
    });
    const other = await prisma.user.create({ data: { username: 'outra', email: 'outra@test.co', name: 'o', password: 'x' } });
    const { name, internalName, category, schema } = customers;
    await prisma.dynamicTable.create({
      data: { userId: other.id, name, internalName, category, schema: schema as never, dataEntries: { create: { data: { name: 'Ana', taxId: '111.444.777-35' } } } },
    });
    const lines = ['C-1;José S.;', ';José;529.982.247-25', ';Ana;111.444.777-35'];
    const actions = async (mark: string) => {
      const res = await upload(auth, CUSTOMERS, csv('codigo;nome;cpf_cnpj', ...lines, `;${mark};`));
      return (await rowsOf(auth, res.body.data.job.id)).slice(0, 3).map((r) => r.action ?? r.status);
    };
    // Vivo, o José é achado pelos dois caminhos (a 2ª linha repete o mesmo cadastro); a Ana é de outra conta.
    expect(await actions('antes')).toEqual(['UPDATE', 'INVALID', 'CREATE']);
    await service.deleteTableData(user, jose.id);
    expect(await actions('depois')).toEqual(['CREATE', 'CREATE', 'CREATE']);
  });

  it('a linha de exemplo do modelo, enviada como veio, sai INVALID', async () => {
    const { auth } = await setupOwner();
    const res = await upload(auth, 'IMPORT_SERVICES', csv(
      'codigo;nome*;categoria*;preco*;duracao_min*;ativo', 'A-001;Corte feminino;Cabelo;80,00;45;sim', 'B-2;Barba;Cabelo;30,00;20;sim',
    ));
    const rows = await rowsOf(auth, res.body.data.job.id);
    expect(rows.map((r) => r.status)).toEqual(['INVALID', 'VALID']);
    expect(rows[0].errors).toEqual([expect.objectContaining({ code: 'EXAMPLE_ROW' })]);
  });
});

describe('modelo e arquivo de erros (IP-7, IP-15)', () => {
  it('baixa o modelo e o arquivo de erros do job; outro dono não baixa', async () => {
    const { auth } = await setupOwner();
    const template = await request(app).get(`/api/cadastro-imports/${UNIT}/templates/IMPORT_CUSTOMERS`).query({ format: 'csv' }).set(auth);
    expect(template.status).toBe(200);
    expect(template.headers['content-disposition']).toBe('attachment; filename="modelo-clientes.csv"');
    expect(template.text).toContain('nome*;cpf_cnpj');
    expect((await request(app).get(`/api/cadastro-imports/${UNIT}/templates/OUTRO`).set(auth)).status).toBe(400);

    const res = await upload(auth, CUSTOMERS, csv('nome;email', 'Ana;ana@x.com', 'Bia;nada'));
    const path = `/api/cadastro-imports/${UNIT}/jobs/${res.body.data.job.id}/errors`;
    const errors = await request(app).get(path).query({ format: 'csv' }).set(auth);
    expect(errors.status).toBe(200);
    expect(errors.text).toContain('3;email;');
    expect(errors.text).toContain(';Bia;nada');
    expect(errors.text).not.toContain('ana@x.com');

    const other = await prisma.user.create({ data: { username: 'outra', email: 'outra@test.co', name: 'o', password: 'x' } });
    await seedUnit({ userId: other.id, id: 'unit-alheia' });
    const otherAuth = authHeader({ id: other.id, username: other.username });
    expect((await request(app).get(path.replace(UNIT, 'unit-alheia')).set(otherAuth)).status).toBe(404);
  });

  it.each(['csv', 'xlsx'] as const)('arquivo de erros em %s reenviado sem corrigir: preço numérico com 3 casas continua recusado', async (format) => {
    const { auth } = await setupOwner();
    const sheet = await serializeTable({
      headers: ['nome', 'categoria', 'preco', 'duracao_min'],
      rows: [['Corte', 'Cabelo', 12.345, 45], ['', 'Cabelo', 49.9, 30]],
    }, 'xlsx');
    const xlsx = { filename: 'servicos.xlsx', contentType: XLSX_MIME };
    const first = await upload(auth, 'IMPORT_SERVICES', sheet, xlsx);
    expect(first.body).toMatchObject({ data: { job: { validRows: 0, invalidRows: 2 } } });

    const errors = await request(app)
      .get(`/api/cadastro-imports/${UNIT}/jobs/${first.body.data.job.id}/errors`)
      .query({ format }).set(auth).buffer(true)
      .parse((res, done) => {
        const parts: Buffer[] = [];
        res.on('data', (part: Buffer) => parts.push(part));
        res.on('end', () => done(null, Buffer.concat(parts)));
      });
    // Como texto, `12.345` voltaria como milhar: R$ 12.345,00 no lugar de R$ 12,35.
    const again = await upload(auth, 'IMPORT_SERVICES', errors.body as Buffer, format === 'xlsx' ? xlsx : {});
    expect(again.body.data.job).toMatchObject({ validRows: 0, invalidRows: 2 });
    const rows = await rowsOf(auth, again.body.data.job.id);
    expect(rows.map((r) => r.errors.map((e: { field: string }) => e.field))).toEqual([['preco'], ['nome']]);
  });
});

describe('como o navegador manda o arquivo', () => {
  const EXCEL = 'application/vnd.ms-excel';

  it('CSV com o tipo do Excel (Windows com Office) entra como CSV', async () => {
    const { auth } = await setupOwner();
    const res = await upload(auth, CUSTOMERS, THREE, { contentType: EXCEL });
    expect(res.status).toBe(201);
    expect(res.body.data.job).toMatchObject({ totalRows: 3, validRows: 3 });
  });

  it('planilha .xls antiga continua recusada, com a frase do cadastro', async () => {
    const { auth } = await setupOwner();
    const xls = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    const res = await upload(auth, CUSTOMERS, xls, { filename: 'velha.xls', contentType: EXCEL });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('Envie um arquivo CSV ou XLSX.');
    expect(await jobs()).toHaveLength(0);
  });

  it('nome do arquivo com acento volta com acento', async () => {
    const { auth } = await setupOwner();
    const res = await upload(auth, CUSTOMERS, THREE, { filename: 'preços março.csv' });
    expect(res.body.data.job.originalName).toBe('preços março.csv');
  });
});

describe('o mesmo arquivo de novo (IP-13)', () => {
  it('só bloqueia depois de gravado, inteiro ou pela metade; force passa; desfeito não bloqueia', async () => {
    const { auth } = await setupOwner();
    const first = await upload(auth, CUSTOMERS, THREE);
    const id = first.body.data.job.id as string;
    expect((await upload(auth, CUSTOMERS, THREE)).status).toBe(201); // só prévia: nada foi gravado ainda

    await prisma.accountingDataExchangeJob.update({ where: { id }, data: { committedRows: 1 } });
    const blocked = await upload(auth, CUSTOMERS, THREE);
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({ code: 'FILE_ALREADY_IMPORTED', details: { previousJobId: id, remaining: 3 } });
    expect((await upload(auth, CUSTOMERS, THREE, { force: 'true' })).status).toBe(201);
    expect((await upload(auth, CUSTOMERS, THREE, { force: 'false' })).status).toBe(409);

    await prisma.accountingDataExchangeJob.update({ where: { id }, data: { status: 'UNDONE' } });
    expect((await upload(auth, CUSTOMERS, THREE)).status).toBe(201);
  });
});

describe('o que recusa o arquivo inteiro', () => {
  it('5.001 linhas, só o cabeçalho, sem a coluna obrigatória ou extensão errada: 400, sem job e sem arquivo', async () => {
    const { owner, auth } = await setupOwner();
    const tooMany = await upload(auth, CUSTOMERS, csv('nome', ...Array.from({ length: 5001 }, (_, i) => `C ${i}`)));
    expect(tooMany.status).toBe(400);
    expect(tooMany.body).toMatchObject({ code: 'IMPORT_TOO_MANY_ROWS', details: { rows: 5001, max: 5000 } });
    for (const file of [csv('nome'), csv('email', 'a@x.com')]) {
      expect((await upload(auth, CUSTOMERS, file)).status).toBe(400);
    }
    expect((await upload(auth, CUSTOMERS, THREE, { filename: 'clientes.pdf' })).status).toBe(400);
    expect(await jobs()).toHaveLength(0);
    expect(storedFiles(owner.id)).toEqual([]);
  });

  it('módulo não instalado: 400 que diz qual; tabela de sistema (sem gravação): 403 sem ler o arquivo', async () => {
    const { owner, auth } = await setupOwner('dona', ['units', 'customers']);
    const missing = await upload(auth, 'IMPORT_SERVICES', csv('nome', 'X'));
    expect(missing.status).toBe(400);
    expect(JSON.stringify(missing.body)).toContain('serviços');

    const table = await prisma.dynamicTable.findFirstOrThrow({ where: { userId: owner.id, internalName: 'customers' } });
    const schema = table.schema as { ui?: Record<string, unknown> };
    await prisma.dynamicTable.update({
      where: { id: table.id },
      data: { schema: { ...schema, ui: { ...schema.ui, presentation: 'system' } } as never },
    });
    const forbidden = await upload(auth, CUSTOMERS, Buffer.from('lixo'), { filename: 'x.pdf' });
    expect(forbidden.status).toBe(403);
    expect(await jobs()).toHaveLength(0);
  });

  it('unidade de outro dono: 404', async () => {
    const { auth } = await setupOwner();
    const other = await prisma.user.create({ data: { username: 'outra', email: 'outra@test.co', name: 'o', password: 'x' } });
    await seedUnit({ userId: other.id, id: 'unit-alheia' });
    expect((await upload(auth, CUSTOMERS, THREE, { unitId: 'unit-alheia' })).status).toBe(404);
    expect(await jobs()).toHaveLength(0);
  });

  it('falha ao gravar as linhas apaga o arquivo e não deixa job', async () => {
    const { owner, auth } = await setupOwner();
    const { DataExchangeRepository } = await import('@/features/accounting/repositories/DataExchangeRepository');
    jest.spyOn(DataExchangeRepository.prototype, 'createRows').mockRejectedValueOnce(new Error('disco cheio'));
    expect((await upload(auth, CUSTOMERS, THREE)).status).toBe(500);
    expect(await jobs()).toHaveLength(0);
    expect(storedFiles(owner.id)).toEqual([]);
  });
});

describe('não funcional', () => {
  it('5.000 linhas de clientes contra 5.000 cadastros: até 15 s', async () => {
    const { owner, auth } = await setupOwner();
    const dynamicTableId = await tableId(owner.id, 'customers');
    await prisma.dynamicTableData.createMany({
      data: Array.from({ length: 5000 }, (_, i) => ({
        dynamicTableId, data: { name: `Cliente ${i}`, email: `c${i}@x.com` },
      })),
    });
    const file = csv('nome;email;telefone', ...Array.from({ length: 5000 }, (_, i) => `Cliente ${i};c${i}@x.com;11987654321`));

    const started = Date.now();
    const res = await upload(auth, CUSTOMERS, file);
    const elapsed = Date.now() - started;
    process.stdout.write(`MEDICAO envio 5000x5000: ${elapsed} ms\n`);

    expect(res.status).toBe(201);
    expect(res.body.data.job).toMatchObject({ totalRows: 5000, toUpdate: 5000 });
    expect(elapsed).toBeLessThanOrEqual(15000);
  }, 120000);
});
