// React default import: tsconfig uses jsx:"preserve", so vitest/esbuild transforms JSX with the
// classic runtime and needs React in scope (same pattern as crm/ui/StatusBadge, the tested precedent).
import React, { useRef, useState } from 'react';
import { useTranslation } from 'next-i18next';
import { FiUploadCloud, FiDownload, FiCheckCircle, FiAlertTriangle, FiRefreshCw } from 'react-icons/fi';
import {
  dataExchangeService,
  type ImportKind,
  type ExportKind,
  type SpreadsheetFormat,
  type DataExchangeJob,
  type DataExchangeRow,
} from '../../../lib/services/dataExchange.service';
import { resolveError } from '../lib/resolveError';

const IMPORT_KINDS: Array<{ id: ImportKind; labelKey: string; labelPt: string }> = [
  { id: 'IMPORT_CHART_OF_ACCOUNTS', labelKey: 'importExport.importKind.chartOfAccounts', labelPt: 'Plano de Contas' },
  { id: 'IMPORT_OPENING_BALANCES', labelKey: 'importExport.importKind.openingBalances', labelPt: 'Saldos Iniciais' },
  { id: 'IMPORT_JOURNAL_ENTRIES', labelKey: 'importExport.importKind.journalEntries', labelPt: 'Lançamentos' },
];

const EXPORT_KINDS: Array<{ id: ExportKind; labelKey: string; labelPt: string }> = [
  { id: 'EXPORT_TRIAL_BALANCE', labelKey: 'importExport.exportKind.trialBalance', labelPt: 'Balancete' },
  { id: 'EXPORT_GENERAL_LEDGER', labelKey: 'importExport.exportKind.generalLedger', labelPt: 'Razão' },
  { id: 'EXPORT_BALANCE_SHEET', labelKey: 'importExport.exportKind.balanceSheet', labelPt: 'Balanço Patrimonial' },
  { id: 'EXPORT_INCOME_STATEMENT', labelKey: 'importExport.exportKind.incomeStatement', labelPt: 'DRE' },
];

const inputClass =
  'rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-emerald-500 focus:outline-none disabled:opacity-50';


/**
 * Status → badge classes (COMMITTED green, PARTIAL amber, FAILED red, else neutral).
 * A COMMITTED/VALIDATED job with validation-rejected rows goes amber too: those rows never
 * enter validRows, so the backend status is legitimately COMMITTED — but a green badge next
 * to "Inválidas: N" reads as fully clean when it wasn't (FE-INCR6 J2).
 */
export function statusBadge(status: string, invalidRows = 0): string {
  if (status === 'COMMITTED' || status === 'VALIDATED') {
    return invalidRows > 0 ? 'bg-amber-600/15 text-amber-400' : 'bg-emerald-600/15 text-emerald-400';
  }
  if (status === 'PARTIAL') return 'bg-amber-600/15 text-amber-400';
  if (status === 'FAILED') return 'bg-red-600/15 text-red-400';
  return 'bg-neutral-700/40 text-neutral-300';
}

const ROWS_PER_PAGE = 200;

/** O servidor deixa a linha que falhou ao gravar como VALID, com o motivo, para uma nova tentativa. */
const notSaved = (r: DataExchangeRow) => r.status === 'VALID' && Boolean(r.errorMessage);

/**
 * Linhas da tabela: as que têm motivo, com as recusadas ao confirmar primeiro (as inválidas o usuário já viu na
 * prévia). Sem nenhuma, todas.
 */
function rowsToShow(rows: DataExchangeRow[]): DataExchangeRow[] {
  const others = rows.filter((r) => !notSaved(r) && (r.status === 'INVALID' || Boolean(r.errorMessage)));
  const withReason = [...rows.filter(notSaved), ...others];
  return withReason.length > 0 ? withReason : rows;
}

export function ImportExportPanel({
  unitId,
  onCommitSuccess,
}: {
  unitId: string;
  /** Fired after a commit writes rows — lets the parent refetch the (already-mounted) Balancete (FE-INCR6 W1). */
  onCommitSuccess?: () => void;
}) {
  const { t } = useTranslation('accounting');
  const genericError = () => t('importExport.error.generic', 'Ocorreu um erro. Tente novamente.');
  const fileRef = useRef<HTMLInputElement>(null);

  // Import state
  const [importKind, setImportKind] = useState<ImportKind>('IMPORT_JOURNAL_ENTRIES');
  const [templateFormat, setTemplateFormat] = useState<SpreadsheetFormat>('csv');
  // ITG 2000 item 36 — razão do registro extemporâneo do job (lançamentos e saldos iniciais em período reaberto).
  const [extemporaneousReason, setExtemporaneousReason] = useState('');
  // O plano de contas não lança nada: o servidor recusa a razão nesse tipo.
  const postsEntries = importKind !== 'IMPORT_CHART_OF_ACCOUNTS';
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [job, setJob] = useState<DataExchangeJob | null>(null);
  const [rows, setRows] = useState<DataExchangeRow[]>([]);
  const [rowLimit, setRowLimit] = useState(ROWS_PER_PAGE);
  const [rowsFailed, setRowsFailed] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Export state
  const [exportKind, setExportKind] = useState<ExportKind>('EXPORT_TRIAL_BALANCE');
  const [exportFormat, setExportFormat] = useState<SpreadsheetFormat>('xlsx');
  const [asOf, setAsOf] = useState('');
  const [accountCode, setAccountCode] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const needsAsOf = exportKind === 'EXPORT_BALANCE_SHEET' || exportKind === 'EXPORT_INCOME_STATEMENT';
  // Balancete: a Data é opcional (sem ela o servidor exporta sem período), mas é ela que dá o período do
  // artefato — sem asOf o balancete não entra nos extras do pacote do contador (H2 19-1).
  const showsAsOf = needsAsOf || exportKind === 'EXPORT_TRIAL_BALANCE';
  const needsAccount = exportKind === 'EXPORT_GENERAL_LEDGER';

  async function refreshRows(jobId: string) {
    setRowsFailed(false);
    setRowLimit(ROWS_PER_PAGE);
    try {
      setRows(await dataExchangeService.getRows(jobId, unitId));
    } catch {
      // A lista antiga não tem o resultado novo: some, para não passar por ele.
      setRows([]);
      setRowsFailed(true);
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file
    if (!file) return;
    setUploading(true);
    setImportError(null);
    setJob(null);
    setRows([]);
    setRowsFailed(false);
    try {
      const created = await dataExchangeService.importFile(importKind, unitId, file, (postsEntries && extemporaneousReason.trim()) || undefined);
      setJob(created);
      await refreshRows(created.id);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 415) setImportError(t('importExport.error.invalidFile', 'Arquivo inválido — envie CSV ou XLSX.'));
      else if (status === 413) setImportError(t('importExport.error.fileTooLarge', 'Arquivo muito grande.'));
      else setImportError(resolveError(err, genericError()));
    } finally {
      setUploading(false);
    }
  }

  async function handleCommit() {
    if (!job) return;
    setCommitting(true);
    setImportError(null);
    try {
      const result = await dataExchangeService.commit(job.id, unitId);
      setJob(result);
      await refreshRows(result.id);
      // Only a commit that actually wrote rows changes the ledger views.
      if (result.committedRows > 0) onCommitSuccess?.();
    } catch (err) {
      setImportError(resolveError(err, genericError()));
    } finally {
      setCommitting(false);
    }
  }

  async function handleTemplate() {
    setImportError(null);
    try {
      await dataExchangeService.downloadTemplate(importKind, unitId, templateFormat);
    } catch (err) {
      setImportError(resolveError(err, genericError()));
    }
  }

  async function handleExport() {
    setExportError(null);
    if (needsAsOf && !asOf) {
      setExportError(t('importExport.error.asOfRequired', 'Informe a data (asOf) para BP/DRE.'));
      return;
    }
    if (needsAccount && !accountCode) {
      setExportError(t('importExport.error.accountRequired', 'Informe o código da conta para o Razão.'));
      return;
    }
    setExporting(true);
    try {
      const fileName = `${exportKind.toLowerCase()}.${exportFormat}`;
      await dataExchangeService.exportAndDownload(
        {
          kind: exportKind,
          format: exportFormat,
          unitId,
          asOf: showsAsOf && asOf ? asOf : undefined,
          accountCode: needsAccount ? accountCode : undefined,
        },
        fileName,
      );
    } catch (err) {
      setExportError(resolveError(err, genericError()));
    } finally {
      setExporting(false);
    }
  }

  const committable = job !== null && job.validRows > 0 && job.status !== 'COMMITTED';
  // Gravação em parte: só as linhas ainda VALID serão tentadas de novo. `validRows` é o total do arquivo, e sem a lista de
  // linhas (falha ao carregar) é o que há para mostrar.
  const pendingRows = job === null || rowsFailed || rows.length === 0 ? job?.validRows ?? 0 : rows.filter((r) => r.status === 'VALID').length;
  const previewRows = rowsToShow(rows);
  const notSavedCount = rows.filter(notSaved).length;

  return (
    <div className="space-y-8">
      {/* ── Importação ─────────────────────────────────────────────────────── */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-5">
        <h2 className="mb-1 text-lg font-semibold text-neutral-200">{t('importExport.import.title', 'Importação')}</h2>
        <p className="mb-4 text-sm text-neutral-500">
          {t('importExport.import.description', 'Envie um CSV/XLSX, revise a validação e confirme. Nada é gravado até você confirmar.')}
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-neutral-400">
            {t('importExport.import.typeLabel', 'Tipo')}
            <select value={importKind} onChange={(e) => setImportKind(e.target.value as ImportKind)} className={inputClass}>
              {IMPORT_KINDS.map((k) => (
                <option key={k.id} value={k.id}>{t(k.labelKey, k.labelPt)}</option>
              ))}
            </select>
          </label>

          <select value={templateFormat} onChange={(e) => setTemplateFormat(e.target.value as SpreadsheetFormat)} className={inputClass}>
            <option value="csv">CSV</option>
            <option value="xlsx">XLSX</option>
          </select>
          <button
            type="button"
            onClick={handleTemplate}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm font-medium text-neutral-200 transition-colors hover:bg-neutral-700"
          >
            <FiDownload size={15} /> {t('importExport.import.downloadTemplate', 'Baixar modelo')}
          </button>

          {postsEntries && (
            <label htmlFor="import-extemporaneous-reason" className="flex items-center gap-2 text-sm text-neutral-400">
              {t('journalEntryModal.field.extemporaneousReason', 'Razão do registro extemporâneo')}
              <input
                id="import-extemporaneous-reason"
                type="text"
                value={extemporaneousReason}
                onChange={(e) => setExtemporaneousReason(e.target.value)}
                title={t('journalEntryModal.field.extemporaneousReasonHelp', 'Opcional. Exigida quando a data cai num período que já foi fechado.')}
                className={inputClass}
              />
            </label>
          )}

          <input ref={fileRef} type="file" accept=".csv,.xlsx" onChange={handleFileSelected} className="hidden" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50"
          >
            <FiUploadCloud size={16} /> {uploading ? t('importExport.import.uploading', 'Enviando…') : t('importExport.import.selectFile', 'Selecionar arquivo')}
          </button>
        </div>

        {importError && (
          <div className="mt-4 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">
            {importError}
          </div>
        )}

        {job && (
          <div className="mt-5">
            <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${statusBadge(job.status, job.invalidRows)}`}>
                {(job.status === 'COMMITTED' || job.status === 'VALIDATED') && job.invalidRows === 0 ? <FiCheckCircle size={13} /> : <FiAlertTriangle size={13} />}
                {job.status}
              </span>
              <span className="text-neutral-400">{t('importExport.stats.total', 'Total:')} <strong className="text-neutral-200">{job.totalRows}</strong></span>
              <span className="text-emerald-400">{t('importExport.stats.valid', 'Válidas:')} <strong>{job.validRows}</strong></span>
              <span className="text-red-400">{t('importExport.stats.invalid', 'Inválidas:')} <strong>{job.invalidRows}</strong></span>
              {job.committedRows > 0 && <span className="text-neutral-300">{t('importExport.stats.committed', 'Gravadas:')} <strong>{job.committedRows}</strong></span>}
              {notSavedCount > 0 && <span className="text-red-400">{t('importExport.stats.notSaved', 'Não gravadas:')} <strong>{notSavedCount}</strong></span>}
            </div>

            {rowsFailed && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">
                {t('importExport.error.rowsFailed', 'Não foi possível carregar o resultado de cada linha.')}
                <button type="button" onClick={() => refreshRows(job.id)} className="font-semibold underline hover:text-red-200">
                  {t('importExport.table.retry', 'Tentar de novo')}
                </button>
              </div>
            )}

            {previewRows.length > 0 && (
              <div className="overflow-x-auto rounded-2xl border border-neutral-800">
                <table className="w-full text-left text-sm">
                  <thead className="bg-neutral-900 text-xs uppercase text-neutral-500">
                    <tr>
                      <th className="px-3 py-2">{t('importExport.table.row', 'Linha')}</th>
                      <th className="px-3 py-2">{t('importExport.table.status', 'Status')}</th>
                      <th className="px-3 py-2">{t('importExport.table.field', 'Campo')}</th>
                      <th className="px-3 py-2">{t('importExport.table.error', 'Erro')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800">
                    {previewRows.slice(0, rowLimit).map((r) => (
                      <tr key={r.rowNumber} className="text-neutral-300">
                        <td className="px-3 py-2 tabular-nums">{r.rowNumber}</td>
                        <td className="px-3 py-2">
                          <span className={`rounded-full px-2 py-0.5 text-xs ${statusBadge(notSaved(r) ? 'FAILED' : r.status)}`}>
                            {notSaved(r) ? t('importExport.table.notSaved', 'Não gravada') : r.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-neutral-400">{r.field ?? '—'}</td>
                        <td className="px-3 py-2 text-neutral-400">{r.errorMessage ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {previewRows.length > rowLimit && (
                  <div className="flex flex-wrap items-center gap-3 bg-neutral-900 px-3 py-2 text-xs text-neutral-500">
                    {t('importExport.table.showingLimited', 'Mostrando {{shown}} de {{total}} linhas.', { shown: rowLimit, total: previewRows.length })}
                    <button type="button" onClick={() => setRowLimit((n) => n + ROWS_PER_PAGE)} className="font-semibold text-emerald-400 hover:text-emerald-300">
                      {t('importExport.table.showMore', 'Mostrar mais linhas')}
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleCommit}
              disabled={!committable || committing}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 active:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {committing ? <FiRefreshCw className="animate-spin" size={16} /> : <FiCheckCircle size={16} />}
              {committing
                ? t('importExport.import.committing', 'Confirmando…')
                : t('importExport.import.confirm', 'Confirmar importação ({{count}})', { count: pendingRows })}
            </button>
          </div>
        )}
      </section>

      {/* ── Exportação ─────────────────────────────────────────────────────── */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-5">
        <h2 className="mb-1 text-lg font-semibold text-neutral-200">{t('importExport.export.title', 'Exportação')}</h2>
        <p className="mb-4 text-sm text-neutral-500">{t('importExport.export.description', 'Baixe relatórios em CSV ou XLSX.')}</p>

        <div className="flex flex-wrap items-end gap-3">
          <label className="flex items-center gap-2 text-sm text-neutral-400">
            {t('importExport.export.reportLabel', 'Relatório')}
            <select value={exportKind} onChange={(e) => setExportKind(e.target.value as ExportKind)} className={inputClass}>
              {EXPORT_KINDS.map((k) => (
                <option key={k.id} value={k.id}>{t(k.labelKey, k.labelPt)}</option>
              ))}
            </select>
          </label>

          {showsAsOf && (
            <label className="flex items-center gap-2 text-sm text-neutral-400">
              {t('importExport.export.dateLabel', 'Data')}
              <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} className={inputClass} />
            </label>
          )}
          {needsAccount && (
            <label className="flex items-center gap-2 text-sm text-neutral-400">
              {t('importExport.export.accountLabel', 'Conta')}
              <input type="text" value={accountCode} onChange={(e) => setAccountCode(e.target.value)} placeholder="1.1.1.01" className={inputClass} />
            </label>
          )}

          <select value={exportFormat} onChange={(e) => setExportFormat(e.target.value as SpreadsheetFormat)} className={inputClass}>
            <option value="csv">CSV</option>
            <option value="xlsx">XLSX</option>
          </select>

          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50"
          >
            <FiDownload size={16} /> {exporting ? t('importExport.export.exporting', 'Exportando…') : t('importExport.export.submit', 'Exportar')}
          </button>
        </div>

        {exportError && (
          <div className="mt-4 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">
            {exportError}
          </div>
        )}
      </section>
    </div>
  );
}
