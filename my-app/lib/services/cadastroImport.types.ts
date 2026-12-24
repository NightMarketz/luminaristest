/**
 * Contrato HTTP de `/cadastro-imports` (BE-INCR-IMPORTACAO-PLANILHA §5 e decisões comuns 3 a 7), escrito à mão enquanto
 * o DTO do servidor não está na base. Trocar pelos tipos de `@/types/contracts/**` quando o PR do servidor entrar.
 */
export type CadastroImportKind = 'IMPORT_CUSTOMERS' | 'IMPORT_PRODUCTS' | 'IMPORT_SERVICES';
export type CadastroImportMode = 'CREATE_AND_UPDATE' | 'CREATE_ONLY';
export type CadastroImportFormat = 'csv' | 'xlsx';
export type CadastroImportStatus = 'VALIDATED' | 'COMMITTING' | 'COMMITTED' | 'PARTIAL' | 'FAILED' | 'UNDONE';
export type CadastroImportRowStatus =
  | 'VALID' | 'INVALID' | 'COMMITTED' | 'FAILED' | 'SKIPPED' | 'UNDONE' | 'KEPT';

export interface CadastroImportJob {
  id: string;
  kind: CadastroImportKind;
  status: CadastroImportStatus;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  toCreate: number;
  toUpdate: number;
  toSkip: number;
  committedRows: number;
  failedRows: number;
  remaining: number;
  originalName: string;
  createdAt: string;
  committedAt: string | null;
  undoneRows: number;
  keptRows: number;
  previewExpiresAt: string | null;
  personalDataPurged: boolean;
}

export interface CadastroImportNotice {
  code: string;
  message: string;
}

export interface CadastroImportRow {
  /** Linha do arquivo, contando o cabeçalho como 1. */
  rowNumber: number;
  status: CadastroImportRowStatus;
  action: 'CREATE' | 'UPDATE' | 'SKIP' | null;
  externalCode: string | null;
  warnings: CadastroImportNotice[];
  errors: Array<CadastroImportNotice & { field: string }>;
}

export interface CadastroImportPage<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface CadastroImportUploadResult {
  job: CadastroImportJob;
  /** Avisos do arquivo inteiro (ex.: coluna desconhecida ignorada). */
  warnings: CadastroImportNotice[];
}

/** `details` do 409 `FILE_ALREADY_IMPORTED`. */
export interface CadastroImportDuplicate {
  previousJobId: string;
  importedAt: string;
  remaining: number;
}
