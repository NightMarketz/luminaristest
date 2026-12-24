import React from 'react';
import { useTranslation } from 'next-i18next';
import type { SummaryChoice } from '../../types/InterviewTypes';

/**
 * W3 (F-W3-1, F-W3-C3 a): a confirmação do resumo do negócio por botões. Sem modal: confirmar não cria nada. O campo de
 * texto segue ao lado, para quem prefere escrever a correção.
 */
interface SummaryConfirmationProps {
  disabled: boolean;
  onChoose: (choice: SummaryChoice) => void;
}

export default function SummaryConfirmation({ disabled, onChoose }: SummaryConfirmationProps) {
  const { t } = useTranslation('common');

  return (
    <div className="mt-4 grid grid-cols-1 gap-2 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-700 dark:bg-neutral-900 sm:grid-cols-2">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChoose('confirm')}
        className="rounded-2xl bg-blue-600 px-6 py-3 font-bold text-white shadow-lg shadow-blue-500/20 transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {t('summaryConfirmYes')}
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChoose('correct')}
        className="rounded-2xl border-2 border-neutral-200 bg-white px-6 py-3 font-bold text-neutral-700 transition-colors hover:border-neutral-300 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
      >
        {t('summaryConfirmCorrect')}
      </button>
    </div>
  );
}
