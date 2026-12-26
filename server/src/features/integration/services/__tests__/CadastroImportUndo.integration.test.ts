/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-17 e IP-19 (`undone`), pela pilha real. Critério 13, o que está em uso ou foi editado
 * depois fica e sai listado, repetição, queda no meio, importação pela metade e lotes.
 *
 * Run: npx jest src/features/integration/services/__tests__/CadastroImportUndo --selectProjects integration --runInBand
 */
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb, seedUnit, seedDynamicTable, seedDynamicTableData } from '@test/helpers';
import { getFactory } from '@/lib/factory';
import { DataExchangeRepository } from '@/features/accounting/repositories/DataExchangeRepository';
import request from 'supertest';
import { app, commit, csv, jobUrl, liveData, rowsOf, setupOwner, staged, tableId, upload, UNIT } from './cadastroImportFixtures';

const undo = (auth: Record<string, string>, jobId: string) => request(app).post(jobUrl(jobId, '/undo')).set(auth);

const CUSTOMERS = 'IMPORT_CUSTOMERS';
const PRODUCTS = 'IMPORT_PRODUCTS';
const SERVICES = 'IMPORT_SERVICES';
const FILIAL = 'cimpunit00000000000000002';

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

const dt = () => getFactory().getDynamicTableService();
const jobOf = (id: string) => prisma.accountingDataExchangeJob.findUniqueOrThrow({ where: { id } });
const serviceFile = (n: number) =>
  csv('nome;categoria;preco;duracao_min', ...Array.from({ length: n }, (_, i) => `Servico ${i};Cabelo;10,00;30`));

async function imported(auth: Record<string, string>, kind: string, file: Buffer) {
  const jobId = await staged(auth, kind, file);
  const res = await commit(auth, jobId);
  expect(res.body.data.failedRows).toBe(0);
  return jobId;
}

const reasons = async (auth: Record<string, string>, jobId: string) =>
  (await rowsOf(auth, jobId)).map((r) => [r.status, r.errors[0]?.code ?? null]);

describe('desfazer atualização (critério 13)', () => {
  it('volta o que não foi editado depois, inclusive campo que não existia; o editado fica como está', async () => {
    const { owner, user, auth } = await setupOwner();
    const customers = await tableId(owner.id, 'customers');
    for (const email of ['a@x.com', 'b@x.com']) {
      await dt().createTableData(user, customers, { data: { name: email, email } } as never);
    }
    const jobId = await imported(auth, CUSTOMERS, csv(
      'nome;email;telefone', 'Novo A;a@x.com;11911111111', 'Novo B;b@x.com;11922222222',
    ));
    const [, b] = await liveData(owner.id, 'customers');
    await dt().updateTableData(user, b.id, { data: { name: 'Editado na tela' } } as never);

    const res = await undo(auth, jobId);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'UNDONE', undoneRows: 1, keptRows: 1, remaining: 0 });
    const [first, second] = await liveData(owner.id, 'customers');
    expect(first.data).toMatchObject({ name: 'a@x.com' });
    expect(first.data.phone ?? null).toBeNull();
    expect(second.data).toMatchObject({ name: 'Editado na tela', phone: '(11) 92222-2222' });
    expect(await reasons(auth, jobId)).toEqual([['UNDONE', null], ['KEPT', 'EDITED_AFTER']]);

    // Repetir devolve o mesmo resultado.
    expect((await undo(auth, jobId)).body.data).toMatchObject({ status: 'UNDONE', undoneRows: 1, keptRows: 1 });
    expect((await liveData(owner.id, 'customers'))[0].version).toBe(first.version);
    const [event] = await prisma.auditEvent.findMany({ where: { eventType: 'cadastro_import.undone' } });
    expect(event.payload).not.toMatch(/a@x|Editado|9222/);
    expect(JSON.parse(event.payload as string)).toMatchObject({ jobId, undoneRows: '1', keptRows: '1' });
  });

  it('preço atualizado volta; se o preço foi editado depois, a linha inteira fica', async () => {
    const { owner, user, auth } = await setupOwner();
    const products = await tableId(owner.id, 'products');
    for (const sku of ['A', 'B']) {
      await dt().createTableData(user, products, { data: { name: sku, sku, usageType: 'Sale' } } as never);
    }
    const priceRows = () => liveData(owner.id, 'productUnits');
    const priceOf = async (sku: string) => {
      const product = (await liveData(owner.id, 'products')).find((p) => p.data.sku === sku)!;
      return (await priceRows()).find((r) => r.data.productId === product.id)!;
    };
    for (const sku of ['A', 'B']) {
      await dt().updateTableData(user, (await priceOf(sku)).id, { data: { salePrice: 5 } } as never);
    }
    const jobId = await imported(auth, PRODUCTS, csv('nome;sku;preco_venda', 'A novo;A;9,00', 'B novo;B;9,00'));
    await dt().updateTableData(user, (await priceOf('B')).id, { data: { salePrice: 11 } } as never);

    expect((await undo(auth, jobId)).body.data).toMatchObject({ undoneRows: 1, keptRows: 1 });
    expect((await priceOf('A')).data.salePrice).toBe(5);
    expect((await priceOf('B')).data.salePrice).toBe(11);
    expect((await liveData(owner.id, 'products')).map((p) => p.data.name)).toEqual(['A', 'B novo']);
  });
});

describe('desfazer criação', () => {
  it('apaga o que ninguém usa; título a receber e relação de outra tabela seguram com IN_USE', async () => {
    const { owner, auth } = await setupOwner();
    const jobId = await imported(auth, CUSTOMERS, csv('nome;email', 'Livre;l@x.com', 'Deve;d@x.com', 'Agendado;g@x.com'));
    const [, owing, booked] = await liveData(owner.id, 'customers');
    const counterparty = await prisma.counterparty.create({
      data: { userId: owner.id, unitId: UNIT, type: 'CUSTOMER', name: 'Deve', nameNormalized: 'deve' },
    });
    const revenue = await prisma.account.create({
      data: { userId: owner.id, unitId: UNIT, code: '3.1', name: 'Receita', nature: 'Revenue' },
    });
    await prisma.receivable.create({
      data: {
        userId: owner.id, unitId: UNIT, customerRef: owing.id, customerName: 'Deve', counterpartyId: counterparty.id,
        description: 'título', amountCents: 100n, issueDate: new Date(), dueDate: new Date(), revenueAccountId: revenue.id, status: 'OPEN',
      },
    });
    const agenda = await seedDynamicTable({
      userId: owner.id, name: 'Agenda', internalName: 'agendaTeste', category: 'operations',
      schema: { fields: [{ name: 'customerId', label: 'Cliente', type: 'relation', relation: { targetTable: await tableId(owner.id, 'customers') } }] },
    });
    await seedDynamicTableData({ dynamicTableId: agenda.id, data: { customerId: booked.id } });

    const res = await undo(auth, jobId);
    expect(res.body.data).toMatchObject({ status: 'UNDONE', undoneRows: 1, keptRows: 2 });
    expect((await liveData(owner.id, 'customers')).map((c) => c.data.name)).toEqual(['Deve', 'Agendado']);
    expect(await reasons(auth, jobId)).toEqual([['UNDONE', null], ['KEPT', 'IN_USE'], ['KEPT', 'IN_USE']]);
    // O motivo diz qual tabela segura, em português.
    const last = await prisma.accountingDataExchangeRow.findFirstOrThrow({ where: { jobId }, orderBy: { rowNumber: 'desc' } });
    expect(last.errorMessage).toContain('O cadastro está em uso em \\"Agenda\\": foi mantido.');
  });

  it('produto: apaga com a linha de estoque; com saldo ou com preço posto depois em outra unidade, fica', async () => {
    const { owner, user, auth } = await setupOwner();
    await seedUnit({ userId: owner.id, id: FILIAL, name: 'Filial' });
    const jobId = await imported(auth, PRODUCTS, csv('nome;sku;preco_venda', 'Livre;L;1,00', 'Saldo;S;1,00', 'Filial;F;1,00'));
    const [, withStock, priced] = await liveData(owner.id, 'products');
    const stock = await liveData(owner.id, 'productUnits');
    const rowOf = (productId: string, unitId: string) => stock.find((r) => r.data.productId === productId && r.data.unitId === unitId)!;
    await prisma.dynamicTableData.update({
      where: { id: rowOf(withStock.id, FILIAL).id },
      data: { data: { ...rowOf(withStock.id, FILIAL).data, stock: 3 } as never },
    });
    await dt().updateTableData(user, rowOf(priced.id, FILIAL).id, { data: { salePrice: 7 } } as never);

    expect((await undo(auth, jobId)).body.data).toMatchObject({ undoneRows: 1, keptRows: 2 });
    expect((await liveData(owner.id, 'products')).map((p) => p.data.name)).toEqual(['Saldo', 'Filial']);
    expect(await liveData(owner.id, 'productUnits')).toHaveLength(4);
    expect(await reasons(auth, jobId)).toEqual([['UNDONE', null], ['KEPT', 'IN_USE'], ['KEPT', 'EDITED_AFTER']]);
  });

  it('criado e depois editado fica; outra importação que atualizou depois também', async () => {
    const { owner, auth } = await setupOwner();
    const first = await imported(auth, SERVICES, csv('codigo;nome;categoria;preco;duracao_min', 'S1;Corte;Cabelo;10,00;30'));
    await imported(auth, SERVICES, csv('codigo;nome;categoria;preco;duracao_min', 'S1;Corte;Cabelo;12,00;30'));
    expect((await undo(auth, first)).body.data).toMatchObject({ undoneRows: 0, keptRows: 1 });
    expect((await liveData(owner.id, 'services'))[0].data.price).toBe(12);
  });

  it('reenviar o arquivo depois de desfazer: o serviço mantido é achado pelo código, não duplicado', async () => {
    const { owner, user, auth } = await setupOwner();
    const file = csv('codigo;nome;categoria;preco;duracao_min', 'S1;Corte;Cabelo;10,00;30', 'S2;Escova;Cabelo;20,00;30');
    const first = await imported(auth, SERVICES, file);
    const [kept] = await liveData(owner.id, 'services');
    await dt().updateTableData(user, kept.id, { data: { price: 15 } } as never);
    expect((await undo(auth, first)).body.data).toMatchObject({ undoneRows: 1, keptRows: 1 });

    const again = await upload(auth, SERVICES, file);
    expect(again.body.data.job).toMatchObject({ validRows: 2, toCreate: 1, toUpdate: 1 });
    await commit(auth, again.body.data.job.id);
    const services = await liveData(owner.id, 'services');
    expect(services.map((s) => s.data.name).sort()).toEqual(['Corte', 'Escova']);
    expect(services.find((s) => s.data.name === 'Corte')!.id).toBe(kept.id);
  });
});

describe('estados, queda e lotes', () => {
  it('queda entre apagar e marcar: o job não fica preso e repetir marca o que já saiu', async () => {
    const { owner, auth } = await setupOwner();
    const jobId = await imported(auth, SERVICES, serviceFile(3));
    const original = DataExchangeRepository.prototype.updateRow;
    let calls = 0;
    jest.spyOn(DataExchangeRepository.prototype, 'updateRow').mockImplementation(async function (
      this: DataExchangeRepository,
      ...args: Parameters<typeof original>
    ) {
      calls += 1;
      if (calls === 2) throw new Error('queda');
      return original.apply(this, args);
    });

    expect((await undo(auth, jobId)).status).toBe(500);
    expect((await jobOf(jobId)).status).toBe('PARTIAL');
    expect(await liveData(owner.id, 'services')).toHaveLength(1);
    expect((await undo(auth, jobId)).body.data).toMatchObject({ status: 'UNDONE', undoneRows: 3, keptRows: 0 });
    expect(await liveData(owner.id, 'services')).toHaveLength(0);
  });

  it('importação pela metade: o que faltava vira SKIPPED e não volta a ser gravado; o arquivo pode ser reenviado', async () => {
    const { owner, auth } = await setupOwner();
    const file = serviceFile(502);
    const jobId = await staged(auth, SERVICES, file);
    expect((await commit(auth, jobId)).body.data.remaining).toBe(2);

    expect((await undo(auth, jobId)).body.data).toMatchObject({ status: 'UNDONE', undoneRows: 500, remaining: 0 });
    expect(await liveData(owner.id, 'services')).toHaveLength(0);
    expect(await prisma.accountingDataExchangeRow.count({ where: { jobId, status: 'SKIPPED' } })).toBe(2);
    expect((await commit(auth, jobId)).body.code).toBe('INVALID_STATE');
    expect((await upload(auth, SERVICES, file)).status).toBe(201);
  }, 300000);

  it('501 gravadas: a primeira chamada devolve remaining 1 e PARTIAL; a segunda termina', async () => {
    const { owner, auth } = await setupOwner();
    const jobId = await staged(auth, SERVICES, serviceFile(501));
    await commit(auth, jobId);
    await commit(auth, jobId);

    expect((await undo(auth, jobId)).body.data).toMatchObject({ status: 'PARTIAL', undoneRows: 500, remaining: 1 });
    expect((await undo(auth, jobId)).body.data).toMatchObject({ status: 'UNDONE', undoneRows: 501, remaining: 0 });
    expect(await liveData(owner.id, 'services')).toHaveLength(0);
  }, 300000);

  it('prévia nunca confirmada: descartada, nada entra, não dá mais para confirmar e o mesmo arquivo volta a ser aceito', async () => {
    const { owner, auth } = await setupOwner();
    const file = csv('nome;email', 'Ana;a@x.com', 'Sem e-mail valido;nao-e-email');
    const jobId = await staged(auth, CUSTOMERS, file);

    const res = await undo(auth, jobId);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'UNDONE', committedRows: 0, undoneRows: 0, keptRows: 0, remaining: 0 });
    expect(await liveData(owner.id, 'customers')).toHaveLength(0);
    expect((await commit(auth, jobId)).body.code).toBe('INVALID_STATE');
    expect((await upload(auth, CUSTOMERS, file)).status).toBe(201);
  });

  it('durante COMMITTING: 409 JOB_BUSY; FAILED: 409 INVALID_STATE', async () => {
    const { auth } = await setupOwner();
    const jobId = await imported(auth, SERVICES, serviceFile(1));
    await prisma.accountingDataExchangeJob.update({ where: { id: jobId }, data: { status: 'COMMITTING' } });
    expect((await undo(auth, jobId)).body.code).toBe('JOB_BUSY');
    await prisma.accountingDataExchangeJob.update({ where: { id: jobId }, data: { status: 'FAILED' } });
    expect((await undo(auth, jobId)).body.code).toBe('INVALID_STATE');
  });
});
