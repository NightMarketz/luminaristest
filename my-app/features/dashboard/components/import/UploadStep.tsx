import React, { useState } from 'react';
import { useTranslation } from 'next-i18next';
import { Button } from '../../../../components/ui/Button';
import type { CadastroImportJob, CadastroImportKind, CadastroImportMode } from '../../../../lib/services/cadastroImport.types';
import { BusyButton, CARD, Problem } from './shared';
import { isStopped, StoppedNotice } from './stock';
import { formatBRL } from '../../shared/utils/formatters';
import { todayLocal } from '../../category-views/inventory/lib/valuedStock';
import { duplicateOf, type CadastroImportState } from './useCadastroImport';

interface UploadStepProps {
  kind: CadastroImportKind;
  state: CadastroImportState;
  onUndo: (jobId: string) => void;
  onDiscard: (job: CadastroImportJob) => void;
  onGoToAdjustments?: () => void;
}

export function UploadStep({ kind, state, onUndo, onDiscard, onGoToAdjustments }: UploadStepProps) {
  const { t, i18n } = useTranslation('cadastro_import');
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<CadastroImportMode>('CREATE_AND_UPDATE');
  const isStock = kind === 'IMPORT_STOCK';
  // Mesmo padrão e regra do estoque inicial à mão: hoje no calendário de quem usa, obrigatória.
  const [date, setDate] = useState(() => todayLocal());
  const [dateMissing, setDateMissing] = useState(false);
  const { error, history, work, unitId, units } = state;
  const duplicate = duplicateOf(error);
  const busy = work !== null;
  const day = (iso: string) => new Date(iso).toLocaleDateString(i18n?.language ?? 'pt');
  const send = (force: boolean) => {
    if (!file) return;
    if (isStock && !date) {
      setDateMissing(true);
      return;
    }
    void state.upload(file, mode, force, isStock ? date : undefined);
  };

  return (
    <div className="space-y-4">
      {units.length > 1 ? (
        <label className="block text-sm font-semibold">
          {t('upload.unit_label')}
          <select
            value={unitId}
            onChange={(e) => state.changeUnit(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-2"
          >
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
      ) : (
        <p className="text-sm font-semibold">{t('upload.unit_fixed', { unit: units[0]?.name ?? '' })}</p>
      )}

      <div className={CARD}>
        <p className="text-sm mb-2">{t('upload.template_intro')}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void state.download('csv')}>{t('upload.template_csv')}</Button>
          <Button variant="secondary" onClick={() => void state.download('xlsx')}>{t('upload.template_xlsx')}</Button>
        </div>
      </div>

      <div className={`${CARD} space-y-3`}>
        {kind === 'IMPORT_CUSTOMERS' && (
          <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">{t('upload.personal_data')}</p>
        )}
        <label className="block text-sm font-semibold">
          {t('upload.file_label')}
          <input
            type="file"
            accept=".csv,.xlsx"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              if (error) state.reset();
            }}
            className="mt-1 block w-full max-w-full text-sm"
          />
        </label>
        {isStock ? (
          <label className="block text-sm font-semibold">
            {t('upload.date_label')}
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setDateMissing(false);
                if (error) state.reset();
              }}
              className="mt-1 block w-full sm:w-48 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-2"
            />
          </label>
        ) : (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={mode === 'CREATE_ONLY'}
              onChange={(e) => setMode(e.target.checked ? 'CREATE_ONLY' : 'CREATE_AND_UPDATE')}
            />
            {t('upload.create_only')}
          </label>
        )}
        {dateMissing && <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-300">{t('upload.date_required')}</p>}
        {file && (
          <BusyButton busy={busy} onClick={() => send(false)}>
            {work === 'upload' ? t('upload.sending') : t('upload.send')}
          </BusyButton>
        )}
      </div>

      {duplicate && file ? (
        <div role="alert" className={`${CARD} space-y-3`}>
          <p className="text-sm font-semibold">{t('duplicate.message', { date: day(duplicate.importedAt) })}</p>
          <div className="flex flex-wrap gap-2">
            {duplicate.remaining > 0 && (
              <BusyButton busy={busy} onClick={() => void state.openPrevious(duplicate.previousJobId)}>
                {t('duplicate.resume', { count: duplicate.remaining })}
              </BusyButton>
            )}
            <Button variant="secondary" onClick={() => send(true)}>{t('duplicate.force')}</Button>
            <Button variant="secondary" onClick={state.reset}>{t('actions.back')}</Button>
          </div>
        </div>
      ) : error && (
        <Problem error={error} onRetry={file ? () => send(false) : undefined} />
      )}

      <section aria-label={t('history.title')} className="space-y-2">
        <h4 className="text-sm font-black">{t('history.title')}</h4>
        {history.error && <Problem error={history.error} onRetry={() => state.loadHistory(history.page + 1)} />}
        {!history.loading && !history.error && history.items.length === 0 && (
          <p className="text-sm text-neutral-500">{t('history.empty')}</p>
        )}
        <ul className="space-y-2">
          {history.items.map((job) => {
            const resumable = (job.status === 'VALIDATED' || job.status === 'COMMITTING')
              && job.remaining > 0 && !job.personalDataPurged;
            const stopped = isStopped(job);
            const undoable = !stopped && job.committedRows > 0 && job.status !== 'UNDONE';
            const discardable = !stopped && job.status === 'VALIDATED' && job.committedRows === 0 && !job.personalDataPurged;
            const discarded = job.status === 'UNDONE' && job.undoneRows + job.keptRows === 0;
            return (
              <li key={job.id} className={CARD}>
                <p className="text-sm font-semibold break-all">{job.originalName}</p>
                <p className="text-sm text-neutral-500">
                  {day(job.createdAt)} · {t(`history.status.${stopped ? 'STOPPED' : discarded ? 'DISCARDED' : job.status}`)}
                  {/* parado: o job conta como gravada uma linha que o ajuste ainda não terminou */}
                  {!stopped && !discarded && ` · ${t('history.counts', { committed: job.committedRows, total: job.totalRows })}`}
                  {!stopped && job.stock?.totalCents != null && ` · ${formatBRL(job.stock.totalCents / 100)}`}
                </p>
                {stopped && <StoppedNotice job={job} onGoToAdjustments={onGoToAdjustments} />}
                {(resumable || undoable || discardable) && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {resumable && (
                      <Button variant="secondary" onClick={() => void state.openPrevious(job.id)}>{t('actions.continue')}</Button>
                    )}
                    {undoable && (
                      <Button variant="secondary" onClick={() => onUndo(job.id)}>{t('actions.undo')}</Button>
                    )}
                    {discardable && (
                      <Button variant="secondary" onClick={() => onDiscard(job)}>{t('actions.discard')}</Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {history.loading && <p role="status" className="text-sm text-neutral-500">{t('history.loading')}</p>}
        {!history.loading && history.items.length < history.total && (
          <Button variant="secondary" onClick={() => state.loadHistory(history.page + 1)}>{t('history.more')}</Button>
        )}
      </section>
    </div>
  );
}
