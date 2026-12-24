import ExcelJS from 'exceljs';
import { ValidationError } from './errors';

/**
 * Minimal tabular (de)serializer for the accounting Data Exchange (BE-INCR-6).
 *
 * One uniform shape for CSV and XLSX so the per-kind validators/exporters never branch
 * on format. XLSX rides on `exceljs` (already a dependency); CSV is a small RFC-4180-core
 * parser/writer — no new dep. All parsed cells are returned as trimmed strings so CSV
 * (untyped) and XLSX (typed) behave identically downstream; money columns are integer
 * cents strings that the validators parse.
 *
 * atalho: hand-rolled CSV covers quoting/escaping/newlines/BOM — reach for a csv lib
 * only if an RFC-4180 edge case (embedded NUL, exotic delimiters) actually bites.
 */

export type SpreadsheetFormat = 'csv' | 'xlsx';

/** Parsed input table — headers + rows, every cell a trimmed string. */
export interface InTable {
  headers: string[];
  rows: string[][];
}

/**
 * Célula com o tipo que o arquivo guardou (BE-INCR-IMPORTACAO-PLANILHA IP-3). CSV é sempre `string`; no XLSX, célula
 * numérica traz `number` e célula de data traz `isoDate` (o dia escrito, sem hora nem fuso). `text` existe sempre.
 */
export type TypedCell = { text: string; kind: 'string' | 'number' | 'date'; number?: number; isoDate?: string };

/** `rowNumbers[i]` = linha do arquivo de `rows[i]`, contando o cabeçalho como 1. Linha toda vazia não entra. */
export interface TypedTable {
  headers: string[];
  rows: TypedCell[][];
  rowNumbers: number[];
}

/** Output cells may be typed (numbers stay numeric in XLSX so Excel treats them as numbers). */
export type OutCell = string | number | null | undefined;
export interface OutTable {
  headers: string[];
  rows: OutCell[][];
}

const BOM = '﻿';

/** Cell-count ceiling for an imported XLSX grid — zip-bomb guard (SEC audit 2026-07-15). */
export const MAX_IMPORT_CELLS = 2_000_000;

// Os bytes 0x80-0x9F do Windows-1252 (os demais são iguais ao latin1). Tabela própria: há versão do Node em que
// `TextDecoder('windows-1252')` decodifica como latin1. Os 5 bytes sem caractere no 1252 ficam como estão.
const CP1252_HIGH = '€\x81‚ƒ„…†‡ˆ‰Š‹Œ\x8dŽ\x8f\x90‘’“”•–—˜™š›œ\x9džŸ';

/** UTF-8 (o BOM sai no decode); se os bytes não são UTF-8 válido, Windows-1252 — o CSV do Excel brasileiro (IP-2). */
function decodeCsv(buffer: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return buffer.toString('latin1').replace(/[\x80-\x9f]/g, (c) => CP1252_HIGH[c.charCodeAt(0) - 0x80]);
  }
}

/**
 * Separador do CSV pela linha de cabeçalho, fora de aspas: o que der mais colunas entre `;`, `,` e tabulação; empate fica
 * com `;` (BE-INCR-IMPORTACAO-PLANILHA IP-1; regra do Odoo, `base_import.py:640-657`). `;` vem primeiro para ganhar o empate.
 */
function detectDelimiter(text: string): string {
  const counts: Record<string, number> = { ';': 0, ',': 0, '\t': 0 };
  let inQuotes = false;
  for (const c of text) {
    if (c === '"') inQuotes = !inQuotes;
    else if (!inQuotes && c === '\n') break;
    else if (!inQuotes && c in counts) counts[c]++;
  }
  return Object.keys(counts).reduce((best, d) => (counts[d] > counts[best] ? d : best), ';');
}

/** Grade acima do teto é erro do cliente (400), em XLSX e em CSV, nos dois leitores. */
function assertCellCap(cells: number): void {
  if (cells > MAX_IMPORT_CELLS) {
    const limit = MAX_IMPORT_CELLS.toLocaleString('pt-BR');
    throw new ValidationError(
      `A planilha é grande demais: passa de ${limit} de células. Divida o arquivo em partes menores.`,
    );
  }
}

/** RFC-4180-core CSV parse into a matrix of raw string cells (quotes/escapes/newlines handled). */
function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const delimiter = detectDelimiter(text);
  let cells = 0;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } // escaped quote
        else inQuotes = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === delimiter) {
      row.push(field); field = '';
      assertCellCap(++cells);
    } else if (c === '\n') {
      row.push(field); field = '';
      assertCellCap(++cells);
      rows.push(row); row = [];
    } else if (c === '\r') {
      // ignore; the paired \n ends the record
    } else {
      field += c;
    }
  }
  // trailing field/row (file without a final newline)
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Os leitores alinham toda linha à largura do cabeçalho: o teto vale para essa grade também.
  assertCellCap(rows.length * (rows[0]?.length ?? 0));
  return rows;
}

/** Coerce an exceljs cell value to a plain trimmed string. */
function xlsxCellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    const v = value as { text?: unknown; result?: unknown; richText?: Array<{ text: string }> };
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('').trim();
    if (v.text !== undefined) return String(v.text).trim();
    if (v.result !== undefined) return String(v.result).trim();
    return '';
  }
  return String(value).trim();
}

const textCell = (text: string): TypedCell => ({ text, kind: 'string' });

/** Fórmula vale o resultado e o tipo dele; data do `exceljs` é UTC, então o dia sai por `getUTC*`, nunca pelo fuso local. */
function xlsxTypedCell(value: ExcelJS.CellValue): TypedCell {
  if (value === null || value === undefined) return textCell('');
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return textCell('');
    const isoDate = isoDay(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
    return { text: isoDate, kind: 'date', isoDate };
  }
  if (typeof value === 'number') {
    // Inteiro grande (CPF, CNPJ, código de barras) nunca sai em notação científica.
    return { text: Number.isInteger(value) ? BigInt(value).toString() : String(value), kind: 'number', number: value };
  }
  if (typeof value === 'object') {
    const v = value as { text?: ExcelJS.CellValue; result?: ExcelJS.CellValue; error?: unknown; richText?: Array<{ text: string }> };
    if (Array.isArray(v.richText)) return textCell(v.richText.map((r) => r.text).join('').trim());
    if (v.text !== undefined) return xlsxTypedCell(v.text);
    if (v.result !== undefined) return xlsxTypedCell(v.result);
    // Erro (`#N/A`, `#DIV/0!`) fica como texto: vazio faria a importação ignorar a célula calada.
    return textCell(v.error === undefined ? '' : String(v.error));
  }
  return textCell(String(value).trim());
}

const isoDay = (y: number, m: number, d: number): string =>
  `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Primeira aba do XLSX (D3) como matriz; `rowNumbers` é o número de cada linha na aba (as vazias não aparecem). */
async function xlsxMatrix<T>(
  buffer: Buffer,
  toCell: (value: ExcelJS.CellValue) => T,
): Promise<{ matrix: T[][]; rowNumbers: number[] }> {
  const wb = new ExcelJS.Workbook();
  // Node's global Buffer is generic in newer @types/node and doesn't structurally match
  // exceljs's own Buffer param, though they're identical at runtime. Cast through unknown
  // to the exact expected type (no `any`).
  try {
    await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
  } catch {
    // BRD F-65.1: an unreadable file is the client's error (400), not a 500.
    throw new ValidationError('The XLSX file could not be read (corrupted or not a spreadsheet).');
  }
  const ws = wb.worksheets[0];
  const matrix: T[][] = [];
  const rowNumbers: number[] = [];
  if (ws) {
    // Zip-bomb guard: a small compressed XLSX can expand to a huge grid. Reject an
    // absurd cell count before we build the matrix + run validation (bounds downstream
    // memory/CPU). (SEC audit 2026-07-15)
    // atalho: this caps AFTER exceljs decompresses into its row model — the true
    // decompression cap needs a streaming reader (exceljs WorkbookReader) or an unzip
    // size check; deferred until a real bomb is observed. Upload is already ≤10 MB.
    assertCellCap(ws.rowCount * ws.columnCount);
    ws.eachRow({ includeEmpty: false }, (excelRow, rowNumber) => {
      const cells: T[] = [];
      // row.values is 1-indexed with a leading undefined; walk columns explicitly.
      const colCount = ws.columnCount;
      for (let col = 1; col <= colCount; col++) {
        cells.push(toCell(excelRow.getCell(col).value));
      }
      matrix.push(cells);
      rowNumbers.push(rowNumber);
    });
  }
  return { matrix, rowNumbers };
}

/**
 * Parse a CSV/XLSX buffer into `{headers, rows}`. XLSX reads the FIRST worksheet only
 * (D3); the first row is the header. Each row is aligned to the header count (missing
 * cells → '', extra cells dropped). An empty sheet/file yields empty headers + rows.
 */
export async function parseTable(buffer: Buffer, format: SpreadsheetFormat): Promise<InTable> {
  const matrix =
    format === 'csv' ? parseCsvMatrix(decodeCsv(buffer)) : (await xlsxMatrix(buffer, xlsxCellToString)).matrix;

  if (matrix.length === 0) return { headers: [], rows: [] };

  const headers = matrix[0].map((h) => h.trim());
  const width = headers.length;
  const rows = matrix.slice(1).map((raw) =>
    Array.from({ length: width }, (_, i) => (raw[i] ?? '').trim()),
  );
  // Drop fully-empty trailing rows (common with spreadsheet exports).
  while (rows.length > 0 && rows[rows.length - 1].every((c) => c === '')) rows.pop();
  return { headers, rows };
}

/** O mesmo leitor, com o tipo de cada célula (IP-3). `parseTable` segue como está para quem só quer texto. */
export async function parseTypedTable(buffer: Buffer, format: SpreadsheetFormat): Promise<TypedTable> {
  let matrix: TypedCell[][];
  let numbers: number[];
  if (format === 'csv') {
    matrix = parseCsvMatrix(decodeCsv(buffer)).map((row) => row.map((c) => textCell(c.trim())));
    numbers = matrix.map((_, i) => i + 1);
  } else {
    ({ matrix, rowNumbers: numbers } = await xlsxMatrix(buffer, xlsxTypedCell));
  }

  if (matrix.length === 0) return { headers: [], rows: [], rowNumbers: [] };

  const headers = matrix[0].map((c) => c.text);
  const rows: TypedCell[][] = [];
  const rowNumbers: number[] = [];
  matrix.slice(1).forEach((raw, i) => {
    const row = headers.map((_, col) => raw[col] ?? textCell(''));
    if (row.every((c) => c.text === '')) return;
    rows.push(row);
    rowNumbers.push(numbers[i + 1]);
  });
  return { headers, rows, rowNumbers };
}

/**
 * Dinheiro em centavos inteiros, ou `null` se a célula não é um valor em reais. Célula numérica vale o número que o
 * Excel guardou (nunca passa pela regra de texto); texto segue a regra do Brasil, por texto, nunca `float × 100`:
 * vírgula é o decimal; um ponto seguido de exatamente 3 dígitos é milhar, senão é decimal. No máximo 2 casas.
 */
export function cellToCents(cell: TypedCell): number | null {
  if (cell.kind === 'date') return null;
  let plain: string;
  if (cell.kind === 'number') {
    const n = cell.number ?? NaN;
    plain = n.toFixed(2);
    // Sobra de float (0,1+0,2, ou uma soma longa) fecha; 3ª casa de verdade não é arredondada calada. O teto absoluto impede
    // a folga de crescer com o valor; os ulps só mandam acima dele, onde o próprio double já não separa valores mais finos.
    const scale = Math.max(1, Math.abs(n));
    const slack = Math.max(Math.min(1e-9 * scale, 1e-7), 4 * Number.EPSILON * scale);
    if (!(Math.abs(n - Number(plain)) <= slack)) return null;
  } else {
    let t = cell.text.trim();
    // `R$` na frente (o Excel salva assim a coluna de moeda), com o sinal de um lado OU do outro. `\s` inclui o U+00A0.
    const currency = /^(-?)\s*R\$\s*(-?)/.exec(t);
    if (currency) {
      if (currency[1] && currency[2]) return null;
      t = `${currency[1]}${currency[2]}${t.slice(currency[0].length)}`;
    }
    if (/^-?(\d+|[1-9]\d{0,2}(\.\d{3})+)(,\d{1,2})?$/.test(t)) plain = t.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d+\.\d{1,2}$/.test(t)) plain = t;
    else return null;
  }
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(plain);
  if (!match) return null;
  const [, sign, reais, fraction = ''] = match;
  const cents = Number(reais + fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) return null;
  return sign && cents !== 0 ? -cents : cents;
}

/** `AAAA-MM-DD`, ou `null`. Célula data vale o dia escrito; texto é `dd/mm/aaaa`, validado como dia de calendário. */
export function cellToIsoDate(cell: TypedCell): string | null {
  if (cell.kind === 'date') return cell.isoDate ?? null;
  if (cell.kind === 'number') return null;
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(cell.text.trim());
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return isoDay(year, month, day);
}

/**
 * Serialize a table to a CSV or XLSX buffer. CSV gets a UTF-8 BOM so Excel opens accented
 * text correctly (parseTable strips it on the way back in). XLSX writes one worksheet.
 *
 * `excelBr` (IP-4, só CSV) é o arquivo para a pessoa abrir no Excel brasileiro: separa com `;`, escreve número com vírgula
 * e põe apóstrofo em TODO texto que começa com `= + - @`. Sem ele a saída não muda: os exports contábeis gravam dinheiro
 * como texto e o apóstrofo estragaria valor negativo.
 */
export async function serializeTable(
  table: OutTable,
  format: SpreadsheetFormat,
  { excelBr = false }: { excelBr?: boolean } = {},
): Promise<Buffer> {
  const delimiter = excelBr ? ';' : ',';
  if (format === 'csv') {
    const esc = (cell: OutCell): string => {
      let s = cell === null || cell === undefined ? '' : String(cell);
      // CSV formula injection: a leading = + - @ (tab/CR too) makes Excel/Sheets execute
      // the cell on open. Prefix a single quote to defuse — but NOT for plain numbers, so
      // legit negative money like "-100" stays numeric. (SEC audit 2026-07-15)
      const isNumber = excelBr ? typeof cell === 'number' : /^-?\d+(\.\d+)?$/.test(s);
      if (/^[=+\-@\t\r]/.test(s) && !isNumber) s = `'${s}`;
      if (excelBr && typeof cell === 'number') s = s.replace('.', ',');
      return s.includes(delimiter) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [table.headers, ...table.rows].map((r) => r.map(esc).join(delimiter));
    return Buffer.from(BOM + lines.join('\r\n'), 'utf8');
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sheet1');
  ws.addRow(table.headers);
  for (const r of table.rows) {
    ws.addRow(r.map((c) => (c === undefined ? null : c)));
  }
  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}
