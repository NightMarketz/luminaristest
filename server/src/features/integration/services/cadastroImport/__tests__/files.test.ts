/** IP-7 e IP-15: o modelo lido de volta passa na validação; o arquivo de erros não vira fórmula e sobrevive à limpeza. */
import type { AccountingDataExchangeRow } from 'generated/prisma';
import { parseTypedTable } from '../../../../../lib/spreadsheet';
import { encodeRowIssues } from '../../../dtos/CadastroImportDto';
import { CADASTRO_COLUMNS } from '../columns';
import { buildExistingIndex } from '../existingIndex';
import { errorFile, templateFile } from '../files';
import { validateRows } from '../validateRows';

const KINDS = ['IMPORT_CUSTOMERS', 'IMPORT_PRODUCTS', 'IMPORT_SERVICES'] as const;

describe.each(KINDS.flatMap((kind) => (['csv', 'xlsx'] as const).map((format) => [kind, format] as const)))(
  'modelo de %s em %s',
  (kind, format) => {
    it('lido de volta dá o mesmo cabeçalho e a linha de exemplo é VALID', async () => {
      const file = await templateFile(kind, format);
      const table = await parseTypedTable(file.buffer, format);
      const columns = CADASTRO_COLUMNS[kind];
      expect(table.headers).toEqual(columns.map((c) => (c.required ? `${c.name}*` : c.name)));

      const fields = columns.flatMap((c) => (c.field ? [{ name: c.field }] : []));
      const { rows, warnings } = validateRows({
        kind, mode: 'CREATE_AND_UPDATE', table, fields, unitFields: fields,
        existing: buildExistingIndex([]), units: new Map(), sessionUnitId: 'u1',
      });
      expect(warnings).toEqual([]);
      expect(rows.map((r) => [r.status, r.errors])).toEqual([['VALID', []]]);
    });
  },
);

const row = (rowNumber: number, status: string, rawJson: string): AccountingDataExchangeRow =>
  ({
    rowNumber, status, rawJson,
    ...encodeRowIssues([{ field: 'nome', code: 'REQUIRED', message: 'Preencha a coluna "nome".' }]),
  }) as AccountingDataExchangeRow;

const RAW = JSON.stringify([['nome', ''], ['telefone', '=cmd|x'], ['obs', '@ana;b']]);

describe('arquivo de erros', () => {
  it('CSV: só as linhas recusadas, com `;`, BOM, colunas originais e apóstrofo no que parece fórmula', async () => {
    const file = await errorFile([row(2, 'INVALID', RAW), row(3, 'COMMITTED', RAW), row(4, 'FAILED', RAW)], 'csv');
    const text = file.buffer.toString('utf8');
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text.slice(1).split('\r\n')).toEqual([
      'linha;campo;mensagem;nome;telefone;obs',
      '2;nome;"Preencha a coluna ""nome"".";;\'=cmd|x;"\'@ana;b"',
      '4;nome;"Preencha a coluna ""nome"".";;\'=cmd|x;"\'@ana;b"',
    ]);
  });

  it('depois da limpeza (`rawJson` vazio): só linha, campo e motivo', async () => {
    const file = await errorFile([row(2, 'INVALID', '')], 'xlsx');
    const table = await parseTypedTable(file.buffer, 'xlsx');
    expect(table.headers).toEqual(['linha', 'campo', 'mensagem']);
    expect(table.rows.map((r) => r.map((c) => c.text))).toEqual([['2', 'nome', 'Preencha a coluna "nome".']]);
  });
});
