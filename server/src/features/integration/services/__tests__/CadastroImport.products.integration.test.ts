/**
 * BE-INCR-CADASTRO-PRODUTO CP-26 — código de barras, unidade de medida, estoque mínimo e ativo na planilha de produtos,
 * pela pilha real. Critério 34, mais a corrida com a tela e o desfazer.
 *
 * Run: npx jest src/features/integration/services/__tests__/CadastroImport.products --selectProjects integration --runInBand
 */
import ExcelJS from 'exceljs';
import request from 'supertest';
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb, seedUnit } from '@test/helpers';
import { getFactory } from '@/lib/factory';
import { app, commit, csv, jobUrl, liveData, rowsOf, setupOwner, staged, tableId, UNIT } from './cadastroImportFixtures';

const PRODUCTS = 'IMPORT_PRODUCTS';
const FILIAL = 'cimpunit00000000000000002';
const HEAD = 'nome;sku;codigo_barras;unidade_medida;estoque_minimo;ativo;preco_venda;unidade';
const errorsOf = (row: { errors: Array<{ field: string; code: string }> }) => row.errors.map((e) => `${e.field}:${e.code}`);

beforeAll(() => {
  pushTestSchema();
}, 120000);
afterEach(async () => {
  await resetDb();
});
afterAll(async () => {
  await disconnectDb();
});

const products = () => getFactory().getDynamicTableService();
const undo = (auth: Record<string, string>, jobId: string) => request(app).post(jobUrl(jobId, '/undo')).set(auth);
/** `productUnits` por nome do produto e unidade. */
async function perUnit(userId: string) {
  const names = new Map((await liveData(userId, 'products')).map((p) => [p.id, p.data.name]));
  return Object.fromEntries(
    (await liveData(userId, 'productUnits')).map((r) => [
      `${names.get(String(r.data.productId))}@${r.data.unitId === UNIT ? 'Matriz' : 'Filial'}`,
      [r.data.salePrice ?? null, r.data.reorderPoint ?? null],
    ]),
  );
}

it('critério 34: dígito errado é INVALID em codigo_barras; o produto "nao" nasce inativo, com mínimo na unidade da linha', async () => {
  const { owner, auth } = await setupOwner();
  await seedUnit({ userId: owner.id, id: FILIAL, name: 'Filial' });
  const jobId = await staged(auth, PRODUCTS, csv(
    HEAD,
    'Shampoo;SH;7891000315507;CX;4;;49,90;',
    'Errado;ER;7891000315508;UN;1;sim;;',
    'Parado;PA;;;7;nao;;Filial',
  ));
  expect((await rowsOf(auth, jobId)).map((r) => [r.status, ...errorsOf(r)])).toEqual([
    ['VALID'], ['INVALID', 'codigo_barras:INVALID_VALUE'], ['VALID'],
  ]);

  expect((await commit(auth, jobId)).body.data).toMatchObject({ status: 'PARTIAL', committedRows: 2, failedRows: 0 });
  const saved = await liveData(owner.id, 'products');
  expect(saved.map((p) => [p.data.name, p.data.barcode ?? null, p.data.unitOfMeasure, p.data.isActive])).toEqual([
    ['Shampoo', '7891000315507', 'CX', true],
    ['Parado', null, 'UN', false],
  ]);
  expect(await perUnit(owner.id)).toEqual({
    'Shampoo@Matriz': [49.9, 4], 'Shampoo@Filial': [null, null], 'Parado@Matriz': [null, null], 'Parado@Filial': [null, 7],
  });
}, 60000);

it('XLSX: código em célula numérica entra inteiro; o que perdeu o zero é completado com aviso', async () => {
  const { owner, auth } = await setupOwner();
  const book = new ExcelJS.Workbook();
  book.addWorksheet('p').addRows([['nome', 'codigo_barras', 'estoque_minimo'], ['A', 7891000315507, 2], ['B', 36000291452, 0]]);
  const file = Buffer.from(await book.xlsx.writeBuffer());
  const jobId = await staged(auth, PRODUCTS, file, { filename: 'p.xlsx' });
  expect((await rowsOf(auth, jobId)).map((r) => r.warnings.map((w) => w.code))).toEqual([[], ['BARCODE_PADDED']]);
  await commit(auth, jobId);
  expect((await liveData(owner.id, 'products')).map((p) => p.data.barcode)).toEqual(['7891000315507', '036000291452']);
}, 60000);

it('código de barras usado pela tela depois da prévia, ou produto em serviço ativo: só aquela linha falha, com a coluna', async () => {
  const { owner, user, auth } = await setupOwner();
  const productsTable = await tableId(owner.id, 'products');
  const used = await products().createTableData(user, productsTable, {
    data: { name: 'Do serviço', sku: 'DS', usageType: 'Both' },
  } as never);
  await products().createTableData(user, await tableId(owner.id, 'services'), {
    data: { name: 'Corte', category: 'Cabelo', price: 10, duration: 30, associatedProducts: [used.id] },
  } as never);
  const jobId = await staged(auth, PRODUCTS, csv('nome;sku;codigo_barras;ativo', 'A;S1;7891000315507;', 'Do serviço;DS;;nao', 'C;S3;;'));
  await products().createTableData(user, productsTable, {
    data: { name: 'Pela tela', usageType: 'Sale', barcode: '7891000315507' },
  } as never);

  expect((await commit(auth, jobId)).body.data).toMatchObject({ status: 'PARTIAL', committedRows: 1, failedRows: 2 });
  const rows = await rowsOf(auth, jobId);
  expect(rows.map((r) => [r.status, ...errorsOf(r)])).toEqual([
    ['FAILED', 'codigo_barras:DUPLICATE_VALUE'], ['FAILED', 'ativo:PRODUCT_IN_SERVICE'], ['COMMITTED'],
  ]);
}, 60000);

it('desfazer: preço, mínimo, código, unidade e ativo voltam ao que eram', async () => {
  const { owner, auth } = await setupOwner();
  await commit(auth, await staged(auth, PRODUCTS, csv(HEAD, 'A;S1;;UN;2;;10,00;')));
  const before = [await liveData(owner.id, 'products'), await perUnit(owner.id)] as const;

  const jobId = await staged(auth, PRODUCTS, csv(HEAD, 'A;S1;7891000315507;CX;9;nao;20,00;'));
  await commit(auth, jobId);
  expect(await perUnit(owner.id)).toEqual({ 'A@Matriz': [20, 9] });

  expect((await undo(auth, jobId)).body.data).toMatchObject({ status: 'UNDONE', undoneRows: 1, keptRows: 0 });
  const [product] = await liveData(owner.id, 'products');
  expect(product.data).toMatchObject({ unitOfMeasure: 'UN', isActive: true });
  expect(product.data.barcode ?? null).toBeNull();
  expect(product.id).toBe(before[0][0].id);
  expect(await perUnit(owner.id)).toEqual(before[1]);
}, 60000);

it('mínimo sem linha de estoque na unidade: a linha é recusada apontando estoque_minimo', async () => {
  const { owner, user, auth } = await setupOwner();
  await products().createTableData(user, await tableId(owner.id, 'products'), {
    data: { name: 'Antigo', sku: 'OLD', usageType: 'Sale' },
  } as never);
  await prisma.dynamicTableData.updateMany({
    where: { dynamicTableId: await tableId(owner.id, 'productUnits') },
    data: { deletedAt: new Date() },
  });
  const jobId = await staged(auth, PRODUCTS, csv('nome;sku;estoque_minimo', 'Antigo novo;OLD;3'));
  expect((await commit(auth, jobId)).body.data).toMatchObject({ status: 'PARTIAL', failedRows: 1, committedRows: 0 });
  expect((await rowsOf(auth, jobId))[0].errors[0]).toMatchObject({ field: 'estoque_minimo', code: 'PRICE_NOT_WRITTEN' });
  expect((await liveData(owner.id, 'products'))[0].data.name).toBe('Antigo');
}, 60000);
