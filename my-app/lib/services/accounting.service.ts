import { apiFetch } from '../api/session-fetch';
import { multipartParseError, multipartStreamDownload } from './multipart';
import { apiClient } from '../api/api-client';
import { notify } from '../notifications/notify';
import type {
  PostEntryInput,
  ReverseEntryInput,
  CreateAccountInput,
  SetAccountRequiresDimensionInput,
  SeedYearInput,
  ClosePeriodInput,
  ReopenPeriodInput,
} from '@/types/contracts/accounting/PostingDto.gen';
import type { GovernanceOwnerInput } from '@/types/contracts/accounting/AccountantAssignmentDto.gen';
import type { CloseExerciseInput } from '@/types/contracts/accounting/ClosingDto.gen';
import type { UpdateAccountingScopeSettingsInput } from '@/types/contracts/accounting/AccountingScopeSettingsDto.gen';
import type {
  AutoMatchStatementInput,
  ManualMatchInput,
  SetLineIgnoredInput,
  UnmatchInput,
} from '@/types/contracts/accounting/ReconciliationDto.gen';

/**
 * Accounting service — thin typed client over the deterministic double-entry
 * endpoints (`/api/accounting/*`). All business logic (balance invariant,
 * idempotency, reversal) lives on the backend (PostingService / AccountingReportService);
 * this only shapes requests/responses. Money is INTEGER CENTS end to end — the UI formats.
 */

// ── Requests (contrato gerado — `@/types/contracts/accounting/*.gen`, nunca espelho à mão) ──
/** Um lançamento: ≥ 2 pernas (`[T, T, ...T[]]`, monte com `atLeastTwo`); cada perna move um
 *  lado só (débito XOR crédito); `dimensions` é metadado (INCR-DIM, fora do Σd=Σc). */
export type PostEntryPayload = PostEntryInput;
export type PostingLineInput = PostEntryInput['lines'][number];
export type ReverseEntryPayload = ReverseEntryInput;

export interface TrialBalanceQuery {
  unitId: string;
  from?: string;
  to?: string;
}

export interface AccountLedgerQuery extends TrialBalanceQuery {
  accountCode: string;
}

// ── Audit chain + source-document provenance (FE-INCR-AUDIT-PROVENANCE) ───────
/**
 * Closed enum mirrored from `AuditService.VerifyFailureReason` (backend). The
 * chain is tamper-EVIDENT, not tamper-proof (ADR-INCR2) — this only names *which*
 * link check failed; the UI never infers a 6th value.
 */
export type VerifyFailureReason =
  | 'MISSING_GENESIS'
  | 'SEQ_GAP'
  | 'PREV_HASH_MISMATCH'
  | 'HASH_MISMATCH'
  | 'HEAD_MISMATCH';

export interface VerifyAuditChainResult {
  ok: boolean;
  checkedEvents: number;
  /** bigint on the backend, serialized to string by the controller (F-A2) — never a number here. */
  firstSeq: string | null;
  lastSeq: string | null;
  headHash: string | null;
  failure?: { seq: string; reason: VerifyFailureReason };
}

export interface SourceDocumentEntry {
  id: string;
  sourceType: string;
  externalRef: string | null;
  /** `DateTime?` on the backend — genuinely optional, not "always present". Never call
   *  `formatDate` without checking `!= null` first (ADR-INCR8 D5: most entries have none). */
  documentDate: string | null;
  description: string | null;
  attachmentId: string | null;
  createdAt: string;
}

export interface JournalEntrySourceLink {
  id: string;
  journalEntryId: string;
  sourceDocumentId: string;
  createdAt: string;
  sourceDocument: SourceDocumentEntry;
}

// ── Responses ─────────────────────────────────────────────────────────────────
/**
 * `PendingApproval` is the maker-checker staging state (ADR-INCR-APPROVAL). It is deliberately
 * OUTSIDE `LEDGER_STATUSES` on the backend — a Draft/PendingApproval entry never reaches
 * BP/DRE/SPED. It appears here only because `listEntries` returns every status.
 */
export type JournalEntryStatus = 'Draft' | 'PendingApproval' | 'Posted' | 'Reconciled' | 'Reversed';

export interface Posting {
  id: string;
  userId: string;
  unitId: string;
  entryId: string;
  accountId: string;
  debitCents: number;
  creditCents: number;
  createdAt: string;
}

export interface JournalEntry {
  id: string;
  userId: string;
  unitId: string;
  date: string;
  description: string;
  status: JournalEntryStatus;
  sourceType: string;
  sourceId: string | null;
  reversedById: string | null;
  /** Fiscal year of the entry (added INCR-3). Null for pre-INCR-3 entries. */
  fiscalYear: number | null;
  /** Sequential entry number within the fiscal year (added INCR-3). Null for legacy. */
  entryNumber: number | null;
  /** Optimistic-lock counter (ACC-023). Echoed back as `expectedVersion` on every approval command. */
  version: number;
  /** Economic-content hash frozen at submit (ACC-017/022). Null while Draft. */
  contentHash: string | null;
  /** Authorship trail (ADR-INCR-APPROVAL): maker, submitter, checker. */
  createdById: string | null;
  submittedById: string | null;
  approvedById: string | null;
  createdAt: string;
  updatedAt: string;
  postings: Posting[];
}

export interface ReverseResult {
  reversal: JournalEntry;
  original: JournalEntry;
}

export interface TrialBalanceRow {
  accountId: string;
  code: string;
  name: string;
  nature: string;
  debitCents: number;
  creditCents: number;
  /** debitCents - creditCents */
  balanceCents: number;
}

export interface TrialBalanceReport {
  unitId: string;
  rows: TrialBalanceRow[];
  totals: { debitCents: number; creditCents: number; balanceCents: number };
  /** grandDebit === grandCredit (exact integer equality). */
  balanced: boolean;
}

export interface AccountLedgerRow {
  postingId: string;
  entryId: string;
  date: string;
  description: string;
  status: JournalEntryStatus;
  debitCents: number;
  creditCents: number;
  runningBalanceCents: number;
}

export interface AccountLedgerReport {
  unitId: string;
  account: { accountId: string; code: string; name: string; nature: string };
  rows: AccountLedgerRow[];
  closingBalanceCents: number;
}

/** `GET/PUT /api/accounting/settings` — resposta à mão (decisão 9); os 6 ids são `null` até o operador configurar. */
export interface AccountingScopeSettings {
  unitId: string;
  bankChargeExpenseAccountId: string | null;
  bankChargeIncomeAccountId: string | null;
  depreciationExpenseAccountId: string | null;
  disposalGainAccountId: string | null;
  disposalLossAccountId: string | null;
  depreciationParteBAccountId: string | null;
  /** F5 PR-3 (P3-11): conta da tarifa do provedor; sem ela o confirm com `feeCents > 0` dá 400. */
  providerFeeExpenseAccountId: string | null;
  updatedAt: string | null;
}

/** PATCH parcial das contas do imobilizado (FE-INCR-FIXED-ASSETS item 22) — nunca toca tarifa bancária nem Parte B. */
export type FixedAssetAccountsPatch = Pick<
  UpdateAccountingScopeSettingsInput,
  'unitId' | 'depreciationExpenseAccountId' | 'disposalGainAccountId' | 'disposalLossAccountId'
>;

/** PATCH parcial da conta da tarifa do provedor (FE-INCR-BANK-SETTLEMENT-FEE item 7, F-FEE-E1 → a) — só ela. */
export type ProviderFeeAccountPatch = Pick<UpdateAccountingScopeSettingsInput, 'unitId' | 'providerFeeExpenseAccountId'>;

export interface Account {
  id: string;
  code: string;
  name: string;
  nature: 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense';
  acceptsEntries: boolean;
  /** INCR-DIM-COMPLETENESS — when true, every leg posted to this account must carry ≥1 dimension
   *  tag (any axis). Only meaningful on leaf accounts (acceptsEntries === true). Default false. */
  requiresDimension?: boolean;
  isDefault?: boolean;
  deletedAt?: string | null;
}

/** A Posting with its parent account's code and name (returned by listEntries). */
export interface PostingWithAccount extends Posting {
  account: { code: string; name: string };
  /**
   * The leg's dimension tags (INCR-DIM), as `(eixo, valor)` pares. Present on the reads that
   * feed an editor (`listEntries`, `listPending`) and absent elsewhere — the editor MUST send
   * them back on `updateDraft`, because that command rewrites every leg and the tags cascade.
   */
  dimensions?: Array<{ definitionId: string; valueId: string }>;
}

/** A JournalEntry with full postings (account included) returned by listEntries. */
export interface JournalEntryWithFullPostings extends JournalEntry {
  postings: PostingWithAccount[];
}

export interface ListEntriesQuery {
  unitId: string;
  page?: number;
  limit?: number;
}

export interface ListEntriesResult {
  entries: JournalEntryWithFullPostings[];
  total: number;
}

// ── Accounting periods ─────────────────────────────────────────────────────────

export type PeriodStatus = 'FUTURE' | 'OPEN' | 'SOFT_CLOSED' | 'HARD_CLOSED';

export interface AccountingPeriod {
  id: string;
  userId: string;
  unitId: string;
  year: number;
  month: number;
  status: PeriodStatus;
  openedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// ── Financial statements ───────────────────────────────────────────────────────

export interface StatementLine {
  accountId: string;
  code: string;
  name: string;
  /** Signed cents as string (serialised by backend). */
  amountCents: string;
}

export interface StatementSection {
  accounts: StatementLine[];
  totalCents: string;
}

export interface StatementDiagnostics {
  mappingVersion: string;
  unmappedAccounts: Array<{ accountId: string; code: string; name: string; nature: string; balanceCents: number }>;
  removedAccountsReferenced: Array<{ accountId: string; balanceCents: number }>;
  hasUnclosedPriorYearResult: boolean;
  priorYearResultCents: number;
  warnings: string[];
}

export interface BalanceSheetReport {
  unitId: string;
  periodSemantics: 'as_of';
  asOf: string;
  mappingVersion: string;
  assets: StatementSection;
  liabilities: StatementSection;
  equity: StatementSection;
  netResultLine: { amountCents: string; isComputed: true; computation: string; fromDate: string; toDate: string };
  balanced: boolean;
  reportStatus: 'OK' | 'WARNING' | 'INVALID';
  diagnostics: StatementDiagnostics;
}

export interface IncomeStatementReport {
  unitId: string;
  periodSemantics: 'year_to_date';
  fromDate: string;
  toDate: string;
  mappingVersion: string;
  grossRevenue: StatementSection;
  revenueDeductions: StatementSection;
  // INCR-INVENTORY — CMV (conta 4.2), between deductions and operating expenses in the DRE.
  // Backend always returns it (empty section when there is no cost booked yet).
  costOfGoodsSold: StatementSection;
  // Emenda 3.3 E3 — resultado financeiro: 3.5 receitas financeiras (+) e 4.3 despesas financeiras (−).
  // Backend always returns it (empty section when there is nothing booked).
  financialResult: StatementSection;
  expenses: StatementSection;
  netResult: { amountCents: string; isComputed: true; computation: string };
  reportStatus: 'OK' | 'WARNING' | 'INVALID';
  diagnostics: StatementDiagnostics;
}

// ── Bank reconciliation (BE-INCR-7 / FE-INCR-7) ─────────────────────────────────
// First-class Prisma module: links imported bank-statement lines to existing
// postings. Changes NO ledger money value — the only ledger write is the derived,
// reversible JournalEntry.status flip Posted<->Reconciled (D5). Money is INTEGER
// CENTS; statement line amounts are SIGNED (>0 inflow, <0 outflow).

export type BankStatementLineStatus = 'UNMATCHED' | 'MATCHED' | 'IGNORED';
export type ReconciliationMatchType = 'AUTO' | 'MANUAL';

/** An imported bank statement file for one GL bank account (dates are ISO strings). */
export interface BankStatement {
  id: string;
  userId: string;
  unitId: string;
  glAccountId: string;
  statementRef: string | null;
  periodStart: string;
  periodEnd: string;
  openingBalanceCents: number | null;
  closingBalanceCents: number | null;
  sha256: string;
  attachmentId: string | null;
  importedById: string | null;
  /**
   * F5 PR-3 (G1): extrato `mp_release` de uma PaymentAccount; null = extrato bancário. Vem na lista porque o
   * `findStatements` do BE não tem `select` (FE-INCR-PAYMENT-PROVIDER item 25; mesmo campo da EMENDA 1 do FEE item 11).
   */
  paymentAccountId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

/** One parsed statement line (staging; immutable — status covers IGNORED). */
export interface BankStatementLine {
  id: string;
  userId: string;
  unitId: string;
  statementId: string;
  lineNumber: number;
  date: string;
  /** SIGNED integer cents: >0 inflow (statement credit), <0 outflow. */
  amountCents: number;
  description: string;
  externalRef: string | null;
  status: BankStatementLineStatus;
  rawJson: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * One ACTIVE match of a statement line, projected onto the line read so UNMATCH is
 * actionable (D7). `id` is the matchId the unmatch endpoint needs; `entry` labels
 * what is being undone (a line may have N active matches — D3 aggregation).
 */
export interface ActiveMatchSummary {
  id: string;
  postingId: string;
  matchType: ReconciliationMatchType;
  /** entry.date is an ISO string over JSON. */
  entry: { id: string; date: string; description: string };
}

/** A statement line with its ACTIVE matches attached (returned by listStatementLines). */
export interface BankStatementLineWithActiveMatches extends BankStatementLine {
  activeMatches: ActiveMatchSummary[];
}

/** A candidate posting with its parent entry summary (suggestions + pending report). */
export interface ReconciliationCandidatePosting {
  id: string;
  userId: string;
  unitId: string;
  entryId: string;
  accountId: string;
  debitCents: number;
  creditCents: number;
  createdAt: string;
  updatedAt: string | null;
  entry: { id: string; date: string; description: string; status: string };
}

/** One ranked match suggestion for a line (|Δdays| asc, postingId asc — D6). */
export interface RankedSuggestion {
  posting: ReconciliationCandidatePosting;
  /** |entry.date - line.date| in whole days. */
  deltaDays: number;
}

/** Result of a statement import — `created: false` = idempotent re-import (nothing written). */
export interface ImportStatementResult {
  statement: BankStatement;
  created: boolean;
  lineCount: number;
}

export interface ListStatementsResult {
  statements: BankStatement[];
  total: number;
}

export interface ListStatementLinesResult {
  statement: BankStatement;
  lines: BankStatementLineWithActiveMatches[];
}

/** Deterministic auto-match run summary (D6). */
export interface AutoMatchSummary {
  processed: number;
  matched: number;
  /** 0 candidates — stays UNMATCHED, shows in the pending report. */
  zeroCandidates: number;
  /** >1 candidates — D6 abstains; resolve via manual match. */
  ambiguous: number;
}

/** Pending report (§4.5): UNMATCHED lines + bank postings with no active match, as-of. */
export interface PendingReport {
  account: { id: string; code: string; name: string };
  unmatchedLines: BankStatementLine[];
  unmatchedPostings: ReconciliationCandidatePosting[];
  totals: { lineCount: number; lineTotalCents: number; postingCount: number };
}

/** Multipart import fields (the file itself is passed separately). Dates are YYYY-MM-DD. */
export interface ImportStatementParams {
  unitId: string;
  glAccountId: string;
  periodStart: string;
  periodEnd: string;
  statementRef?: string;
  /** Proibidos quando `format = 'mp_release'` (G2: o BE dá 400 `release_report_balance_from_file`). */
  openingBalanceCents?: number;
  closingBalanceCents?: number;
  /** G6: relatório de liberações do Mercado Pago. Ausente = detecção pelo conteúdo. */
  format?: 'mp_release';
}

/** The standard server response envelope: { success, data }. */
interface ApiEnvelope<T> {
  success: boolean;
  data: T;
}

// ── Cash flow / DFC (indirect) — money is STRING cents (ADR-INCR4, like BP/DRE) ──
export interface CashFlowLine {
  accountId: string;
  code: string;
  name: string;
  nature: string;
  amountCents: string; // signed; positive = cash source
}
export interface CashFlowSection {
  accounts: CashFlowLine[];
  totalCents: string;
}
export interface CashFlowOperatingSection {
  accounts: CashFlowLine[];
  netResultCents: string; // DRE result (starting point)
  adjustmentsCents: string; // totalCents − netResultCents
  totalCents: string;
}
export interface CashFlowNonCashItem {
  entryId: string;
  date: string; // YYYY-MM-DD
  description: string;
  accountId: string;
  code: string;
  name: string;
  amountCents: string; // signed; positive = equity up with no cash in
}
export interface CashFlowStatementReport {
  unitId: string;
  method: 'indirect';
  periodSemantics: 'year_to_date';
  fromDate: string; // YYYY-MM-DD (Jan 1)
  toDate: string; // YYYY-MM-DD (= asOf)
  mappingVersion: string;
  operating: CashFlowOperatingSection;
  investing: CashFlowSection;
  financing: CashFlowSection;
  nonCash: { items: CashFlowNonCashItem[]; totalCents: string };
  openingCashCents: string;
  closingCashCents: string;
  reconciliation: {
    sectionsTotalCents: string;
    computedClosingCents: string;
    reconciles: boolean;
  };
  reportStatus: 'OK' | 'WARNING' | 'INVALID';
  warnings: string[];
}

// ── Period comparison / balancete comparativo — money is NUMBER cents ──
export interface PeriodComparisonRow {
  code: string;
  name: string;
  current: number; // as-of-current balance, cents (0 if none)
  previous: number; // as-of-previous balance, cents
  deltaAbs: number; // current − previous, cents
  deltaPct: number | null; // null when previous === 0 (never Inf/NaN)
}
export interface PeriodComparisonReport {
  unitId: string;
  asOfCurrent: string;
  asOfPrevious: string;
  rows: PeriodComparisonRow[];
}

// ── Daily journal / Livro Diário — money is NUMBER cents ──
export interface DailyJournalLine {
  accountCode: string;
  accountName: string;
  debitCents: number;
  creditCents: number;
}
export interface DailyJournalEntry {
  entryNumber: number;
  date: string; // YYYY-MM-DD
  description: string;
  lines: DailyJournalLine[];
  balanced: boolean; // Σdebit === Σcredit
}
export interface DailyJournalReport {
  unitId: string;
  from: string;
  to: string;
  entries: DailyJournalEntry[]; // chronological (date ASC, entryNumber ASC)
}

// ── Aging (INCR-AGING) — posição por contraparte × faixa de vencimento ─────────
// Read-only, first-class Prisma (AgingReportService, mergeado PR #127 + tie-out
// #143). Money is STRING cents (like BP/DRE/DFC) — the UI always parseInt's before
// formatCents. Types are LOCAL (never imported from the backend).

export type AgingKind = 'payable' | 'receivable';
export type AgingBucketId = 'a_vencer' | 'd1_30' | 'd31_60' | 'd61_90' | 'd90_plus';

export interface AgingDocumentLine {
  id: string;
  documentNumber: string | null;
  /** date-only YYYY-MM-DD */
  dueDate: string;
  /** as_of − dueDate, em dias; ≤0 = a vencer. */
  daysOverdue: number;
  bucket: AgingBucketId;
  amountCents: string;
}

export interface AgingCounterpartyGroup {
  /** null = grupo "(Sem contraparte)" — o rótulo de exibição vem do FE (i18n), não do backend. */
  counterpartyId: string | null;
  counterpartyName: string;
  buckets: Record<AgingBucketId, string>;
  totalCents: string;
  documents: AgingDocumentLine[];
}

export type TieOutSkippedReason =
  | 'as_of_not_today'
  | 'control_account_missing'
  | 'control_account_not_balance_sheet_nature';

export interface AgingTieOut {
  controlAccountCode: string;
  subledgerTotalCents: string;
  controlAccountBalanceCents: string;
  differenceCents: string;
  tiesOut: boolean;
}

export interface AgingReport {
  unitId: string;
  kind: AgingKind;
  asOf: string;
  buckets: Record<AgingBucketId, string>;
  totalCents: string;
  groups: AgingCounterpartyGroup[];
  /** null quando não emitível — aí `tieOutSkippedReason` diz por quê (mutuamente exclusivos). */
  tieOut: AgingTieOut | null;
  tieOutSkippedReason: TieOutSkippedReason | null;
}

export interface AgingQuery {
  unitId: string;
  kind: AgingKind;
  /** YYYY-MM-DD; omitido = hoje no fuso do escopo (backend decide). */
  asOf?: string;
}

// ── Cash Forecast (FE-INCR-CASH-FORECAST) — caixa PROJETADO, read-only, sobre os ──
// vencimentos de AP/AR em aberto (CashForecastReportService, `docs/accounting/
// FE-INCR-CASH-FORECAST-brief.md`, forks F-CF1..F-CF9 ratificados
// `CEDULA-DECISAO-2026-09-07-forks-sdd.md`). NÃO é o DFC histórico (`getCashFlow`
// acima, `year_to_date`) — namespace i18n distinto `cashForecast.*` (achado 10 do
// BRIEF: `cashFlow` já é o DFC). Money is STRING cents (like BP/DRE/DFC/Aging), the
// UI always parseInt's before formatCents. Types are LOCAL (never imported from the
// backend). Horizonte FIXO em 90 dias (F-CF1→a) — sem parâmetro no request.

export type CashForecastDocumentKind = 'payable' | 'receivable';

export interface CashForecastDocumentLine {
  id: string;
  kind: CashForecastDocumentKind;
  documentNumber: string | null;
  /** date-only YYYY-MM-DD */
  dueDate: string;
  amountCents: string;
}

/** Uma linha DIÁRIA da projeção (F-CF3→a): periodStart === periodEnd. */
export interface CashForecastLine {
  /** date-only YYYY-MM-DD */
  periodStart: string;
  periodEnd: string;
  inflowCents: string;
  outflowCents: string;
  /** inflowCents − outflowCents (pode ser negativo). */
  netCents: string;
  /** Saldo projetado acumulado até o fim deste dia (F-CF2→a: derivado do razão). */
  projectedBalanceCents: string;
  /** Drill por documento (F-CF9→a: sempre expandido). */
  documents: CashForecastDocumentLine[];
}

export interface CashForecastReport {
  unitId: string;
  /** date-only YYYY-MM-DD — data-base da projeção. */
  asOf: string;
  /** Saldo de caixa na `asOf`, derivado do razão (F-CF2→a). */
  openingBalanceCents: string;
  lines: CashForecastLine[];
  totalInflowCents: string;
  totalOutflowCents: string;
  totalNetCents: string;
}

export interface CashForecastQuery {
  unitId: string;
  /** YYYY-MM-DD; omitido = hoje no fuso do escopo (backend decide). */
  asOf?: string;
}

// Multipart import bypasses apiClient (which forces application/json). The helpers were moved to
// `lib/services/multipart.ts` (FE-INCR-NFE, F-FENFE-7 → a) so `nfe.service.ts` reuses them instead of
// re-inlining the technique; local names preserved for the call sites below.
const reconParseError = multipartParseError;
// Moved to `multipart.ts` (FE-INCR-PACOTE-VALIDADE: the package-sale receipt PDF is its 2nd consumer).
const reconStreamDownload = multipartStreamDownload;

/** Build a `?a=x&b=y` query string, dropping undefined/empty values and encoding. */
function buildQuery(params: Record<string, string | undefined>): string {
  const pairs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`);
  return pairs.length ? `?${pairs.join('&')}` : '';
}

export const accountingService = {
  /** Post a balanced double-entry journal entry (Σdébito === Σcrédito). */
  async postEntry(payload: PostEntryPayload): Promise<JournalEntry> {
    // silent: o único chamador é o JournalEntryModal, que mostra o erro dentro dele; o toast repetido cobria o
    // botão "Postar" (achado F-907-T do H2, 2026-11-02).
    const res = await apiClient.post<ApiEnvelope<JournalEntry>>('/accounting/post', payload, { silent: true });
    notify('Lançamento postado com sucesso.', 'success', 'Contabilidade');
    return res.data;
  },

  /** Reverse (estorno) a posted entry; returns the reversal and the now-Reversed original. */
  async reverseEntry(payload: ReverseEntryPayload): Promise<ReverseResult> {
    const res = await apiClient.post<ApiEnvelope<ReverseResult>>('/accounting/reverse', payload);
    notify('Lançamento estornado com sucesso.', 'success', 'Contabilidade');
    return res.data;
  },

  /** Trial balance (balancete) for a unit — read-only, no notification. */
  async getTrialBalance(query: TrialBalanceQuery): Promise<TrialBalanceReport> {
    const qs = buildQuery({ unitId: query.unitId, from: query.from, to: query.to });
    const res = await apiClient.get<ApiEnvelope<TrialBalanceReport>>(`/accounting/trial-balance${qs}`);
    return res.data;
  },

  /** Account ledger (razão) for one account code in a unit — read-only. */
  async getAccountLedger(query: AccountLedgerQuery): Promise<AccountLedgerReport> {
    const qs = buildQuery({
      unitId: query.unitId,
      accountCode: query.accountCode,
      from: query.from,
      to: query.to,
    });
    const res = await apiClient.get<ApiEnvelope<AccountLedgerReport>>(`/accounting/ledger${qs}`);
    return res.data;
  },

  /**
   * Verify the append-only audit hash-chain integrity for a unit — read-only,
   * diagnostic only (does NOT repair the chain). O(n) over the whole `AuditEvent`
   * trail of the scope: call on demand, never automatically on mount/tab-switch.
   */
  async verifyAuditChain(unitId: string): Promise<VerifyAuditChainResult> {
    const qs = buildQuery({ unitId });
    const res = await apiClient.get<ApiEnvelope<VerifyAuditChainResult>>(`/accounting/audit/verify-chain${qs}`);
    return res.data;
  },

  /** List the source documents (provenance) linked to a single journal entry — read-only. */
  async listSourceDocuments(unitId: string, entryId: string): Promise<JournalEntrySourceLink[]> {
    const qs = buildQuery({ unitId });
    const res = await apiClient.get<ApiEnvelope<JournalEntrySourceLink[]>>(
      `/accounting/journal-entries/${encodeURIComponent(entryId)}/source-documents${qs}`,
    );
    return res.data;
  },

  /** List journal entries (lançamentos) for a unit, paginated, postings included. */
  async listEntries(query: ListEntriesQuery): Promise<ListEntriesResult> {
    const qs = buildQuery({
      unitId: query.unitId,
      page: query.page !== undefined ? String(query.page) : undefined,
      limit: query.limit !== undefined ? String(query.limit) : undefined,
    });
    const res = await apiClient.get<ApiEnvelope<ListEntriesResult>>(`/accounting/entries${qs}`);
    return res.data;
  },

  /** List accounts (plano de contas) for a unit. */
  async getAccounts(unitId: string): Promise<{ accounts: Account[] }> {
    const qs = buildQuery({ unitId });
    return (await apiClient.get<ApiEnvelope<{ accounts: Account[] }>>(`/accounting/accounts${qs}`)).data;
  },

  /** Configuração contábil do escopo (contas de encargo bancário + imobilizado). */
  async getSettings(unitId: string): Promise<AccountingScopeSettings> {
    const qs = buildQuery({ unitId });
    return (await apiClient.get<ApiEnvelope<AccountingScopeSettings>>(`/accounting/settings${qs}`)).data;
  },

  /** PUT parcial — só os campos presentes no corpo mudam (`null` limpa). */
  async updateSettings(input: FixedAssetAccountsPatch): Promise<AccountingScopeSettings> {
    const res = await apiClient.put<ApiEnvelope<AccountingScopeSettings>>('/accounting/settings', input);
    notify('Contas do imobilizado salvas.', 'success', 'Contabilidade');
    return res.data;
  },

  /** PUT parcial só com a conta da tarifa do provedor (F-FEE-E1 → a). */
  async updateProviderFeeAccount(input: ProviderFeeAccountPatch): Promise<AccountingScopeSettings> {
    const res = await apiClient.put<ApiEnvelope<AccountingScopeSettings>>('/accounting/settings', input);
    notify('Conta da tarifa do provedor salva.', 'success', 'Contabilidade');
    return res.data;
  },

  /** List journal entries (lançamentos) for a unit — raw paginated list. */
  async getEntries(unitId: string): Promise<{ entries: JournalEntry[]; total: number }> {
    const qs = buildQuery({ unitId });
    return (await apiClient.get<ApiEnvelope<{ entries: JournalEntry[]; total: number }>>(`/accounting/entries${qs}`)).data;
  },

  /** Create a new account in the chart of accounts for a unit. */
  async createAccount(data: CreateAccountInput): Promise<{ account: Account }> {
    const res = await apiClient.post<ApiEnvelope<{ account: Account }>>('/accounting/accounts', data);
    notify('Conta criada com sucesso.', 'success', 'Contabilidade');
    return res.data;
  },

  /**
   * Toggle an account's mandatory-dimension flag (INCR-DIM-COMPLETENESS SEC-B1-4).
   * Behind `canManage` on the backend + every flip is audited. Only meaningful on
   * leaf accounts (acceptsEntries === true). Returns the updated account.
   */
  async setAccountRequiresDimension(
    id: string,
    unitId: string,
    requiresDimension: boolean,
  ): Promise<{ account: Account }> {
    const body: SetAccountRequiresDimensionInput = { unitId, requiresDimension };
    const res = await apiClient.patch<ApiEnvelope<{ account: Account }>>(
      `/accounting/accounts/${encodeURIComponent(id)}/requires-dimension`,
      body,
    );
    notify(
      requiresDimension
        ? 'Conta agora exige dimensão nos lançamentos.'
        : 'Conta não exige mais dimensão nos lançamentos.',
      'success',
      'Contabilidade',
    );
    return res.data;
  },

  /** Soft-delete an account from the chart of accounts (unit-scoped). */
  async deleteAccount(id: string, unitId: string): Promise<{ success: boolean }> {
    const qs = buildQuery({ unitId });
    const res = await apiClient.delete<{ success: boolean }>(`/accounting/accounts/${id}${qs}`);
    notify('Conta excluída com sucesso.', 'success', 'Contabilidade');
    return res;
  },

  // ── Accounting periods ──────────────────────────────────────────────────────

  /**
   * List accounting periods for a unit and year. `ownerUserId` (opcional): o contador lê o livro do
   * cliente — um dos 9 handlers do F-GOV-7; ausente, a chamada é idêntica à de sempre.
   */
  async listPeriods(unitId: string, year: number, ownerUserId?: string): Promise<AccountingPeriod[]> {
    const qs = buildQuery({ year: String(year), ownerUserId });
    const res = await apiClient.get<ApiEnvelope<AccountingPeriod[]>>(`/accounting/${encodeURIComponent(unitId)}/periods${qs}`);
    return res.data;
  },

  /** Seed 12 FUTURE periods for the given year in a unit. */
  async seedYear(unitId: string, year: number): Promise<AccountingPeriod[]> {
    const body: SeedYearInput = { unitId, year };
    const res = await apiClient.post<ApiEnvelope<AccountingPeriod[]>>(`/accounting/${encodeURIComponent(unitId)}/periods/seed-year`, body);
    notify('Períodos do exercício criados.', 'success', 'Contabilidade');
    return res.data;
  },

  /**
   * Close the result of a fiscal year (encerramento do exercício, BE-INCR-SPED-APURACAO).
   * Posts a real closing entry zeroing Revenue/Expense against Retained Earnings (2.3.1).
   * Idempotent per (unitId, year) on the backend — a re-close returns the SAME entry, always
   * HTTP 201, with no flag distinguishing "closed now" from "already closed".
   */
  async closeExercise(unitId: string, year: number): Promise<JournalEntry> {
    const body: CloseExerciseInput = { unitId, year };
    const res = await apiClient.post<ApiEnvelope<JournalEntry>>('/accounting/closing/exercise', body);
    notify('Exercício encerrado.', 'success', 'Contabilidade');
    return res.data;
  },

  /** Transition a period to OPEN. `ownerUserId` (opcional): modo contador (F-GOV-7). */
  async openPeriod(periodId: string, unitId: string, ownerUserId?: string): Promise<AccountingPeriod> {
    // Sem tipo gerado: `openPeriod` lê `req.body.unitId` sem DTO Zod (GAP-MAP Nível 3, [ABERTO]);
    // `ownerUserId` tem o `GovernanceOwnerInput` gerado (`AccountantAssignmentDto.gen`).
    const body: { unitId: string } & GovernanceOwnerInput = ownerUserId ? { unitId, ownerUserId } : { unitId };
    const res = await apiClient.post<ApiEnvelope<AccountingPeriod>>(`/accounting/periods/${periodId}/open`, body);
    notify('Período aberto.', 'success', 'Contabilidade');
    return res.data;
  },

  /** Transition a period to SOFT_CLOSED. */
  async softClosePeriod(periodId: string, unitId: string, reason?: string): Promise<AccountingPeriod> {
    const body: ClosePeriodInput = { unitId, reason };
    const res = await apiClient.post<ApiEnvelope<AccountingPeriod>>(`/accounting/periods/${periodId}/soft-close`, body);
    notify('Período fechado (parcial).', 'success', 'Contabilidade');
    return res.data;
  },

  /** Transition a period to HARD_CLOSED (terminal). */
  async hardClosePeriod(periodId: string, unitId: string, reason?: string): Promise<AccountingPeriod> {
    const body: ClosePeriodInput = { unitId, reason };
    const res = await apiClient.post<ApiEnvelope<AccountingPeriod>>(`/accounting/periods/${periodId}/hard-close`, body);
    notify('Período fechado definitivamente.', 'success', 'Contabilidade');
    return res.data;
  },

  /** Transition a SOFT_CLOSED period back to OPEN. `ownerUserId` (opcional): modo contador (F-GOV-7). */
  async reopenPeriod(periodId: string, unitId: string, reason?: string, ownerUserId?: string): Promise<AccountingPeriod> {
    const body: ReopenPeriodInput = ownerUserId ? { unitId, periodId, reason, ownerUserId } : { unitId, periodId, reason };
    const res = await apiClient.post<ApiEnvelope<AccountingPeriod>>(`/accounting/periods/${periodId}/reopen`, body);
    notify('Período reaberto.', 'success', 'Contabilidade');
    return res.data;
  },

  // ── Financial statements (INCR-4) ───────────────────────────────────────────

  /** Balance sheet (Balanço Patrimonial). `asOf` omitido ⇒ o backend usa hoje no fuso do escopo. */
  async getBalanceSheet(unitId: string, asOf?: string): Promise<BalanceSheetReport> {
    const qs = buildQuery({ unitId, asOf });
    const res = await apiClient.get<ApiEnvelope<BalanceSheetReport>>(`/accounting/balance-sheet${qs}`);
    return res.data;
  },

  /** Income statement (DRE) year-to-date as of a given date. */
  async getIncomeStatement(unitId: string, asOf?: string): Promise<IncomeStatementReport> {
    const qs = buildQuery({ unitId, asOf });
    const res = await apiClient.get<ApiEnvelope<IncomeStatementReport>>(`/accounting/income-statement${qs}`);
    return res.data;
  },

  /** Cash flow statement (DFC, indirect method) year-to-date as of a given date. */
  async getCashFlow(unitId: string, asOf?: string): Promise<CashFlowStatementReport> {
    const qs = buildQuery({ unitId, asOf });
    const res = await apiClient.get<ApiEnvelope<CashFlowStatementReport>>(`/accounting/reports/cash-flow${qs}`);
    return res.data;
  },

  /** Comparative trial balance (balancete comparativo) between two as-of dates. */
  async getPeriodComparison(
    unitId: string,
    asOfCurrent: string,
    asOfPrevious: string,
  ): Promise<PeriodComparisonReport> {
    const qs = buildQuery({ unitId, asOfCurrent, asOfPrevious });
    const res = await apiClient.get<ApiEnvelope<PeriodComparisonReport>>(`/accounting/reports/period-comparison${qs}`);
    return res.data;
  },

  /** Daily journal (Livro Diário) — chronological entries within a date range. */
  async getDailyJournal(unitId: string, from: string, to: string): Promise<DailyJournalReport> {
    const qs = buildQuery({ unitId, from, to });
    const res = await apiClient.get<ApiEnvelope<DailyJournalReport>>(`/accounting/reports/daily-journal${qs}`);
    return res.data;
  },

  // ── Bank reconciliation (BE-INCR-7 / FE-INCR-7) ─────────────────────────────

  /**
   * Import a bank statement (CSV/XLSX) for a bank GL account. Multipart —
   * bypasses apiClient (JSON-only). ALL-OR-NOTHING parse; re-import of the same
   * file (sha256) is idempotent (`created: false`, nothing written).
   */
  async importBankStatement(params: ImportStatementParams, file: File): Promise<ImportStatementResult> {
    const form = new FormData();
    form.append('file', file);
    form.append('unitId', params.unitId);
    form.append('glAccountId', params.glAccountId);
    form.append('periodStart', params.periodStart);
    form.append('periodEnd', params.periodEnd);
    if (params.statementRef) form.append('statementRef', params.statementRef);
    if (params.openingBalanceCents !== undefined) {
      form.append('openingBalanceCents', String(params.openingBalanceCents));
    }
    if (params.closingBalanceCents !== undefined) {
      form.append('closingBalanceCents', String(params.closingBalanceCents));
    }
    if (params.format) form.append('format', params.format);
    const response = await apiFetch('/accounting/reconciliation/statements', { method: 'POST', body: form }); // the browser sets the multipart boundary
    if (!response.ok) throw await reconParseError(response);
    const res = (await response.json()) as ApiEnvelope<ImportStatementResult>;
    return res.data;
  },

  /** List imported bank statements for a unit (paginated, newest first). */
  async listBankStatements(unitId: string, page = 1, limit = 10): Promise<ListStatementsResult> {
    const qs = buildQuery({ unitId, page: String(page), limit: String(limit) });
    const res = await apiClient.get<ApiEnvelope<ListStatementsResult>>(`/accounting/reconciliation/statements${qs}`);
    return res.data;
  },

  /** List the lines of a statement (optional status filter), ordered by lineNumber asc. */
  async listStatementLines(
    statementId: string,
    unitId: string,
    status?: BankStatementLineStatus,
  ): Promise<ListStatementLinesResult> {
    const qs = buildQuery({ unitId, status });
    const res = await apiClient.get<ApiEnvelope<ListStatementLinesResult>>(
      `/accounting/reconciliation/statements/${encodeURIComponent(statementId)}/lines${qs}`,
    );
    return res.data;
  },

  /** Soft-delete a statement — blocked by the backend while any match is active. */
  async deleteBankStatement(statementId: string, unitId: string): Promise<{ id: string }> {
    const qs = buildQuery({ unitId });
    const res = await apiClient.delete<ApiEnvelope<{ id: string }>>(
      `/accounting/reconciliation/statements/${encodeURIComponent(statementId)}${qs}`,
    );
    notify('Extrato excluído.', 'success', 'Conciliação');
    return res.data;
  },

  /** Run the deterministic auto-match over a statement's UNMATCHED lines (D6). */
  async autoMatchStatement(statementId: string, unitId: string): Promise<AutoMatchSummary> {
    // Parse composto: o controller junta `statementId` do path ao body (D8).
    const body: Pick<AutoMatchStatementInput, 'unitId'> = { unitId };
    const res = await apiClient.post<ApiEnvelope<AutoMatchSummary>>(
      `/accounting/reconciliation/statements/${encodeURIComponent(statementId)}/auto-match`,
      body,
    );
    return res.data;
  },

  /** Ranked match suggestions for one UNMATCHED line (D6). */
  async getLineSuggestions(lineId: string, unitId: string): Promise<RankedSuggestion[]> {
    const qs = buildQuery({ unitId });
    const res = await apiClient.get<ApiEnvelope<RankedSuggestion[]>>(
      `/accounting/reconciliation/lines/${encodeURIComponent(lineId)}/suggestions${qs}`,
    );
    return res.data;
  },

  /** Mark/unmark a line as IGNORED (e.g. a fee to be posted separately via /post). */
  async setLineIgnored(lineId: string, unitId: string, ignored: boolean): Promise<{ id: string }> {
    // Parse composto: `statementLineId` vem do path (D8).
    const body: Pick<SetLineIgnoredInput, 'unitId' | 'ignored'> = { unitId, ignored };
    const res = await apiClient.post<ApiEnvelope<{ id: string }>>(
      `/accounting/reconciliation/lines/${encodeURIComponent(lineId)}/ignore`,
      body,
    );
    return res.data;
  },

  /** Manual match — link N postings to 1 statement line (D3 aggregation). */
  async createMatch(payload: ManualMatchInput): Promise<{ matchedPostings: number }> {
    const res = await apiClient.post<ApiEnvelope<{ matchedPostings: number }>>(
      '/accounting/reconciliation/matches',
      payload,
    );
    notify('Conciliação registrada.', 'success', 'Conciliação');
    return res.data;
  },

  /** Soft-undo of an active match (D7) — reverts Reconciled->Posted; trail preserved. */
  async unmatch(matchId: string, unitId: string, reason?: string): Promise<{ id: string }> {
    // Parse composto: `matchId` vem do path (D8).
    const body: Pick<UnmatchInput, 'unitId' | 'reason'> = reason ? { unitId, reason } : { unitId };
    const res = await apiClient.post<ApiEnvelope<{ id: string }>>(
      `/accounting/reconciliation/matches/${encodeURIComponent(matchId)}/unmatch`,
      body,
    );
    notify('Vínculo desfeito.', 'success', 'Conciliação');
    return res.data;
  },

  /** Pending report: UNMATCHED lines + bank postings with no active match (as-of). */
  async getPendingReport(query: {
    unitId: string;
    glAccountId: string;
    from?: string;
    to?: string;
  }): Promise<PendingReport> {
    const qs = buildQuery({
      unitId: query.unitId,
      glAccountId: query.glAccountId,
      from: query.from,
      to: query.to,
    });
    const res = await apiClient.get<ApiEnvelope<PendingReport>>(`/accounting/reconciliation/pending${qs}`);
    return res.data;
  },

  // ── Aging (INCR-AGING) ───────────────────────────────────────────────────────

  /** Aging report (posição por contraparte × faixa de vencimento) — read-only. */
  async getAging(query: AgingQuery): Promise<AgingReport> {
    const qs = buildQuery({ unitId: query.unitId, kind: query.kind, asOf: query.asOf });
    const res = await apiClient.get<ApiEnvelope<AgingReport>>(`/accounting/reports/aging${qs}`);
    return res.data;
  },

  // ── Cash Forecast (FE-INCR-CASH-FORECAST) ────────────────────────────────────

  /** Fluxo de caixa PROJETADO (horizonte fixo de 90 dias a partir de `asOf`) — read-only. */
  async getCashForecast(query: CashForecastQuery): Promise<CashForecastReport> {
    const qs = buildQuery({ unitId: query.unitId, asOf: query.asOf });
    const res = await apiClient.get<ApiEnvelope<CashForecastReport>>(`/accounting/reports/cash-forecast${qs}`);
    return res.data;
  },

  // ── Receipts (H2 passo 4) ────────────────────────────────────────────────────

  /**
   * Download the PDF receipt (comprovante) of a single posted journal entry —
   * `GET /accounting/journal-entries/:entryId/receipt` (puppeteer-rendered on the
   * backend). Binary response, so it bypasses `apiClient` like the other blob
   * downloads in this file.
   */
  async downloadReceipt(entryId: string, unitId: string): Promise<void> {
    const qs = buildQuery({ unitId });
    await reconStreamDownload(
      `/accounting/journal-entries/${encodeURIComponent(entryId)}/receipt${qs}`,
      `recibo-${entryId}.pdf`,
    );
  },

  /**
   * Download de um anexo de documento (XML/DANFSe da NFS-e — FE-INCR-DFE item 24) — `GET /accounting/attachments/:id`,
   * genérico por id + escopo (`DocumentAttachmentService.ts:195-205`). Mesma técnica do `downloadReceipt`.
   */
  async downloadDocumentAttachment(id: string, unitId: string, fileName: string): Promise<void> {
    const qs = buildQuery({ unitId });
    await reconStreamDownload(`/accounting/attachments/${encodeURIComponent(id)}${qs}`, fileName);
  },
};
