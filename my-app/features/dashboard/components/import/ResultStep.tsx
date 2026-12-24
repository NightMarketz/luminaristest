import React from 'react';
import { useTranslation } from 'next-i18next';
import { Button } from '../../../../components/ui/Button';
import { RowList } from './RowList';
import { Problem } from './shared';
import { isStopped, StockOutcome } from './stock';
import type { CadastroImportState } from './useCadastroImport';

interface ResultStepProps {
  state: CadastroImportState;
  onUndo: () => void;
  onClose: () => void;
  onGoToAdjustments?: () => void;
}

export function ResultStep({ state, onUndo, onClose, onGoToAdjustments }: ResultStepProps) {
  const { t } = useTranslation('cadastro_import');
  const { job, rows, error, work, action } = state;
  if (!job) return null;

  const running = work === 'commit' || work === 'undo';
  const done = job.committedRows + job.failedRows;
  const max = done + job.remaining;
  const undone = action === 'undo';
  const interrupted = !running && !!error && (undone ? job.status !== 'UNDONE' : job.remaining > 0);
  const expired = error?.code === 'PREVIEW_EXPIRED';

  return (
    <div className="space-y-4">
      {job.stock ? (
        <StockOutcome job={job} work={work} undone={undone} onGoToAdjustments={onGoToAdjustments} />
      ) : undone ? (
        <p role="status" className="text-sm font-semibold">
          {t(work === 'undo' ? 'result.undoing' : 'result.undone', { count: job.undoneRows, kept: job.keptRows })}
        </p>
      ) : (
        <>
          <div
            role="progressbar"
            aria-label={t('result.progress')}
            aria-valuemin={0}
            aria-valuemax={max}
            aria-valuenow={done}
            className="h-3 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
          >
            <div className="h-full bg-blue-600" style={{ width: `${max ? (done / max) * 100 : 0}%` }} />
          </div>
          <p aria-live="polite" className="text-sm font-semibold">
            {t('result.summary', { committed: job.committedRows, failed: job.failedRows, remaining: job.remaining })}
          </p>
          {running && <p className="text-sm text-neutral-500">{t('result.keep_open')}</p>}
        </>
      )}

      {error && (
        <Problem
          error={error}
          onRetry={interrupted && !expired ? () => void (undone ? state.undo(job) : state.commit(job)) : undefined}
          retryLabel={t('actions.continue')}
        />
      )}
      {rows && rows.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-sm font-black">{t(undone ? 'result.kept_title' : 'result.failed_title')}</h4>
          <RowList rows={rows} />
        </section>
      )}

      {!running && (
        <div className="flex flex-wrap gap-2">
          {expired && <Button variant="secondary" onClick={state.reset}>{t('preview.other_file')}</Button>}
          {!undone && job.failedRows + job.invalidRows > 0 && (
            <>
              <Button variant="secondary" onClick={() => void state.download('csv', job.id)}>{t('preview.errors_csv')}</Button>
              <Button variant="secondary" onClick={() => void state.download('xlsx', job.id)}>{t('preview.errors_xlsx')}</Button>
            </>
          )}
          {!undone && job.committedRows > 0 && job.status !== 'UNDONE' && !isStopped(job) && (
            <Button variant="secondary" onClick={onUndo}>{t('result.undo_this')}</Button>
          )}
          <Button onClick={onClose}>{t('actions.close')}</Button>
        </div>
      )}
    </div>
  );
}
