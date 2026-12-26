import React from 'react';
import { useTranslation } from 'next-i18next';
import { Button } from '../../../../components/ui/Button';
import type { CadastroImportJob } from '../../../../lib/services/cadastroImport.types';
import { blockedText } from '../../category-views/inventory/lib/adjustmentText';
import { formatBRL } from '../../shared/utils/formatters';
import { CARD } from './shared';
import type { ImportWork } from './useCadastroImport';

/** O ajuste existe e não chegou ao fim (nem aplicado, nem estornado): não dá para dizer que terminou. */
export function isStopped(job: CadastroImportJob): boolean {
  const status = job.stock?.adjustmentStatus;
  return !!status && status !== 'APPLIED' && status !== 'REVERSED';
}

/** `AAAA-MM-DD` é um dia, não um instante: lido em UTC para não recuar um dia no Brasil. */
const calendarDay = (date: string, language?: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(language ?? 'pt', { timeZone: 'UTC' });

const money = (cents: number | null | undefined) => (cents == null ? '—' : formatBRL(cents / 100));

export function StockTotals({ job }: { job: CadastroImportJob }) {
  const { t, i18n } = useTranslation('cadastro_import');
  const cards = [
    ['stock_products', String(job.validRows)],
    ['stock_total', money(job.stock?.totalCents)],
    ['stock_day', job.stock?.date ? calendarDay(job.stock.date, i18n?.language) : '—'],
    ['error', String(job.invalidRows)],
  ] as const;
  return (
    <dl aria-live="polite" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {cards.map(([key, value]) => (
        <div key={key} className={CARD}>
          <dt className="text-xs font-semibold text-neutral-500">{t(`preview.${key}`)}</dt>
          <dd className="text-lg font-black break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function StoppedNotice({ job, onGoToAdjustments }: { job: CadastroImportJob; onGoToAdjustments?: () => void }) {
  const { t } = useTranslation(['cadastro_import', 'inventory_view']);
  return (
    <div role="alert" className="mt-2 space-y-2 rounded-2xl bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 p-3 text-sm">
      <p className="font-bold">{t('result.stock_stopped')}</p>
      <p>{blockedText(t, job.stock?.blockedReason ?? null)}</p>
      {onGoToAdjustments && <Button variant="secondary" onClick={onGoToAdjustments}>{t('actions.go_adjustments')}</Button>}
    </div>
  );
}

interface StockOutcomeProps {
  job: CadastroImportJob;
  work: ImportWork | null;
  /** A última operação foi desfazer. */
  undone: boolean;
  onGoToAdjustments?: () => void;
}

/** O que aconteceu com o estoque. Quem manda é o estado do ajuste que o servidor devolve. */
export function StockOutcome({ job, work, undone, onGoToAdjustments }: StockOutcomeProps) {
  const { t, i18n } = useTranslation(['cadastro_import', 'inventory_view']);
  const line = 'text-sm font-semibold';
  if (work === 'commit') return <p role="status" className={line}>{t('result.stock_running')}</p>;
  if (isStopped(job)) return <StoppedNotice job={job} onGoToAdjustments={onGoToAdjustments} />;
  if (job.status === 'UNDONE') return <p role="status" className={line}>{t('result.stock_undone', { count: job.undoneRows })}</p>;
  if (undone) return null;
  if (job.status === 'FAILED') return <p role="status" className={line}>{t('result.stock_none')}</p>;
  if (job.stock?.adjustmentStatus !== 'APPLIED') return null; // não confirmado: o erro e o "Continuar" dizem o resto
  return (
    <div role="status" className="space-y-1">
      <p className={line}>
        {t('result.stock_done', {
          count: job.committedRows,
          total: money(job.stock.totalCents),
          date: calendarDay(job.stock.date, i18n?.language),
        })}
      </p>
      {job.invalidRows > 0 && <p className={line}>{t('result.stock_left_out', { count: job.invalidRows })}</p>}
      {job.stock.blockedReason && <p className="text-sm text-amber-700 dark:text-amber-300">{blockedText(t, job.stock.blockedReason)}</p>}
    </div>
  );
}
