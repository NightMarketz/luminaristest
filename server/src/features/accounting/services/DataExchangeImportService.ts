/**
 * DataExchangeImportService — importação contábil (planilha). FIRST-CLASS PRISMA.
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: postEntry por grupo (sourceType='IMPORT_JOURNAL_ENTRIES' | 'ACCOUNTING_OPENING_BALANCE_IMPORT', sourceId = externalReference, ou `di:`+sha256(arquivo|entryKey; abertura: arquivo|opening, com `:n` a partir do 2º lançamento do mesmo arquivo) sem referência); gate de período dentro da tx
 *              teste: DataExchangeImportService.test.ts › "posts one entry per group with sourceId=externalReference"
 *   commit 2 — subrazão: linha VALID → COMMITTED + targetId=entryId (update por linha, sem tx) e status do job + auditoria num runTransaction próprio
 *              teste: [sem teste — GAP-MAP] (commit 2 falhando com razão intacto não é exercitado)
 *   reconcile — commit() de novo: só re-tenta linhas ainda VALID; postEntry deduplica por sourceId (também entre jobs do mesmo arquivo)
 *              teste: DataExchangeImportService.test.ts › "derives a stable sourceId across re-imports of the same file (cross-job idempotency)" (estabilidade do sourceId; dedup = PostingService)
 *              retry de job PARTIAL (só linhas VALID): [sem teste — GAP-MAP]
 *   depois — saldos iniciais: a guarda do dobro do estoque (EV-16, `OpeningOverlapService.settleUnit`), em transações próprias. Nunca
 *              lança: a importação já está feita, e o que parar fica na bandeja para a passada do reconcile
 *              teste: OpeningOverlapService.integration.test.ts › "critério 27: importa, nada é lançado e fica a pendência com o motivo; com data em mês aberto lança uma vez e a pendência fecha"
 *   fora da tx — arquivo-fonte salvo no storage antes do tx do upload (compensação TX-001 apaga o órfão)
 *              teste: [sem teste — GAP-MAP]
 */
import { createHash } from 'node:crypto';
import { AppError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import { logger } from '@/lib/logger';

const ENTRY_REVERSED_MESSAGE =
  'Este lançamento já foi importado e depois estornado, por isso não foi lançado de novo. Para lançá-lo outra vez, informe uma externalReference diferente na planilha.';

/** ERRO-CRU-AO-CLIENTE: `row.errorMessage` sai no DTO — o motivo de domínio passa; o resto fica só no log. */
function rowErrorMessage(e: unknown): string {
  if (e instanceof AppError) return e.message;
  logger.warn('Data exchange import: row failed with an internal error', { error: e });
  return 'Falha interna ao gravar a linha.';
}
import * as storage from '../../../lib/attachmentStorage';
import { parseTable, type SpreadsheetFormat } from '../../../lib/spreadsheet';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IDataExchangeRepository } from '../repositories/IDataExchangeRepository';
import type { AuditService } from '../../platform/public/audit';
import type { OpeningOverlapService } from './OpeningOverlapService';
import { OPENING_BALANCE_IMPORT_SOURCE_TYPE, type ImportKind, type ValidatedRow } from '../models/DataExchange.model';
import { validateImport, ImportHeaderError, type AccountLike } from './dataExchangeValidators';
import {
  toJobResponse,
  toRowResponse,
  type DataExchangeJobResponse,
  type DataExchangeRowResponse,
} from './dataExchangeMappers';

/** Uploaded file surface the service needs (a multer memory-storage file). */
export interface UploadedFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}

/** Minimal account read surface for validation — satisfied by PostingService. */
export interface IAccountReader {
  listAccounts(scope: AccountingScope): Promise<Array<{ id: string; code: string; acceptsEntries: boolean }>>;
}

/** Minimal write surface for commit — satisfied by PostingService. */
export interface IPoster {
  createAccount(
    scope: AccountingScope,
    dto: { code: string; name: string; nature: 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense'; acceptsEntries?: boolean; unitId: string },
  ): Promise<{ id: string; code: string }>;
  postEntry(
    scope: AccountingScope,
    input: {
      unitId: string; date: string; description: string; sourceType?: string; sourceId?: string; extemporaneousReason?: string;
      // BE-INCR-8: optional origin descriptor unfolded from the import (D6). externalRef is the
      // human document reference — kept SEPARATE from sourceId (the dedup key stays byte-identical).
      sourceDocument?: { externalRef?: string; documentDate?: string; description?: string; attachmentId?: string; rawJson?: string };
      lines: Array<{ accountCode: string; debitCents: number; creditCents: number }>;
    },
  ): Promise<{ id: string }>;
  findEntryStanding(scope: AccountingScope, sourceType: string, sourceId: string): Promise<{ standing: 'LIVE' | 'REVERSED' | 'REINSTATED' } | null>;
}

/** Minimal period read surface for the preview's ITG 2000 item 36 check — satisfied by AccountingPeriodRepository. */
export interface IPeriodReader {
  findByYearMonth(scope: AccountingScope, year: number, month: number): Promise<{ status: string; closedAt: Date | null } | null>;
}

/** XLSX files are ZIP-based (PK magic); everything else is treated as CSV/text. */
function sniffFormat(buffer: Buffer, name: string): SpreadsheetFormat {
  if (buffer[0] === 0x50 && buffer[1] === 0x4b) return 'xlsx';
  if (name.toLowerCase().endsWith('.xlsx')) return 'xlsx';
  return 'csv';
}

type NormalizedChart = { code: string; name: string; nature: 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense'; acceptsEntries: boolean };
type NormalizedLine = { accountCode: string; postingDate: string; description?: string; debitCents: number; creditCents: number; entryKey?: string; externalReference?: string; extemporaneousReason?: string };

/**
 * Import half of the accounting Data Exchange (BE-INCR-6). Two steps:
 *
 *  1. uploadAndValidate — parse CSV/XLSX, validate each row per kind, persist a VALIDATED
 *     job + its rows, and record `data_exchange.import_uploaded`. Advisory validation only.
 *  2. commit — for each VALID row/group, write through the canonical accounting services
 *     (createAccount / postEntry), which re-enforce the authoritative invariants (period
 *     gate, balance, leaf accounts) inside their own tx. Per-entry atomic, partial success.
 *
 * Never inserts ledger data directly. Cross-tenant access surfaces as NotFoundError.
 */
export class DataExchangeImportService {
  constructor(
    private readonly repo: IDataExchangeRepository,
    private readonly policy: IAccountingPolicy,
    private readonly audit: AuditService,
    private readonly accounts: IAccountReader,
    private readonly poster: IPoster,
    private readonly periods: IPeriodReader,
    private readonly openingOverlap: Pick<OpeningOverlapService, 'settleUnit'>,
  ) {}

  /** Job summary (scoped). */
  public async getJob(scope: AccountingScope, id: string): Promise<DataExchangeJobResponse> {
    if (!this.policy.canRead(scope)) throw new ForbiddenError('Não autorizado.');
    const job = await this.repo.findJobById(scope, id);
    if (!job) throw new NotFoundError('Job não encontrado.');
    return toJobResponse(job);
  }

  /** Rows of an import job (preview / error report), optionally filtered by status. */
  public async listRows(
    scope: AccountingScope,
    jobId: string,
    opts?: { status?: string },
  ): Promise<DataExchangeRowResponse[]> {
    if (!this.policy.canRead(scope)) throw new ForbiddenError('Não autorizado.');
    const job = await this.repo.findJobById(scope, jobId);
    if (!job) throw new NotFoundError('Job não encontrado.');
    const rows = await this.repo.findRowsByJob(scope, jobId, opts);
    return rows.map(toRowResponse);
  }

  /** Parse + validate an uploaded file, persisting a staged (VALIDATED) job. */
  public async uploadAndValidate(
    scope: AccountingScope,
    kind: ImportKind,
    file: UploadedFile,
    extemporaneousReason?: string,
  ): Promise<DataExchangeJobResponse> {
    if (!this.policy.canManage(scope)) {
      throw new ForbiddenError('Não autorizado a importar dados contábeis.');
    }
    if (extemporaneousReason !== undefined && kind === 'IMPORT_CHART_OF_ACCOUNTS') {
      throw new ValidationError('A razão do registro extemporâneo só vale para lançamentos e saldos iniciais.');
    }

    const format = sniffFormat(file.buffer, file.originalname);
    const table = await parseTable(file.buffer, format);
    const accountList: AccountLike[] = (await this.accounts.listAccounts(scope)).map((a) => ({
      code: a.code,
      acceptsEntries: a.acceptsEntries,
    }));

    let validated;
    try {
      validated = validateImport(kind, table, accountList);
    } catch (e) {
      if (e instanceof ImportHeaderError) throw new ValidationError(e.message);
      throw e;
    }
    if (kind === 'IMPORT_JOURNAL_ENTRIES' || kind === 'IMPORT_OPENING_BALANCES') {
      await this.applyExtemporaneousReason(scope, kind, validated, extemporaneousReason?.trim() || undefined);
    }

    const validRows = validated.filter((r) => r.status === 'VALID').length;
    const invalidRows = validated.length - validRows;
    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    const mimeType = format === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv';

    const job = await this.repo.createJob({
      userId: scope.ownerUserId,
      unitId: scope.unitId,
      direction: 'IMPORT',
      kind,
      status: 'VALIDATED',
      requestedById: scope.actorUserId,
      originalName: file.originalname,
      mimeType,
      sizeBytes: file.buffer.length,
      sha256,
      totalRows: validated.length,
      validRows,
      invalidRows,
    });

    const { storageKey } = await storage.saveFile(
      scope.ownerUserId, scope.unitId, job.id, file.originalname || 'import', file.buffer,
    );

    try {
      const updated = await this.repo.runTransaction(async (tx) => {
        const j = await this.repo.updateJob(scope, job.id, { storageKey }, tx);
        await this.repo.createRows(
          validated.map((r) => ({ ...r, userId: scope.ownerUserId, unitId: scope.unitId, jobId: job.id })),
          tx,
        );
        await this.audit.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: 'data_exchange.import_uploaded',
          targetType: 'data_exchange_job',
          targetId: job.id,
          payload: { jobId: job.id, kind, direction: 'IMPORT', sha256, totalRows: String(validated.length), validRows: String(validRows), invalidRows: String(invalidRows) },
        });
        return j;
      });
      return toJobResponse(updated);
    } catch (e) {
      // TX-001 compensation: the source file was written before the tx — drop the orphan.
      await storage.deleteFile(storageKey);
      throw e;
    }
  }

  /**
   * Commit the VALID rows of a staged import. Idempotent: rows already COMMITTED are skipped
   * (re-commit retries only still-VALID rows); postEntry dedups on (sourceType, sourceId).
   */
  public async commit(scope: AccountingScope, jobId: string): Promise<DataExchangeJobResponse> {
    if (!this.policy.canManage(scope)) {
      throw new ForbiddenError('Não autorizado a confirmar importação contábil.');
    }
    const job = await this.repo.findJobById(scope, jobId);
    if (!job || job.direction !== 'IMPORT') throw new NotFoundError('Job de importação não encontrado.');
    if (job.status === 'COMMITTED') return toJobResponse(job);

    const validRows = await this.repo.findRowsByJob(scope, jobId, { status: 'VALID' });

    let committed = 0;
    let failedCount = 0;
    const kind = job.kind as ImportKind;

    if (kind === 'IMPORT_CHART_OF_ACCOUNTS') {
      const existing = new Set((await this.accounts.listAccounts(scope)).map((a) => a.code));
      for (const row of validRows) {
        const n = JSON.parse(row.normalizedJson as string) as NormalizedChart;
        if (existing.has(n.code)) {
          await this.repo.updateRow(scope, row.id, { status: 'SKIPPED', errorCode: 'ACCOUNT_EXISTS', errorMessage: 'Conta já existe — não atualizada nesta versão.' });
          continue;
        }
        try {
          const acc = await this.poster.createAccount(scope, {
            code: n.code, name: n.name, nature: n.nature, acceptsEntries: n.acceptsEntries, unitId: scope.unitId,
          });
          existing.add(n.code);
          await this.repo.updateRow(scope, row.id, { status: 'COMMITTED', targetType: 'ACCOUNT', targetId: acc.id, errorCode: null, errorMessage: null });
          committed++;
        } catch (e) {
          failedCount++;
          await this.repo.updateRow(scope, row.id, { errorCode: 'CREATE_FAILED', errorMessage: rowErrorMessage(e) });
        }
      }
    } else if (kind === 'IMPORT_OPENING_BALANCES') {
      // fileSha for the deterministic sourceId: job.sha256 is always set at upload; `?? job.id`
      // is a dead-defensive fallback for the nullable schema type (never hit on a real upload).
      const r = await this.commitOpeningBalances(scope, job.sha256 ?? job.id, validRows);
      committed = r.committed;
      failedCount = r.failed;
    } else if (kind === 'IMPORT_JOURNAL_ENTRIES') {
      const r = await this.commitJournalEntries(scope, validRows, job.sha256 ?? job.id);
      committed = r.committed;
      failedCount = r.failed;
    }

    // COMMITTED = everything landed; PARTIAL = some rows failed but are still VALID (a later
    // commit() retries only those); FAILED = nothing landed. Retrying is safe because both journal
    // and opening-balance sourceIds are deterministic — a re-commit never double-posts. Only a
    // fully COMMITTED job short-circuits (see the guard above), so PARTIAL/FAILED stay retryable.
    const status = failedCount === 0 ? 'COMMITTED' : committed > 0 ? 'PARTIAL' : 'FAILED';
    // Audit label tracks the derived STATUS, not `committed > 0` — otherwise an idempotent
    // all-skipped re-import (0 committed, 0 failed → COMMITTED) would falsely log import_failed.
    const succeeded = status !== 'FAILED';
    const updated = await this.repo.runTransaction(async (tx) => {
      const j = await this.repo.updateJob(scope, job.id, {
        status, committedRows: committed, committedById: scope.actorUserId, committedAt: new Date(),
      }, tx);
      await this.audit.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: succeeded ? 'data_exchange.import_committed' : 'data_exchange.import_failed',
        targetType: 'data_exchange_job',
        targetId: job.id,
        payload: succeeded
          ? { jobId: job.id, kind, direction: 'IMPORT', sha256: job.sha256 ?? '', totalRows: String(job.totalRows), validRows: String(job.validRows), invalidRows: String(job.invalidRows), committedRows: String(committed) }
          : { jobId: job.id, kind, direction: 'IMPORT', errorCode: 'COMMIT_FAILED' },
      });
      return j;
    });
    const openingGuard =
      kind === 'IMPORT_OPENING_BALANCES' && committed > 0 ? (await this.openingOverlap.settleUnit(scope)).guard : undefined;
    return { ...toJobResponse(updated), ...(openingGuard && { openingGuard }) };
  }

  /**
   * Opening balances commit as ONE balanced entry (all-or-nothing). Idempotent on FILE CONTENT while the entry stands:
   * the sourceId is derived from the file's sha256, so re-uploading the same file as a NEW job
   * dedups on the (userId,unitId,sourceType,sourceId) @@unique instead of double-posting. The old
   * `sourceId = jobId` keyed on the per-upload jobId, so a re-upload (new job → new jobId) never
   * collided — mirroring the reference-less journal double-post fixed for IMPORT_JOURNAL_ENTRIES.
   */
  private async commitOpeningBalances(
    scope: AccountingScope,
    fileSha: string,
    validRows: Awaited<ReturnType<IDataExchangeRepository['findRowsByJob']>>,
  ): Promise<{ committed: number; failed: number }> {
    if (validRows.length === 0) return { committed: 0, failed: 0 };
    const lines = validRows.map((row) => {
      const n = JSON.parse(row.normalizedJson as string) as NormalizedLine;
      return { accountCode: n.accountCode, debitCents: n.debitCents, creditCents: n.creditCents };
    });
    const first = JSON.parse(validRows[0].normalizedJson as string) as NormalizedLine;

    try {
      const entry = await this.poster.postEntry(scope, {
        unitId: scope.unitId,
        date: first.postingDate,
        description: 'Saldos iniciais (importação)',
        sourceType: OPENING_BALANCE_IMPORT_SOURCE_TYPE,
        extemporaneousReason: first.extemporaneousReason,
        sourceId: await this.openingSourceId(scope, fileSha),
        lines,
      });
      for (const row of validRows) {
        await this.repo.updateRow(scope, row.id, { status: 'COMMITTED', targetType: 'JOURNAL_ENTRY', targetId: entry.id, errorCode: null, errorMessage: null });
      }
      return { committed: validRows.length, failed: 0 };
    } catch (e) {
      // Surface WHY on every row (commonly a closed period) instead of swallowing it in a
      // bare .catch — otherwise the most-used import's failure is opaque. Rows stay VALID
      // (only errorCode/message set), so a re-commit retries once the period is opened.
      for (const row of validRows) {
        await this.repo.updateRow(scope, row.id, { errorCode: 'POST_FAILED', errorMessage: rowErrorMessage(e) });
      }
      return { committed: 0, failed: validRows.length };
    }
  }

  /**
   * Deterministic on file content, mirroring journalSourceId — re-upload of identical bytes dedups on the @@unique. A reversed entry keeps
   * its key, so the file whose entry was reversed takes the next one (`…:2`, `…:3`); reusing the key would return the reversed entry as if
   * it had been imported. Two commits at once read the same next key and the @@unique lets one post.
   */
  private async openingSourceId(scope: AccountingScope, fileSha: string): Promise<string> {
    const base = 'di:' + createHash('sha256').update(`${fileSha}|opening`).digest('hex').slice(0, 40);
    for (let n = 1; ; n += 1) {
      const sourceId = n === 1 ? base : `${base}:${n}`;
      const found = await this.poster.findEntryStanding(scope, OPENING_BALANCE_IMPORT_SOURCE_TYPE, sourceId);
      if (found?.standing !== 'REVERSED') return sourceId;
    }
  }

  /** Journal entries commit one postEntry per entryKey group; per-group atomic, partial success. */
  private async commitJournalEntries(
    scope: AccountingScope,
    validRows: Awaited<ReturnType<IDataExchangeRepository['findRowsByJob']>>,
    fileSha: string,
  ): Promise<{ committed: number; failed: number }> {
    const groups = new Map<string, typeof validRows>();
    for (const row of validRows) {
      const key = row.groupKey ?? `__row_${row.rowNumber}`;
      (groups.get(key) ?? groups.set(key, []).get(key)!).push(row);
    }

    let committed = 0;
    let failed = 0;
    for (const [key, group] of groups) {
      const parsed = group.map((r) => JSON.parse(r.normalizedJson as string) as NormalizedLine);
      const head = parsed[0];
      try {
        // BE-INCR-8 (D6): the human externalReference is UNFOLDED into the origin descriptor
        // (SourceDocument.externalRef) instead of being conflated with the dedup key. `sourceId`
        // stays BYTE-IDENTICAL — journalSourceId still folds externalReference internally, so the
        // T7 idempotency of the import does not change; externalRef is now ALSO carried, first-
        // class and searchable, and two documents sharing an externalRef under different sourceIds
        // no longer collide.
        const externalRef = head.externalReference?.trim() || undefined;
        const sourceId = this.journalSourceId(fileSha, key, head.externalReference);
        // postEntry dedups on this key even when the entry it finds was reversed: the row would read COMMITTED with nothing
        // standing in the ledger. Unlike the opening balance, one row among many is refused, not reposted (cab1).
        const found = await this.poster.findEntryStanding(scope, 'IMPORT_JOURNAL_ENTRIES', sourceId);
        if (found?.standing === 'REVERSED') throw new ValidationError(ENTRY_REVERSED_MESSAGE);
        const entry = await this.poster.postEntry(scope, {
          unitId: scope.unitId,
          date: head.postingDate,
          description: head.description ?? 'Lançamento importado',
          sourceType: 'IMPORT_JOURNAL_ENTRIES',
          extemporaneousReason: head.extemporaneousReason,
          sourceId,
          sourceDocument: {
            externalRef,
            description: head.description ?? 'Lançamento importado',
            documentDate: head.postingDate,
          },
          lines: parsed.map((n) => ({ accountCode: n.accountCode, debitCents: n.debitCents, creditCents: n.creditCents })),
        });
        for (const row of group) {
          await this.repo.updateRow(scope, row.id, { status: 'COMMITTED', targetType: 'JOURNAL_ENTRY', targetId: entry.id, errorCode: null, errorMessage: null });
        }
        committed += group.length;
      } catch (e) {
        failed += group.length;
        for (const row of group) {
          await this.repo.updateRow(scope, row.id, { errorCode: 'POST_FAILED', errorMessage: rowErrorMessage(e) });
        }
      }
    }
    return { committed, failed };
  }

  /**
   * ITG 2000 (R1) item 36 na prévia (dono, chat, 04/11: a importação exige a razão). Com a razão do job, ela vai em cada
   * linha válida e o commit a repassa ao postEntry. Sem ela, o lançamento (grupo do entryKey; nos saldos iniciais, o
   * arquivo inteiro) com data num período fechado e reaberto sai INVÁLIDO já aqui, antes do commit. O gate autoritativo
   * continua no postEntry (período fechado e reaberto depois do upload → POST_FAILED no commit).
   */
  private async applyExtemporaneousReason(
    scope: AccountingScope,
    kind: ImportKind,
    rows: ValidatedRow[],
    reason: string | undefined,
  ): Promise<void> {
    const valid = rows.filter((r) => r.status === 'VALID');
    if (reason) {
      for (const r of valid) r.normalizedJson = JSON.stringify({ ...JSON.parse(r.normalizedJson as string), extemporaneousReason: reason });
      return;
    }
    const keyOf = (r: ValidatedRow) => (kind === 'IMPORT_OPENING_BALANCES' ? '*' : r.groupKey ?? `__row_${r.rowNumber}`);
    const reopened = new Map<string, boolean>();
    const hit = new Set<string>();
    for (const r of valid) {
      const ym = (JSON.parse(r.normalizedJson as string) as NormalizedLine).postingDate.slice(0, 7);
      if (!reopened.has(ym)) {
        const period = await this.periods.findByYearMonth(scope, Number(ym.slice(0, 4)), Number(ym.slice(5, 7)));
        reopened.set(ym, period?.status === 'OPEN' && period.closedAt != null);
      }
      if (reopened.get(ym)) hit.add(keyOf(r));
    }
    for (const r of valid) {
      if (!hit.has(keyOf(r))) continue;
      r.status = 'INVALID';
      r.errorCode = 'EXTEMPORANEOUS_REASON_REQUIRED';
      r.errorMessage = 'Data em período já fechado e reaberto: informe a razão do registro extemporâneo no job (ITG 2000, item 36).';
      r.field = 'postingDate';
      r.normalizedJson = null;
    }
  }

  /**
   * Deterministic idempotency key for an imported journal entry (ACC blocker fix). Uses the
   * user's stable externalReference when present (D1); otherwise a content hash of the FILE
   * (sha256) + entryKey. This closes the silent double-post: with the old `|| undefined`, a
   * reference-less entry posted with a NULL sourceId — which never collides on the
   * (userId,unitId,sourceType,sourceId) @@unique (NULL is distinct in SQLite) — so re-
   * uploading the same file as a NEW job doubled every reference-less entry. A file+entryKey
   * hash makes re-import of identical bytes dedup correctly, with no burden on the user.
   */
  private journalSourceId(fileSha: string, entryKey: string, externalRef?: string): string {
    const ref = externalRef?.trim();
    if (ref) return ref;
    return 'di:' + createHash('sha256').update(`${fileSha}|${entryKey}`).digest('hex').slice(0, 40);
  }
}
