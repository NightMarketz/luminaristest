/** Os dois arquivos que a importação devolve: o modelo (IP-7) e o de erros (IP-15), no modo brasileiro do escritor. */
import type { AccountingDataExchangeRow } from 'generated/prisma';
import { serializeTable, type OutTable, type SpreadsheetFormat } from '../../../../lib/spreadsheet';
import { decodeRowIssues } from '../../dtos/CadastroImportDto';
import { CADASTRO_COLUMNS } from './columns';
import type { CadastroImportKind } from './contracts';

export interface CadastroFile {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}

const MIME: Record<SpreadsheetFormat, string> = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const KIND_SLUG: Record<CadastroImportKind, string> = {
  IMPORT_CUSTOMERS: 'clientes',
  IMPORT_PRODUCTS: 'produtos',
  IMPORT_SERVICES: 'servicos',
  IMPORT_STOCK: 'estoque-inicial',
};

async function fileOf(name: string, table: OutTable, format: SpreadsheetFormat): Promise<CadastroFile> {
  const buffer = await serializeTable(table, format, { excelBr: true });
  return { filename: `${name}.${format}`, mimeType: MIME[format], buffer };
}

/** Cabeçalho e exemplo saem das mesmas definições que a validação lê; `*` marca a coluna obrigatória. */
export function templateFile(kind: CadastroImportKind, format: SpreadsheetFormat): Promise<CadastroFile> {
  const columns = CADASTRO_COLUMNS[kind];
  const headers = columns.map((c) => (c.required ? `${c.name}*` : c.name));
  return fileOf(`modelo-${KIND_SLUG[kind]}`, { headers, rows: [columns.map((c) => c.example)] }, format);
}

/**
 * Uma linha do arquivo por linha recusada (assim ele pode ser corrigido e reenviado: as três primeiras colunas são
 * ignoradas com aviso). Depois da limpeza de 30 dias (`rawJson` vazio) restam linha, campo e motivo.
 */
export function errorFile(rows: AccountingDataExchangeRow[], format: SpreadsheetFormat): Promise<CadastroFile> {
  const refused = rows.filter((r) => r.status === 'INVALID' || r.status === 'FAILED');
  const purged = refused.some((r) => r.rawJson === '');
  const originals = purged ? [] : refused.map((r) => JSON.parse(r.rawJson) as Array<[string, string | number]>);
  const headers = ['linha', 'campo', 'mensagem', ...(originals[0]?.map(([header]) => header) ?? [])];
  const lines = refused.map((row, i) => {
    const { errors } = decodeRowIssues(row.errorMessage);
    const fields = [...new Set(errors.map((e) => e.field).filter(Boolean))].join('; ');
    const messages = errors.map((e) => e.message).join(' ');
    return [row.rowNumber, fields, messages, ...(originals[i]?.map(([, value]) => value) ?? [])];
  });
  return fileOf('erros-importacao', { headers, rows: lines }, format);
}
