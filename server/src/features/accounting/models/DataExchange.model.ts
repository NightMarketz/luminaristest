import type { SpreadsheetFormat } from '../../../lib/spreadsheet';

/**
 * Domain types for the accounting Data Exchange (BE/FE-INCR-6).
 * Kinds are string unions validated in the DTO; the Prisma columns stay plain strings.
 */

export const IMPORT_KINDS = [
  'IMPORT_CHART_OF_ACCOUNTS',
  'IMPORT_OPENING_BALANCES',
  'IMPORT_JOURNAL_ENTRIES',
] as const;

export const EXPORT_KINDS = [
  'EXPORT_TRIAL_BALANCE',
  'EXPORT_GENERAL_LEDGER',
  'EXPORT_BALANCE_SHEET',
  'EXPORT_INCOME_STATEMENT',
  'EXPORT_IMPORT_ERRORS',
  'EXPORT_TEMPLATE',
  // SPED Contábil (ECD) file — a plain-text `.txt` artifact, not a spreadsheet.
  // Column is a plain String (ADR-INCR-SPED-ECD D1) ⇒ new kind = zero migration.
  'EXPORT_SPED_ECD',
  // SPED Fiscal (ECF · Lucro Presumido) file (ADR-INCR-SPED-ECF D7) ⇒ zero migration.
  'EXPORT_SPED_ECF',
  // SPED Fiscal (ECF · Lucro Real) file — serviço/rota dedicados (ADR-INCR-SPED-ECF-FASE3,
  // Fork 1→(b); BRIEF item 4). Mesma coluna String ⇒ zero migration.
  'EXPORT_SPED_ECF_REAL',
  // Conciliação bancária do pacote ao contador (C6b PR-2, Passo 8, F-C6b-5 a — bloco C do
  // BRIEF item 9). Mesma coluna String ⇒ zero migration.
  'EXPORT_BANK_RECONCILIATION',
  // Amostra determinística de lançamentos (C6b PR-2, Passo 9, F-C6b-8 a — BRIEF item 10).
  // Mesma coluna String ⇒ zero migration.
  'EXPORT_ENTRY_SAMPLE',
  // Memória de cálculo das apurações IRPJ/CSLL (X7 Fase C, C3 — BRIEF item 1; nome reservado na decisão 16
  // de 29/09). Mesma coluna String ⇒ zero migration.
  'EXPORT_TAX_ASSESSMENT_MEMO',
  // ISS por competência × município (X7 Fase C, C2 — BRIEF item 17, F-TC-7 b: kind de export, sem rota nova).
  // Mesma coluna String ⇒ zero migration.
  'EXPORT_ISS_BY_COMPETENCE',
  // Memória das apurações mensais de IBS/CBS (IBS-CBS-2027 PR-5, BRIEF item 24). Mesma coluna String ⇒ zero migration.
  'EXPORT_IBS_CBS_MEMO',
  // Relatório de economia fiscal por competência (EFICIENCIA-FISCAL PR-4, BRIEF item 23). Mesma coluna String ⇒ zero migration.
  'EXPORT_ECONOMIA_FISCAL',
  // Retenções na fonte, feitas e sofridas, por competência (RETENCOES-FONTE PR-4, BRIEF item 32). Mesma coluna String ⇒ zero migration.
  'EXPORT_RETENCOES',
  // EFD-REINF PR-3 (BRIEF item 22; lacuna A, dono 28/10): XML do lote e relatório de conferência, gravados pelo ReinfService no
  // POST /reinf/batches (molde EXPORT_SPED_ECD: serviço dedicado). Mesma coluna String ⇒ zero migration.
  'EXPORT_REINF',
  'EXPORT_REINF_RELATORIO',
] as const;

/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-5: jobs de cadastro (clientes, produtos, serviços, estoque inicial) moram nas mesmas tabelas, mas a
 * contabilidade não os enxerga (lista, leitura, commit, download, varredura, reset) nem o contrário.
 */
export const CADASTRO_IMPORT_KINDS = ['IMPORT_CUSTOMERS', 'IMPORT_PRODUCTS', 'IMPORT_SERVICES', 'IMPORT_STOCK'] as const;
export type CadastroImportKind = (typeof CADASTRO_IMPORT_KINDS)[number];

export const CADASTRO_JOB_STATUSES = ['VALIDATED', 'COMMITTING', 'COMMITTED', 'PARTIAL', 'FAILED', 'UNDONE'] as const;
export type CadastroJobStatus = (typeof CADASTRO_JOB_STATUSES)[number];

/** `KEPT` = o desfazer manteve o registro (editado depois ou em uso). */
export const CADASTRO_ROW_STATUSES = ['VALID', 'INVALID', 'COMMITTED', 'FAILED', 'SKIPPED', 'UNDONE', 'KEPT'] as const;
export type CadastroRowStatus = (typeof CADASTRO_ROW_STATUSES)[number];

export const CADASTRO_ROW_ACTIONS = ['CREATE', 'UPDATE', 'SKIP'] as const;
export type CadastroRowAction = (typeof CADASTRO_ROW_ACTIONS)[number];

/** Contagem de linhas de um job de cadastro por estado e ação. */
export interface CadastroRowCount {
  jobId: string;
  status: string;
  action: string | null;
  count: number;
}

/**
 * Troca condicional (compara e troca) do estado de um job de cadastro. Vence quem encontra o job num estado de `from`, ou
 * já em `to` parado desde antes de `staleBefore` (lote que caiu no meio).
 */
export interface CadastroJobTransition {
  from: readonly CadastroJobStatus[];
  to: CadastroJobStatus;
  staleBefore?: Date;
  data?: Pick<UpdateJobInput, 'committedRows' | 'committedById' | 'committedAt'>;
}

/** `sourceType` of the entry an opening balance import posts; the stock adjustment reads it to avoid posting twice (EV-9). */
export const OPENING_BALANCE_IMPORT_SOURCE_TYPE = 'ACCOUNTING_OPENING_BALANCE_IMPORT';

export type ImportKind = (typeof IMPORT_KINDS)[number];
export type ExportKind = (typeof EXPORT_KINDS)[number];
export type DataExchangeKind = ImportKind | ExportKind;

export type DataExchangeDirection = 'IMPORT' | 'EXPORT';

export type DataExchangeStatus =
  | 'UPLOADED'
  | 'VALIDATED'
  | 'COMMITTING'
  // In-flight EXPORT (A1): the job row is born PROCESSING and only becomes EXPORTED after the file
  // exists on disk. Before this, the row claimed success before `saveFile` ran, so a write failure
  // left a line saying EXPORTED with a null storageKey — and the PVA/H1 executor reads that list.
  | 'PROCESSING'
  | 'COMMITTED'
  | 'PARTIAL'
  | 'FAILED'
  | 'EXPORTED'
  | 'UNDONE'; // só jobs de cadastro

export type { SpreadsheetFormat };

/** Filters accepted by report exports (kind-dependent; validated per kind in the service). */
export interface ExportFilters {
  unitId: string;
  asOf?: string;        // YYYY-MM-DD — balance-sheet / income-statement / trial-balance-as-of
  accountCode?: string; // general-ledger
  templateKind?: ImportKind; // EXPORT_TEMPLATE
  sourceJobId?: string; // EXPORT_IMPORT_ERRORS
}

/** Row shape accepted by the repository create (mirrors the Prisma model, tenancy pre-resolved). */
export interface CreateJobInput {
  /** Só quando o id precisa existir antes do job (o arquivo é guardado sob ele). */
  id?: string;
  userId: string;
  unitId: string;
  direction: DataExchangeDirection;
  kind: DataExchangeKind | CadastroImportKind;
  status: DataExchangeStatus;
  requestedById: string;
  /** Período coberto pelo artefato SPED (date-only, UTC 00:00). Só os exports SPED preenchem. */
  periodStart?: Date | null;
  periodEnd?: Date | null;
  originalName?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  sha256?: string | null;
  storageKey?: string | null;
  totalRows?: number;
  validRows?: number;
  invalidRows?: number;
  // BE-INCR-FIXED-ASSETS PR-4 (C8, Bloco G, itens 26-31): retificação versionada ECD/ECF.
  supersedesJobId?: string | null;
  ecfRectificationRequired?: boolean;
  verificationTermStorageKey?: string | null;
}

/** Partial mutation of a job (status transitions, artifact metadata, commit counters). */
/**
 * EFX F-18.2 (SM Q-07 = a, dono, 2026-11-10): PROCESSING mais velho que isto = queda entre o `createJob` e a tx do
 * EXPORTED; a varredura (`DataExchangeStaleSweepScheduler`) leva o job a FAILED. Nos 5 geradores (export de
 * relatório, ECD, ECF, ECF real, Reinf) o conteúdo é montado ANTES do `createJob`: o PROCESSING só cobre a gravação
 * em disco e uma tx interativa do Prisma (default 5 s), segundos. 10 min é o mesmo limite do `claimStaleConfirming`
 * (`BANK_SETTLEMENT_CONFIRMING_STALE_MS`, SM-07), com folga de duas ordens de grandeza.
 */
export const DATA_EXCHANGE_PROCESSING_STALE_MS = 10 * 60 * 1000;

/** Job que a varredura levou de PROCESSING a FAILED (EFX F-18.2). */
export interface StaleFailedJob {
  id: string;
  userId: string;
  unitId: string;
  kind: string;
}

export interface UpdateJobInput {
  status?: DataExchangeStatus;
  originalName?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  sha256?: string | null;
  storageKey?: string | null;
  totalRows?: number;
  validRows?: number;
  invalidRows?: number;
  committedRows?: number;
  committedById?: string | null;
  committedAt?: Date | null;
  // BE-INCR-FIXED-ASSETS PR-4: dispensa da exigência de ECF retificadora (item 22).
  ecfRectificationRequired?: boolean;
  ecfRectificationWaivedAt?: Date | null;
  ecfRectificationWaiverReason?: string | null;
  // Review PR #368: liberado no `updateJob(status: 'FAILED')` para limpar a chave da
  // `@unique` quando a tentativa de substituir/retificar falha na escrita do arquivo — um
  // FAILED nunca deve seguir contando como "sucessor" do job original.
  supersedesJobId?: string | null;
}

/**
 * Status de uma linha importada. Const em runtime (convenção deste arquivo, como
 * IMPORT_KINDS/EXPORT_KINDS) para que o DTO de query possa validar o enum a partir da
 * MESMA fonte do tipo — antes era união só-de-tipo, e o parâmetro `status` de
 * `/jobs/:id/rows` chegava ao serviço como string crua, sem enum nenhum.
 */
export const ROW_STATUSES = ['VALID', 'INVALID', 'COMMITTED', 'SKIPPED'] as const;
export type RowStatus = (typeof ROW_STATUSES)[number];

/** A validated row produced by the import validators (pure, before persistence). */
export interface ValidatedRow {
  rowNumber: number;
  groupKey?: string | null;
  rawJson: string;
  normalizedJson?: string | null;
  status: Extract<RowStatus, 'VALID' | 'INVALID'>;
  errorCode?: string | null;
  errorMessage?: string | null;
  field?: string | null;
}

/** Row create shape for the repository (tenancy + jobId added at persist time). */
export interface CreateRowInput extends ValidatedRow {
  action?: CadastroRowAction | null;
  externalCode?: string | null;
  userId: string;
  unitId: string;
  jobId: string;
}

/** Partial mutation of a row at commit time (outcome + created target). */
export interface UpdateRowInput {
  status?: RowStatus | CadastroRowStatus;
  field?: string | null;
  action?: CadastroRowAction | null;
  relatedWrites?: string | null;
  writtenVersion?: number | null;
  previousVersion?: number | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  targetType?: string | null;
  targetId?: string | null;
}
