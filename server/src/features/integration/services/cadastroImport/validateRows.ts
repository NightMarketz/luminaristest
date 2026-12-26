import { ValidationError } from '../../../../lib/errors';
import type { TypedCell, TypedTable } from '../../../../lib/spreadsheet';
import { CADASTRO_COLUMNS, foldText, mapHeaders, type CadastroColumn } from './columns';
import type { CadastroImportMode, InstalledField, RecordImportKind, RowIssue, RowWarning, ValidatedRow } from './contracts';
import type { ExistingIndex } from './existingIndex';
import {
  formatPhone, hasExtraDecimals, isFormulaError, parseBarcode, parseCep, parseEmail, parseInteger, parseMoney, parseTaxId, parseUf, parseUsage, parseYesNo,
  phoneKey, taxIdKey, unguardCell,
} from './formats';

export interface ValidateRowsInput {
  kind: RecordImportKind;
  mode: CadastroImportMode;
  table: TypedTable;
  /** Campos da tabela INSTALADA da conta: obrigatoriedade e limites vêm dela, não do preset. */
  fields: InstalledField[];
  /** Campos de `productUnits` (só produtos). */
  unitFields?: InstalledField[];
  existing: ExistingIndex;
  units: Map<string, string | null>;
  sessionUnitId: string;
}

/** Valor aceito, ou a frase que completa `A coluna "x" ...`. */
type Parsed = { value: unknown; warning?: RowWarning } | { problem: string };

const ok = (value: unknown, problem: string): Parsed => (value === null ? { problem } : { value });

function parseCell(column: CadastroColumn, cell: TypedCell): Parsed {
  switch (column.type) {
    case 'email': return ok(parseEmail(cell.text), 'não tem um e-mail válido.');
    case 'taxId': {
      const id = parseTaxId(cell);
      if (!id) return { problem: 'não tem um CPF ou CNPJ válido (confira o dígito verificador).' };
      const message = `Completamos com zeros à esquerda: confira o ${id.padded}`;
      return { value: id.value, warning: id.padded ? { code: 'TAX_ID_PADDED', message } : undefined };
    }
    case 'barcode': {
      const code = parseBarcode(cell);
      if (!code) return { problem: 'não tem um código de barras válido: são 8, 12, 13 ou 14 números, com o dígito verificador certo.' };
      const message = 'Completamos o código de barras com zeros à esquerda: confira com a embalagem.';
      return { value: code.value, warning: code.padded ? { code: 'BARCODE_PADDED', message } : undefined };
    }
    case 'phone': {
      const formatted = formatPhone(cell.text);
      const message = 'O telefone não tem DDD e número reconhecíveis: será gravado como está na planilha.';
      return formatted ? { value: formatted } : { value: cell.text, warning: { code: 'PHONE_FORMAT', message } };
    }
    case 'cep': return ok(parseCep(cell), 'precisa de um CEP com 8 dígitos.');
    case 'uf': return ok(parseUf(cell.text), 'precisa da sigla de um estado, como SP.');
    case 'money':
      if (hasExtraDecimals(cell)) return { problem: 'tem mais de 2 casas decimais; arredonde na planilha.' };
      return ok(parseMoney(cell), 'não tem um valor em reais, como 1.234,56.');
    case 'integer': return ok(parseInteger(cell), 'precisa de um número inteiro.');
    case 'usage': return ok(parseUsage(cell.text), 'aceita venda, interno ou ambos.');
    case 'yesNo': return ok(parseYesNo(cell.text), 'aceita sim ou não.');
    default: return { value: cell.text };
  }
}

/** Limites que a tabela instalada declara para o campo. */
function outOfLimits(field: InstalledField, value: unknown): string | null {
  const { minLength, maxLength, minValue, maxValue } = field.validation ?? {};
  if (typeof value === 'string') {
    if (maxLength !== undefined && value.length > maxLength) return `aceita no máximo ${maxLength} caracteres.`;
    if (minLength !== undefined && value.length < minLength) return `precisa de ao menos ${minLength} caracteres.`;
  }
  if (typeof value === 'number') {
    if (value < (minValue ?? 0)) return `não pode ser menor que ${minValue ?? 0}.`;
    if (maxValue !== undefined && value > maxValue) return `não pode ser maior que ${maxValue}.`;
  }
  return null;
}

/** O que o campo grava quando a célula vem vazia num registro NOVO. */
const CREATE_DEFAULTS: Record<RecordImportKind, Record<string, unknown>> = {
  IMPORT_CUSTOMERS: {},
  IMPORT_PRODUCTS: { usageType: 'Sale', isActive: true },
  IMPORT_SERVICES: { isActive: true },
};

/** As chaves de "o mesmo" de cada tipo, na ordem do §4. Nome nunca é chave. */
const KEY_COLUMNS: Record<RecordImportKind, readonly string[]> = {
  IMPORT_CUSTOMERS: ['codigo', 'cpf_cnpj', 'email'],
  IMPORT_PRODUCTS: ['codigo', 'sku'],
  IMPORT_SERVICES: ['codigo'],
};

interface RowKey {
  column: string;
  value: string;
  matches: string[];
}

function rowKeys(
  kind: RecordImportKind,
  externalCode: string | null,
  data: Record<string, unknown>,
  existing: ExistingIndex,
): RowKey[] {
  return KEY_COLUMNS[kind].flatMap((column): RowKey[] => {
    if (column === 'codigo') {
      if (!externalCode) return [];
      const id = existing.externalCode.get(externalCode);
      return [{ column, value: externalCode, matches: id ? [id] : [] }];
    }
    const field = column === 'cpf_cnpj' ? 'taxId' : (column as 'email' | 'sku');
    const raw = data[field];
    if (typeof raw !== 'string') return [];
    const value = field === 'taxId' ? taxIdKey(raw) : raw;
    return [{ column, value, matches: [...(existing[field].get(value) ?? [])] }];
  });
}

/** O registro já gravado não é reescrito só para mudar o formato de CPF/CNPJ, telefone ou e-mail. */
const SAME_VALUE: Record<string, (value: string) => string> = {
  taxId: taxIdKey,
  phone: phoneKey,
  email: (v) => v.trim().toLowerCase(),
};

function dropSameValues(data: Record<string, unknown>, stored: Record<string, unknown>): void {
  for (const [field, comparable] of Object.entries(SAME_VALUE)) {
    const next = data[field];
    const current = stored[field];
    if (typeof next !== 'string' || typeof current !== 'string') continue;
    if (comparable(next) !== '' && comparable(next) === comparable(current)) {
      delete data[field];
    }
  }
}

export const unknownColumns = (ignored: string[]): RowWarning[] =>
  ignored.map((h) => ({ code: 'UNKNOWN_COLUMN', message: `A coluna "${h}" não é reconhecida e foi ignorada.` }));

/**
 * Valida cada linha e prevê a ação (IP-9, IP-10). Não toca banco: o que vem dele chega por parâmetro.
 * Problema do arquivo inteiro (cabeçalho, nenhuma linha) é `ValidationError` (400).
 */
export function validateRows(input: ValidateRowsInput): { rows: ValidatedRow[]; warnings: RowWarning[] } {
  const { kind, mode, table, existing } = input;
  const { columns, ignored } = mapHeaders(kind, table.headers);
  if (table.rows.length === 0) throw new ValidationError('O arquivo não tem nenhuma linha além do cabeçalho.');

  const warnings = unknownColumns(ignored);
  const fieldOf = (column: CadastroColumn): InstalledField | undefined =>
    (column.perUnit ? input.unitFields : input.fields)?.find((f) => f.name === column.field);
  for (const { column } of columns) {
    if (column.field && !fieldOf(column)) {
      const message = `O cadastro desta conta não tem o campo da coluna "${column.name}": ela foi ignorada.`;
      warnings.push({ code: 'COLUMN_NOT_IN_TABLE', message });
    }
  }

  /** `coluna:valor` das linhas válidas já vistas: a segunda com qualquer chave igual é recusada. */
  const taken = new Map<string, number>();

  /** Cadastro já apontado por uma linha válida, mesmo que por outra chave. */
  const takenTargets = new Map<string, number>();

  const rows = table.rows.map((cells, i): ValidatedRow => {
    const rowNumber = table.rowNumbers[i];
    const data: Record<string, unknown> = {};
    const unitData: Record<string, unknown> = {};
    const errors: RowIssue[] = [];
    const rowWarnings: RowWarning[] = [];
    const fail = (field: string, code: string, message: string) => errors.push({ field, code, message });
    let externalCode: string | null = null;
    let unitName = '';

    for (const { column, index } of columns) {
      const cell = unguardCell(cells[index]);
      if (cell.text === '') {
        // Célula vazia não apaga; a obrigatória da planilha não pode vir vazia.
        if (column.required) fail(column.name, 'REQUIRED', `Preencha a coluna "${column.name}".`);
        continue;
      }
      if (isFormulaError(cell.text)) {
        fail(column.name, 'FORMULA_ERROR', `A coluna "${column.name}" tem um erro de fórmula (${cell.text}).`);
        continue;
      }
      if (column.type === 'code') {
        externalCode = cell.text;
        continue;
      }
      if (column.type === 'unit') {
        unitName = cell.text;
        continue;
      }
      const field = fieldOf(column);
      if (!field) continue;
      const parsed = parseCell(column, cell);
      const problem = 'problem' in parsed ? parsed.problem : outOfLimits(field, parsed.value);
      if (problem || !('value' in parsed)) {
        fail(column.name, 'INVALID_VALUE', `A coluna "${column.name}" ${problem}`);
        continue;
      }
      if (parsed.warning) rowWarnings.push(parsed.warning);
      (column.perUnit ? unitData : data)[field.name] = parsed.value;
    }

    let unitId: string | null = null;
    if (kind !== 'IMPORT_SERVICES') {
      unitId = unitName ? input.units.get(unitName) ?? null : input.sessionUnitId;
      if (unitId === null) {
        const why = input.units.has(unitName) ? 'há mais de uma unidade com este nome' : 'unidade não encontrada';
        fail('unidade', 'UNIT_NOT_FOUND', `A coluna "unidade" não serve: ${why} ("${unitName}").`);
      }
    }

    const keys = rowKeys(kind, externalCode, data, existing);
    for (const key of keys) {
      const first = taken.get(`${key.column}:${key.value}`);
      if (first !== undefined) {
        fail(key.column, 'DUPLICATE_IN_FILE', `A coluna "${key.column}" repete o valor da linha ${first}.`);
      }
      if (key.matches.length > 1) {
        fail(key.column, 'AMBIGUOUS_KEY', `Há mais de um cadastro com o mesmo valor da coluna "${key.column}".`);
      }
    }
    const found = new Set(keys.flatMap((k) => k.matches));
    if (found.size > 1 && keys.every((k) => k.matches.length <= 1)) {
      const names = keys.filter((k) => k.matches.length > 0).map((k) => k.column);
      fail(names[names.length - 1], 'KEY_CONFLICT', `As chaves (${names.join(', ')}) apontam para cadastros diferentes.`);
    }
    const targetId = found.size === 1 ? [...found][0] : null;
    const firstOfTarget = targetId === null ? undefined : takenTargets.get(targetId);
    if (firstOfTarget !== undefined && !errors.some((e) => e.code === 'DUPLICATE_IN_FILE')) {
      const column = keys.find((k) => k.matches.length > 0)?.column ?? 'codigo';
      const message = `A coluna "${column}" aponta para o mesmo cadastro da linha ${firstOfTarget}.`;
      fail(column, 'DUPLICATE_IN_FILE', message);
    }
    // Único na tabela, mas não é chave de "o mesmo": nunca escolhe o produto, só recusa o repetido (CP-26).
    const barcode = typeof data.barcode === 'string' ? data.barcode : null;
    if (barcode !== null) {
      const first = taken.get(`codigo_barras:${barcode}`);
      if (first !== undefined) {
        fail('codigo_barras', 'DUPLICATE_IN_FILE', `A coluna "codigo_barras" repete o valor da linha ${first}.`);
      }
      if ([...(existing.barcode.get(barcode) ?? [])].some((id) => id !== targetId)) {
        fail('codigo_barras', 'DUPLICATE_VALUE', 'O valor da coluna "codigo_barras" já é de outro produto.');
      }
    }
    const stored = (targetId !== null && existing.records.get(targetId)) || {};
    // Achado só pelo e-mail, um CPF/CNPJ diferente é de outra pessoa (mãe e filha). Pelo código, é correção.
    const changesTaxId =
      typeof data.taxId === 'string' && typeof stored.taxId === 'string' && stored.taxId.trim() !== '' &&
      taxIdKey(stored.taxId) !== taxIdKey(data.taxId);
    if (changesTaxId && !keys.some((k) => k.column === 'codigo' && k.matches.length > 0)) {
      fail('cpf_cnpj', 'KEY_CONFLICT', 'O e-mail é de um cadastro com outro CPF ou CNPJ.');
    }

    // Unidade do cliente: no registro novo, a da planilha ou a da sessão; no existente, só se a célula veio preenchida.
    const setsMainUnit =
      kind === 'IMPORT_CUSTOMERS' && unitId !== null && input.fields.some((f) => f.name === 'mainUnitId');
    if (found.size === 0) {
      for (const [field, value] of Object.entries(CREATE_DEFAULTS[kind])) {
        if (input.fields.some((f) => f.name === field)) data[field] ??= value;
      }
      if (setsMainUnit) data.mainUnitId = unitId;
      // Obrigatório da tabela instalada só se cobra de registro novo: no existente o valor já está lá.
      for (const column of CADASTRO_COLUMNS[kind]) {
        const field = column.field && !column.perUnit ? input.fields.find((f) => f.name === column.field) : undefined;
        if (!field?.required || column.required || data[field.name] !== undefined) continue;
        if (errors.some((e) => e.field === column.name)) continue;
        const what = column.name === 'email' ? 'O cadastro de clientes desta conta exige e-mail.' : null;
        fail(column.name, 'REQUIRED', what ?? `O cadastro desta conta exige a coluna "${column.name}".`);
      }
    } else if (targetId !== null) {
      if (setsMainUnit && unitName) data.mainUnitId = unitId;
      dropSameValues(data, stored);
    }

    const valid = errors.length === 0;
    const action = !valid ? null : targetId === null ? 'CREATE' : mode === 'CREATE_ONLY' ? 'SKIP' : 'UPDATE';
    if (valid) {
      // Linha inválida não ocupa a chave.
      for (const key of keys) taken.set(`${key.column}:${key.value}`, rowNumber);
      if (barcode !== null) taken.set(`codigo_barras:${barcode}`, rowNumber);
      if (targetId !== null) takenTargets.set(targetId, rowNumber);
      if (changesTaxId && action === 'UPDATE') {
        const message = 'O CPF ou CNPJ do cadastro será trocado pelo da linha.';
        rowWarnings.push({ code: 'TAX_ID_CHANGED', message });
      }
      const name = typeof data.name === 'string' ? foldText(data.name) : '';
      if (action === 'CREATE' && keys.length === 0 && existing.names.has(name)) {
        rowWarnings.push({ code: 'NAME_ALREADY_EXISTS', message: 'Já existe um cadastro com este nome.' });
      }
    }
    return {
      rowNumber, status: valid ? 'VALID' : 'INVALID', action, targetId: valid ? targetId : null, externalCode,
      unitId: valid ? unitId : null, data, unitData, warnings: rowWarnings, errors,
    };
  });

  return { rows, warnings };
}
