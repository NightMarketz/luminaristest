import React, { useState } from 'react';
import { useTranslation } from 'next-i18next';
import { Button } from '../../../../components/ui/Button';
import type { CadastroImportRow } from '../../../../lib/services/cadastroImport.types';

const PAGE = 100;

/** Lista (e não tabela): a 375 px não há o que rolar na horizontal. */
export function RowList({ rows, showAction = true }: { rows: CadastroImportRow[]; showAction?: boolean }) {
  const { t } = useTranslation('cadastro_import');
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages - 1);

  return (
    <div className="space-y-2">
      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {rows.slice(current * PAGE, (current + 1) * PAGE).map((row) => (
          <li key={row.rowNumber} className="py-2 text-sm break-words">
            <p className="font-semibold text-neutral-800 dark:text-neutral-200">
              {t('rows.line', { number: row.rowNumber })}
              {row.externalCode ? ` · ${t('rows.code', { code: row.externalCode })}` : ''}
              {' · '}
              {t(`rows.status.${row.status}`)}
              {showAction && row.action && row.status === 'VALID' ? ` · ${t(`rows.action.${row.action}`)}` : ''}
            </p>
            {row.errors.map((e, i) => (
              <p key={`e${i}`} className="text-red-700 dark:text-red-300">{e.field ? `${e.field}: ` : ''}{e.message}</p>
            ))}
            {row.warnings.map((w, i) => (
              <p
                key={`w${i}`}
                className={w.code === 'TAX_ID_PADDED'
                  ? 'font-bold rounded-md bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 px-2 py-1'
                  : 'text-amber-700 dark:text-amber-300'}
              >
                {w.message}
              </p>
            ))}
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Button variant="secondary" disabled={current === 0} onClick={() => setPage(current - 1)}>{t('actions.previous')}</Button>
          <span aria-live="polite">{t('rows.page', { page: current + 1, pages })}</span>
          <Button variant="secondary" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>{t('actions.next')}</Button>
        </div>
      )}
    </div>
  );
}
