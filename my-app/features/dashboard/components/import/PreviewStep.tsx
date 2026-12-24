import React, { useState } from 'react';
import { useTranslation } from 'next-i18next';
import { Button } from '../../../../components/ui/Button';
import { RowList } from './RowList';
import { BusyButton, CARD, Problem } from './shared';
import { StockTotals } from './stock';
import type { CadastroImportState } from './useCadastroImport';

type Filter = 'all' | 'errors' | 'warnings';

export function PreviewStep({ state }: { state: CadastroImportState }) {
  const { t } = useTranslation('cadastro_import');
  const [filter, setFilter] = useState<Filter>('all');
  const { job, rows, error, work, fileWarnings } = state;
  if (!job || !rows) return null;

  const shown = filter === 'errors' ? rows.filter((r) => r.errors.length > 0)
    : filter === 'warnings' ? rows.filter((r) => r.warnings.length > 0)
      : rows;
  const warned = rows.filter((r) => r.warnings.length > 0).length;
  const padded = rows.filter((r) => r.warnings.some((w) => w.code === 'TAX_ID_PADDED')).length;
  const canImport = job.remaining > 0 && !job.personalDataPurged
    && (job.status === 'VALIDATED' || job.status === 'COMMITTING');
  const totals = [
    ['create', job.toCreate], ['update', job.toUpdate], ['skip', job.toSkip], ['error', job.invalidRows],
  ] as const;

  return (
    <div className="space-y-4">
      {job.stock ? <StockTotals job={job} /> : (
        <dl aria-live="polite" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {totals.map(([key, value]) => (
            <div key={key} className={CARD}>
              <dt className="text-xs font-semibold text-neutral-500">{t(`preview.${key}`)}</dt>
              <dd className="text-2xl font-black">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {fileWarnings.map((w, i) => (
        <p key={i} className="text-sm text-amber-700 dark:text-amber-300 break-words">{w.message}</p>
      ))}
      {padded > 0 && (
        <p role="alert" className="rounded-2xl bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 p-3 text-sm font-bold">
          {t('preview.tax_id_padded', { count: padded })}
        </p>
      )}

      <div role="group" aria-label={t('preview.filter')} className="flex flex-wrap gap-2">
        {(['all', 'errors', 'warnings'] as const).map((option) => (
          <Button
            key={option}
            variant={filter === option ? 'primary' : 'secondary'}
            aria-pressed={filter === option}
            onClick={() => setFilter(option)}
          >
            {t(`preview.filter_${option}`, { count: option === 'warnings' ? warned : option === 'errors' ? job.invalidRows : rows.length })}
          </Button>
        ))}
      </div>
      {shown.length === 0
        ? <p className="text-sm text-neutral-500">{t('rows.empty')}</p>
        : <RowList key={filter} rows={shown} showAction={!job.stock} />}

      {error && <Problem error={error} />}
      {job.personalDataPurged && <p role="alert" className="text-sm font-semibold">{t('errors.preview_expired')}</p>}
      {!canImport && !job.personalDataPurged && <p className="text-sm font-semibold">{t('preview.nothing')}</p>}

      {job.stock && canImport && job.invalidRows > 0 && (
        <p className="text-sm font-bold text-amber-700 dark:text-amber-300">{t('preview.left_out', { count: job.invalidRows })}</p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={state.reset}>{t('preview.other_file')}</Button>
        {job.invalidRows > 0 && (
          <>
            <Button variant="secondary" onClick={() => void state.download('csv', job.id)}>{t('preview.errors_csv')}</Button>
            <Button variant="secondary" onClick={() => void state.download('xlsx', job.id)}>{t('preview.errors_xlsx')}</Button>
          </>
        )}
        {canImport && (
          <BusyButton busy={work !== null} onClick={() => void state.commit(job)}>
            {t(job.stock ? 'preview.stock_confirm' : 'preview.import', { count: job.remaining })}
          </BusyButton>
        )}
      </div>
    </div>
  );
}
