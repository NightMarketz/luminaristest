import { z } from 'zod';
import { classifyTaxId, stripCnpjMask } from '../../../../lib/cnpj';
import { isValidGtin } from '../../../../lib/gtin';
import { cellToCents, type TypedCell } from '../../../../lib/spreadsheet';
import { foldText } from './columns';

/**
 * Validação e formato de cada valor (IP-9, IP-11): o que se grava tem o formato da tela (`InputField.tsx`), para a busca
 * e a unicidade da tabela continuarem batendo. Funções puras.
 */

/** Forma de comparação de CPF/CNPJ: sem máscara e em maiúsculas. NUNCA `\D`: apagaria as letras do CNPJ. */
export const taxIdKey = stripCnpjMask;

/** Forma de comparação de telefone (não tem letra; a tela faz o mesmo), sem o 55 do Brasil na frente. */
export function phoneKey(value: string): string {
  const digits = value.replace(/\D/g, '');
  return (digits.length === 12 || digits.length === 13) && digits.startsWith('55') ? digits.slice(2) : digits;
}

export function parseTaxId(cell: TypedCell): { value: string; padded: 'CPF' | 'CNPJ' | null } | null {
  if (cell.kind === 'date') return null;
  let bare = taxIdKey(cell.text);
  // O Excel come os zeros à esquerda de célula numérica. Só em valor só de dígitos (texto com letra não perde zero),
  // e quem decide se o completado é um documento é o dígito verificador.
  const padTo = /^\d{8,10}$/.test(bare) ? 11 : /^\d{12,13}$/.test(bare) ? 14 : 0;
  if (padTo) bare = bare.padStart(padTo, '0');
  const found = classifyTaxId(bare);
  if (found?.cpf) {
    const value = found.cpf.replace(/^(.{3})(.{3})(.{3})(.{2})$/, '$1.$2.$3-$4');
    return { value, padded: padTo ? 'CPF' : null };
  }
  if (found?.cnpj) {
    const value = found.cnpj.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
    return { value, padded: padTo ? 'CNPJ' : null };
  }
  return null;
}

/** `(00) 00000-0000` ou `(00) 0000-0000`; `null` quando não dá para saber o que é DDD e número. */
export function formatPhone(value: string): string | null {
  const digits = phoneKey(value);
  if (!/^[\d\s().+-]+$/.test(value) || (digits.length !== 10 && digits.length !== 11)) return null;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, -4)}-${digits.slice(-4)}`;
}

export function parseCep(cell: TypedCell): string | null {
  if (cell.kind === 'date') return null;
  let digits = cell.text.replace(/[.\-\s]/g, '');
  // Só a célula numérica perde o zero à esquerda com certeza (CEP de São Paulo começa com 0).
  if (cell.kind === 'number' && /^\d{7}$/.test(digits)) digits = `0${digits}`;
  return /^\d{8}$/.test(digits) ? `${digits.slice(0, 5)}-${digits.slice(5)}` : null;
}

/**
 * GTIN pela mesma conta do `ProductCatalogPlugin` (CP-26). O Excel come o zero à esquerda da célula numérica: completa até o
 * menor tamanho de GTIN, e só vale se o dígito verificador fechar. Em texto, dígito a menos é erro de digitação.
 */
export function parseBarcode(cell: TypedCell): { value: string; padded: boolean } | null {
  const code = cell.text.replace(/\s/g, '');
  if (isValidGtin(code)) return { value: code, padded: false };
  const size = /^\d{7}$/.test(code) ? 8 : /^\d{9,11}$/.test(code) ? 12 : 0;
  if (cell.kind !== 'number' || !size) return null;
  const value = code.padStart(size, '0');
  return isValidGtin(value) ? { value, padded: true } : null;
}

const UFS = new Set(
  'AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' '),
);

export function parseUf(value: string): string | null {
  const uf = value.trim().toUpperCase();
  return UFS.has(uf) ? uf : null;
}

const emailSchema = z.string().email();

export function parseEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return emailSchema.safeParse(email).success ? email : null;
}

/** Reais, a partir dos centavos exatos: é a unidade que a tabela grava. */
export function parseMoney(cell: TypedCell): number | null {
  const cents = cellToCents(cell);
  return cents === null ? null : cents / 100;
}

const EXTRA_DECIMALS = /^-?\s*(R\$\s*)?-?((\d{1,3}(\.\d{3})*|\d+),\d{3,}|\d+\.\d{4,})$/;

/** O valor foi recusado por ter mais de 2 casas (e não por não ser um número). */
export function hasExtraDecimals(cell: TypedCell): boolean {
  if (cellToCents(cell) !== null) return false;
  if (cell.kind !== 'number') return EXTRA_DECIMALS.test(cell.text.trim());
  const value = cell.number ?? NaN;
  return Number.isFinite(value) && Number(value.toFixed(2)) !== value;
}

export function parseInteger(cell: TypedCell): number | null {
  if (cell.kind === 'date') return null;
  const value = cell.kind === 'number' ? cell.number : /^\d+$/.test(cell.text) ? Number(cell.text) : undefined;
  return value !== undefined && Number.isSafeInteger(value) ? value : null;
}

// Valores do `usageType` (`SelectPresets.ts`).
// `Map`, não objeto: `constructor` na célula acharia o protótipo.
const USAGE = new Map([['venda', 'Sale'], ['interno', 'Internal Use'], ['ambos', 'Both']]);
export const parseUsage = (value: string): string | null => USAGE.get(foldText(value)) ?? null;

const YES_NO = new Map([['sim', true], ['nao', false]]);
export const parseYesNo = (value: string): boolean | null => YES_NO.get(foldText(value)) ?? null;

/**
 * Tira o apóstrofo que o escritor põe na frente de `= + - @` (modo `excelBr`), para o arquivo de erros corrigido voltar
 * igual ao que foi enviado.
 */
export function unguardCell(cell: TypedCell): TypedCell {
  return cell.kind === 'string' && /^'[=+\-@]/.test(cell.text) ? { ...cell, text: cell.text.slice(1) } : cell;
}

/** Erro de fórmula do Excel (`#N/A`, `#REF!`...): não é valor para gravar. */
export const isFormulaError = (value: string): boolean => /^#(N\/A|N\/D|REF!|VALUE!|VALOR!|DIV\/0!|NAME\?|NOME\?|NUM!|NÚM!|NULL!|NULO!)$/.test(value);
