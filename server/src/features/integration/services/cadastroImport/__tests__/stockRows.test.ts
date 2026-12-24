/** BE-INCR-ESTOQUE-COM-VALOR EV-25: regras de linha da planilha de estoque inicial. */
import { parseTypedTable, serializeTable } from '../../../../../lib/spreadsheet';
import { MAX_CENTS } from '../../../../accounting/public/money.types';
import { ValidatedRowSchema } from '../contracts';
import { buildExistingIndex, type ExistingRecord } from '../existingIndex';
import { applyOpeningRefusals, stockLineOf, totalCents, validateStockRows, type StockLine } from '../stockRows';

const produto = (id: string, sku: string, over: Record<string, unknown> = {}): ExistingRecord => ({ id, data: { name: `Nome ${id}`, sku, ...over } });
const RECORDS = [produto('p1', 'SH-300'), produto('p2', 'CR-200'), produto('p3', 'VELHO', { isActive: false }), produto('p4', 'IGUAL'), produto('p5', 'IGUAL'), produto('p6', 'A-7')];
const CODES = [{ externalCode: 'EXT-2', targetId: 'p2' }, { externalCode: 'A-7', targetId: 'p1' }, { externalCode: 'SH-300', targetId: 'p1' }];
const existing = buildExistingIndex(RECORDS, CODES);

const validar = async (linhas: string[], cabecalho = 'sku_ou_codigo;quantidade;custo_unitario') => {
  const { rows, warnings } = validateStockRows(await parseTypedTable(Buffer.from([cabecalho, ...linhas].join('\n'), 'utf8'), 'csv'), existing);
  for (const row of rows) ValidatedRowSchema.parse(row);
  return { rows, warnings };
};
const motivos = (rows: Array<{ errors: Array<{ field: string; code: string }> }>) => rows.map((r) => r.errors.map((e) => `${e.field}:${e.code}`));

it('casa pelo sku e, sem achado, pelo código da importação de produtos; guarda quantidade e centavos', async () => {
  const { rows, warnings } = await validar(['SH-300;10;12,00', 'EXT-2;5;R$ 1.234,56'], 'SKU_OR_CODE*;Quantity;unit_cost');
  expect(warnings).toEqual([]);
  expect(rows).toMatchObject([
    { rowNumber: 2, status: 'VALID', action: 'CREATE', targetId: 'p1', externalCode: 'SH-300', data: { qty: 10, unitCostCents: 1_200 }, errors: [] },
    { rowNumber: 3, status: 'VALID', targetId: 'p2', data: { qty: 5, unitCostCents: 123_456 } },
  ]);
  const guardada = { normalizedJson: JSON.stringify({ targetId: 'p1', unitId: null, data: rows[0].data, unitData: {} }) };
  expect(stockLineOf(guardada)).toEqual({ productRef: 'p1', qty: 10, unitCostCents: 1_200 });
});

it('produto que não dá para escolher é erro da linha: não existe, inativo, sku de dois, sku de um e código de outro', async () => {
  const { rows } = await validar(['SH-301;1;1', 'VELHO;1;1', 'IGUAL;1;1', 'A-7;1;1']);
  expect(motivos(rows)).toEqual([
    ['sku_ou_codigo:PRODUCT_NOT_FOUND'], ['sku_ou_codigo:PRODUCT_INACTIVE'], ['sku_ou_codigo:AMBIGUOUS_KEY'], ['sku_ou_codigo:KEY_CONFLICT'],
  ]);
  // O texto não repete o que foi digitado: ele sobrevive à limpeza de 30 dias.
  expect(rows.flatMap((r) => r.errors.map((e) => e.message)).join(' ')).not.toMatch(/SH-301|VELHO|IGUAL|A-7/);
});

it('produto repetido: a primeira linha válida fica, a outra diz qual é; linha inválida não ocupa o produto', async () => {
  const { rows } = await validar(['CR-200;0;1', 'CR-200;1;1', 'EXT-2;2;1']);
  expect(motivos(rows)).toEqual([['quantidade:INVALID_VALUE'], [], ['sku_ou_codigo:DUPLICATE_IN_FILE']]);
  expect(rows[2].errors[0].message).toMatch(/linha 3/);
});

it.each([
  ['0', '1', 'quantidade', /maior que zero/], ['-3', '1', 'quantidade', /inteiro/], ['2,5', '1', 'quantidade', /inteiro/], ['1.000', '1', 'quantidade', /inteiro/],
  ['3000000000', '1', 'quantidade', /limite/], ['', '1', 'quantidade', /Preencha/], ['#N/A', '1', 'quantidade', /fórmula/],
  ['1', '0', 'custo_unitario', /maior que zero/], ['1', '0,00', 'custo_unitario', /maior que zero/], ['1', '-5,00', 'custo_unitario', /maior que zero/],
  ['1', '1,005', 'custo_unitario', /2 casas/], ['1', 'doze', 'custo_unitario', /reais/], ['1', '', 'custo_unitario', /Preencha/],
])('quantidade %p e custo %p: recusa na coluna %s', async (qty, custo, coluna, texto) => {
  const { rows } = await validar([`SH-300;${qty};${custo}`]);
  expect(rows[0]).toMatchObject({ status: 'INVALID', action: null, targetId: null, data: {}, errors: [{ field: coluna, message: expect.stringMatching(texto) }] });
});

it('célula numérica do XLSX: sobra de float fecha no centavo certo; a 3ª casa de verdade é recusada, não arredondada', async () => {
  const tabela = { headers: ['sku_ou_codigo', 'quantidade', 'custo_unitario'], rows: [['SH-300', 3, 0.1 + 0.2], ['CR-200', 7, 19.99], ['A-9', 1, 1.005]] };
  const { rows } = validateStockRows(await parseTypedTable(await serializeTable(tabela, 'xlsx'), 'xlsx'), existing);
  expect(rows.map((r) => r.data)).toEqual([{ qty: 3, unitCostCents: 30 }, { qty: 7, unitCostCents: 1_999 }, {}]);
  expect(motivos(rows)[2]).toContain('custo_unitario:INVALID_VALUE');
  expect(totalCents(rows.slice(0, 2).map((r) => r.data as StockLine))).toBe(14_083);
});

it('a recusa do contábil cai na linha do produto, com o texto dele, e tira a linha do total', async () => {
  const { rows } = await validar(['SH-300;1;1', 'CR-200;1;1']);
  const marcadas = applyOpeningRefusals(rows, [{ productRef: 'p1', code: 'HAS_STOCK_MOVEMENT', text: 'já tem entrada' }]);
  expect(marcadas[0]).toMatchObject({
    status: 'INVALID', action: null, targetId: null, data: {}, errors: [{ field: 'sku_ou_codigo', code: 'HAS_STOCK_MOVEMENT', message: 'O produto já tem entrada.' }],
  });
  expect(marcadas[1]).toEqual(rows[1]);
});

it('soma acima do que um lançamento aceita recusa o arquivo; as linhas recusadas não contam', async () => {
  const caro = (MAX_CENTS / 100).toFixed(2).replace('.', ',');
  const { rows } = await validar([`SH-300;1;${caro}`, 'CR-200;1;0,01']);
  expect(rows.map((r) => r.status)).toEqual(['VALID', 'VALID']);
  expect(() => applyOpeningRefusals(rows, [])).toThrow(/soma da planilha/);
  expect(applyOpeningRefusals(rows, [{ productRef: 'p2', code: 'HAS_STOCK_MOVEMENT', text: 'x' }])[0].status).toBe('VALID');
});

it('falta de coluna e arquivo sem linha são erro do arquivo; coluna estranha só avisa', async () => {
  await expect(validar(['SH-300;1'], 'sku_ou_codigo;quantidade')).rejects.toThrow('"custo_unitario"');
  await expect(validar([])).rejects.toThrow('nenhuma linha');
  expect((await validar(['2;SH-300;1;1'], 'linha;sku_ou_codigo;quantidade;custo_unitario')).warnings).toMatchObject([{ code: 'UNKNOWN_COLUMN' }]);
});
