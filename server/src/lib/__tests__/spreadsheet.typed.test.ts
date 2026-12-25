import ExcelJS from 'exceljs';
import { cellToCents, cellToIsoDate, parseTable, parseTypedTable, type TypedCell } from '../spreadsheet';

async function xlsx(fill: (ws: ExcelJS.Worksheet) => void): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  fill(wb.addWorksheet('S'));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const str = (text: string): TypedCell => ({ text, kind: 'string' });

describe('leitor com tipo (IP-3)', () => {
  it('célula numérica chega como número e a de texto como texto (guarda §10.2; critério 4)', async () => {
    const buf = await xlsx((ws) => {
      ws.addRow(['nome', 'preco']);
      ws.addRow(['a', 1234.56]);
      ws.addRow(['b', '1.234,56']);
      ws.addRow(['c', 80]);
    });
    const t = await parseTypedTable(buf, 'xlsx');
    expect(t.headers).toEqual(['nome', 'preco']);
    expect(t.rows[0][1]).toEqual({ text: '1234.56', kind: 'number', number: 1234.56 });
    expect(t.rows.map((r) => cellToCents(r[1]))).toEqual([123456, 123456, 8000]);
  });

  it('data do XLSX e texto dd/mm/aaaa do CSV dão o mesmo dia (critério 5; rodar em TZ=America/Sao_Paulo e UTC)', async () => {
    const buf = await xlsx((ws) => {
      ws.addRow(['data']);
      ws.addRow([new Date(Date.UTC(2026, 11, 31))]);
      ws.addRow([new Date(Date.UTC(2026, 11, 31, 23, 30))]);
    });
    const fromXlsx = await parseTypedTable(buf, 'xlsx');
    expect(fromXlsx.rows.map((r) => r[0].kind)).toEqual(['date', 'date']);
    expect(fromXlsx.rows.map((r) => cellToIsoDate(r[0]))).toEqual(['2026-12-31', '2026-12-31']);
    const fromCsv = await parseTypedTable(Buffer.from('data\n31/12/2026\n', 'utf8'), 'csv');
    expect(cellToIsoDate(fromCsv.rows[0][0])).toBe('2026-12-31');
  });

  it('fórmula vale o resultado e o tipo dele; erro de fórmula não vira célula vazia', async () => {
    const buf = await xlsx((ws) => {
      ws.addRow(['n', 't', 'e']);
      ws.addRow([{ formula: '1+1', result: 2 }, { formula: '"x"', result: 'x' }, { formula: '1/0', result: { error: '#DIV/0!' } }]);
    });
    const [row] = (await parseTypedTable(buf, 'xlsx')).rows;
    expect(row).toEqual([{ text: '2', kind: 'number', number: 2 }, str('x'), str('#DIV/0!')]);
  });

  it('CPF/CNPJ em célula numérica não sai em notação científica', async () => {
    const buf = await xlsx((ws) => {
      ws.addRow(['cpf_cnpj']);
      ws.addRow([12345678909]);
      ws.addRow([11222333000181]);
    });
    expect((await parseTypedTable(buf, 'xlsx')).rows.map((r) => r[0].text)).toEqual(['12345678909', '11222333000181']);
  });

  it('pula linha vazia e guarda o número da linha do arquivo (cabeçalho = 1)', async () => {
    const buf = await xlsx((ws) => {
      ws.addRow(['nome']);
      ws.addRow(['a']);
      ws.getRow(4).getCell(1).value = 'b';
    });
    expect((await parseTypedTable(buf, 'xlsx')).rowNumbers).toEqual([2, 4]);
    expect((await parseTypedTable(Buffer.from('nome\na\n\nb\n'), 'csv')).rowNumbers).toEqual([2, 4]);
  });

  it('o leitor antigo segue devolvendo só texto', async () => {
    const buf = await xlsx((ws) => {
      ws.addRow(['v', 'd']);
      ws.addRow([1234.56, new Date(Date.UTC(2026, 11, 31))]);
    });
    expect((await parseTable(buf, 'xlsx')).rows).toEqual([['1234.56', '2026-12-31T00:00:00.000Z']]);
  });

  it.each([
    ['1.234,56', 123456], ['1234,56', 123456], ['0,5', 50], ['1.234', 123400], ['12.5', 1250], ['1.234.567,89', 123456789],
    ['80', 8000], ['-5,00', -500], ['1,005', null], ['1.234,567', null], ['1.2345', null], ['1234.567', null],
    ['0.500', null], ['1,234.56', null], ['abc', null], ['', null], ['1e3', null],
    ['R$ 10,00', 1000], ['R$10,00', 1000], ['R$\u00a01.234,56', 123456], ['-R$ 10,00', -1000], ['R$ -10,00', -1000],
    ['-R$ -10,00', null], ['R$', null], ['10,00 R$', null],
  ])('texto %j vira %j centavos', (text, cents) => {
    expect(cellToCents(str(text))).toBe(cents);
  });

  it('número do Excel com ruído de float fecha em centavos; 3 casas de verdade é erro', () => {
    const num = (n: number): TypedCell => ({ text: String(n), kind: 'number', number: n });
    expect(cellToCents(num(0.1 + 0.2))).toBe(30);
    expect(cellToCents(num(1.005))).toBeNull();
  });

  // A folga não pode crescer com o valor: a partir de R$ 1 milhão a 3ª casa era arredondada calada.
  it.each([
    [999999.991], [1234567.891], [5000000.005], [5000000.009], [98765432.001], [-5000000.005], [5000000.0001], [5000000.000001],
  ])('valor alto com mais de 2 casas é erro: %d', (n) => {
    expect(cellToCents({ text: String(n), kind: 'number', number: n })).toBeNull();
  });

  it('valor alto com 2 casas e soma longa do Excel fecham em centavos', () => {
    const num = (n: number): TypedCell => ({ text: String(n), kind: 'number', number: n });
    expect(cellToCents(num(5000000.01))).toBe(500000001);
    expect(cellToCents(num(1234567890.12))).toBe(123456789012);
    // 5.000 parcelas somadas como o Excel soma: o ruído acumulado passa de vários ulps.
    let sum = 0;
    let cents = 0;
    for (let i = 1; i <= 5000; i += 1) {
      const part = (i * 7919) % 200000;
      sum += part / 100;
      cents += part;
    }
    expect(sum).not.toBe(cents / 100);
    expect(cellToCents(num(sum))).toBe(cents);
  });

  // As duas partes da folga, cada uma com um valor que só ela aceita (L-20261224-205747-45b4).
  const excel = (n: number): TypedCell => ({ text: String(n), kind: 'number', number: n });

  it('o teto de 1e-7 aceita a soma longa cujo ruído passa de 4 ulps', () => {
    let sum = 0;
    for (let i = 0; i < 10000; i += 1) sum += 0.1;
    expect(Math.abs(sum - 1000)).toBeGreaterThan(4 * Number.EPSILON * sum);
    expect(cellToCents(excel(sum))).toBe(100000);
  });

  it('os 4 ulps aceitam, acima de R$ 112 milhões, a sobra de 1 ulp que passa do teto de 1e-7', () => {
    const n = 1000000000.01 + 2 ** -23;
    expect(n - 1000000000.01).toBeGreaterThan(1e-7);
    expect(cellToCents(excel(n))).toBe(100000000001);
  });

  it('centavos fora do inteiro seguro são recusados, não aproximados', () => {
    expect(cellToCents(str('90071992547409,91'))).toBe(Number.MAX_SAFE_INTEGER);
    expect(cellToCents(str('90071992547409,92'))).toBeNull();
  });

  it.each(['31/02/2026', '29/02/2027', '2026-12-31', '31/12/26', ''])('data %j não é aceita', (text) => {
    expect(cellToIsoDate(str(text))).toBeNull();
  });
});
