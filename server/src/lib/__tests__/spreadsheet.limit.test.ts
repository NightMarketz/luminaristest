import ExcelJS from 'exceljs';
import { ValidationError } from '../errors';
import { parseTable, parseTypedTable } from '../spreadsheet';

const MESSAGE = 'passa de 2.000.000 de células';

describe('teto de células é erro do cliente (400), nos dois leitores', () => {
  async function bigXlsx(): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet('S').getCell('XFD200').value = 'x'; // 16.384 colunas × 200 linhas
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
  // Cabeçalho de 1.000 colunas e 2.000 linhas curtas: a grade alinhada passa do teto.
  const wideCsv = Buffer.from(`${'a;'.repeat(999)}a\n${'x\n'.repeat(2000)}`, 'utf8');
  // Muitas células de fato, numa linha só.
  const longCsv = Buffer.from(';'.repeat(2_000_001), 'utf8');

  it.each([
    ['parseTable', parseTable],
    ['parseTypedTable', parseTypedTable],
  ])('%s recusa XLSX e CSV grandes demais', async (_name, read) => {
    const cases = [[await bigXlsx(), 'xlsx'], [wideCsv, 'csv'], [longCsv, 'csv']] as const;
    for (const [buffer, format] of cases) {
      const failure = read(buffer, format);
      await expect(failure).rejects.toThrow(ValidationError);
      await expect(failure).rejects.toThrow(MESSAGE);
    }
  });
});
