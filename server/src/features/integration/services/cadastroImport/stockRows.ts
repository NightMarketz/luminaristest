/**
 * As regras da planilha de estoque inicial (BE-INCR-ESTOQUE-COM-VALOR EV-25). Funções puras: o que vem do banco chega por
 * parâmetro, e as recusas do produto (físico, uso interno, entrada com valor) são as do contábil, nunca uma cópia delas.
 */
import { z } from 'zod';
import type { AccountingDataExchangeRow } from 'generated/prisma';
import { ValidationError } from '../../../../lib/errors';
import { cellToCents, type TypedCell, type TypedTable } from '../../../../lib/spreadsheet';
import { MAX_CENTS } from '../../../accounting/public/money.types';
import { StockAdjustmentLineSchema, type OpeningProductRefusal } from '../../../accounting/public/stockAdjustment.types';
import { mapHeaders, type HeaderMap } from './columns';
import type { RowIssue, RowWarning, ValidatedRow } from './contracts';
import type { ExistingIndex } from './existingIndex';
import { hasExtraDecimals, isFormulaError, parseInteger, unguardCell } from './formats';
import { unknownColumns } from './validateRows';

const PRODUCT = 'sku_ou_codigo';
const StockLineSchema = z.object({ targetId: z.string(), data: StockAdjustmentLineSchema.omit({ productRef: true }) });
export type StockLine = z.infer<typeof StockAdjustmentLineSchema>;

/** A linha guardada na prévia, como o ajuste a recebe. */
export function stockLineOf(row: Pick<AccountingDataExchangeRow, 'normalizedJson'>): StockLine {
  const { targetId, data } = StockLineSchema.parse(JSON.parse(row.normalizedJson as string));
  return { productRef: targetId, ...data };
}

export const totalCents = (lines: Array<Pick<StockLine, 'qty' | 'unitCostCents'>>): number =>
  lines.reduce((sum, l) => sum + l.qty * l.unitCostCents, 0);

/** `sku` primeiro; o `codigo` da importação de produtos só quando ele não acha. Os dois achando produtos diferentes não escolhe. */
function findProduct(typed: string, existing: ExistingIndex): { id: string } | { code: string; message: string } {
  const bySku = [...(existing.sku.get(typed) ?? [])];
  const byCode = existing.externalCode.get(typed);
  if (bySku.length > 1) return { code: 'AMBIGUOUS_KEY', message: `Há mais de um produto com o mesmo valor da coluna "${PRODUCT}".` };
  if (bySku.length === 1 && byCode && byCode !== bySku[0]) {
    return { code: 'KEY_CONFLICT', message: `A coluna "${PRODUCT}" é o sku de um produto e o código de outro.` };
  }
  const id = bySku[0] ?? byCode;
  if (!id) return { code: 'PRODUCT_NOT_FOUND', message: 'Nenhum produto tem este sku ou código. Cadastre o produto antes.' };
  if (existing.records.get(id)?.isActive === false) {
    return { code: 'PRODUCT_INACTIVE', message: 'O produto está inativo: ative-o antes de dar entrada no estoque.' };
  }
  return { id };
}

/** Valida cada linha. Problema do arquivo inteiro (cabeçalho, nenhuma linha) é `ValidationError` (400). */
export function validateStockRows(table: TypedTable, existing: ExistingIndex): { rows: ValidatedRow[]; warnings: RowWarning[] } {
  const { columns, ignored } = mapHeaders('IMPORT_STOCK', table.headers);
  if (table.rows.length === 0) throw new ValidationError('O arquivo não tem nenhuma linha além do cabeçalho.');
  /** Produto das linhas válidas já vistas: a segunda linha dele é recusada. */
  const taken = new Map<string, number>();

  const rows = table.rows.map((cells, i): ValidatedRow => {
    const errors: RowIssue[] = [];
    const fail = (field: string, code: string, message: string) => errors.push({ field, code, message });
    const cellOf = (name: string): TypedCell | null => {
      const cell = unguardCell(cells[columns.find(({ column }) => column.name === name)!.index]);
      if (cell.text === '') fail(name, 'REQUIRED', `Preencha a coluna "${name}".`);
      else if (isFormulaError(cell.text)) fail(name, 'FORMULA_ERROR', `A coluna "${name}" tem um erro de fórmula (${cell.text}).`);
      else return cell;
      return null;
    };
    const numberOf = (name: string, read: (cell: TypedCell) => number | string): number | null => {
      const cell = cellOf(name);
      if (!cell) return null;
      const value = read(cell);
      const problem = typeof value === 'string' ? value : value <= 0 ? 'precisa ser maior que zero.' : null;
      if (problem) fail(name, 'INVALID_VALUE', `A coluna "${name}" ${problem}`);
      return problem ? null : (value as number);
    };

    const typed = cellOf(PRODUCT)?.text ?? null;
    const product = typed === null ? null : findProduct(typed, existing);
    if (product && 'code' in product) fail(PRODUCT, product.code, product.message);
    const targetId = product && 'id' in product ? product.id : null;
    const first = targetId === null ? undefined : taken.get(targetId);
    if (first !== undefined) fail(PRODUCT, 'DUPLICATE_IN_FILE', `A coluna "${PRODUCT}" aponta para o mesmo produto da linha ${first}.`);
    const qty = numberOf('quantidade', (cell) => parseInteger(cell) ?? 'precisa de um número inteiro.');
    const unitCostCents = numberOf('custo_unitario', (cell) =>
      cellToCents(cell) ?? (hasExtraDecimals(cell) ? 'tem mais de 2 casas decimais; arredonde na planilha.' : 'não tem um valor em reais, como 1.234,56.'));
    // O contrato do ajuste tem a última palavra: aqui só sobra número grande demais.
    if (errors.length === 0 && !StockAdjustmentLineSchema.safeParse({ productRef: targetId, qty, unitCostCents }).success) {
      fail('quantidade', 'INVALID_VALUE', 'A quantidade ou o custo passa do limite aceito.');
    }

    const valid = errors.length === 0;
    const rowNumber = table.rowNumbers[i];
    if (valid) taken.set(targetId as string, rowNumber);
    return {
      rowNumber, status: valid ? 'VALID' : 'INVALID', action: valid ? 'CREATE' : null, targetId: valid ? targetId : null, externalCode: typed,
      unitId: null, data: valid ? { qty, unitCostCents } : {}, unitData: {}, warnings: [], errors,
    };
  });
  return { rows, warnings: unknownColumns(ignored) };
}

/** As recusas do contábil caem na linha do produto. O que sobra tem de caber num ajuste só. */
export function applyOpeningRefusals(rows: ValidatedRow[], refusals: OpeningProductRefusal[]): ValidatedRow[] {
  const byProduct = new Map(refusals.map((r) => [r.productRef, r]));
  const checked = rows.map((row): ValidatedRow => {
    const refusal = row.targetId === null ? undefined : byProduct.get(row.targetId);
    return refusal ? { ...row, status: 'INVALID', action: null, targetId: null, data: {}, errors: [refusalIssue(refusal)] } : row;
  });
  const total = totalCents(checked.filter((r) => r.status === 'VALID').map((r) => r.data as StockLine));
  if (total > MAX_CENTS) {
    throw new ValidationError('A soma da planilha passa do valor que um lançamento aceita. Confira a quantidade e o custo de cada linha.');
  }
  return checked;
}

export const refusalIssue = ({ code, text }: OpeningProductRefusal): RowIssue => ({ field: PRODUCT, code, message: `O produto ${text}.` });
