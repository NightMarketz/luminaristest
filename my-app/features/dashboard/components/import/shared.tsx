import React from 'react';
import { useTranslation } from 'next-i18next';
import { Button } from '../../../../components/ui/Button';
import type { ImportError } from './useCadastroImport';

export const CARD = 'rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4';

interface ProblemProps {
  error: ImportError;
  onRetry?: () => void;
  retryLabel?: string;
}

/** Erro dentro do assistente. 403 não tem repetir: repetir não muda a permissão. */
export function Problem({ error, onRetry, retryLabel }: ProblemProps) {
  const { t } = useTranslation('cadastro_import');
  const forbidden = error.status === 403;
  const known = error.code === 'JOB_BUSY' ? t('errors.job_busy')
    : error.code === 'PREVIEW_EXPIRED' ? t('errors.preview_expired')
      : error.code === 'STALLED' ? t('errors.stalled')
        : forbidden ? t('errors.forbidden')
        : error.message ?? t('errors.network');
  return (
    <div role="alert" className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 space-y-2">
      <p className="text-sm font-semibold text-red-700 dark:text-red-300 break-words">{known}</p>
      {onRetry && !forbidden && (
        <Button variant="secondary" onClick={onRetry}>{retryLabel ?? t('actions.retry')}</Button>
      )}
    </div>
  );
}

/** `aria-disabled` e não `disabled`: o botão em envio não perde o foco (a trava de envio único é do hook). */
export function BusyButton({ busy, onClick, children }: { busy: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button onClick={() => { if (!busy) onClick(); }} aria-disabled={busy} className={busy ? 'opacity-60' : ''}>
      {children}
    </Button>
  );
}
