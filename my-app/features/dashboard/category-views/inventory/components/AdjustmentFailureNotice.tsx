'use client';

import React from 'react';
import { useTranslation } from 'next-i18next';
import { formatBRL } from '../../../shared/utils/formatters';
import { failureText, type AdjustmentFailure } from '../lib/adjustmentText';

/** Recusa de estornar, desistir ou tentar de novo, com os produtos e o que falta (409). */
export function AdjustmentFailureNotice({ failure }: { failure: AdjustmentFailure }) {
    const { t } = useTranslation(['inventory_view']);
    return (
        <div role="alert" className="space-y-1 text-sm text-red-600 dark:text-red-400 break-words">
            <p>{failureText(t, failure)}</p>
            {failure.products.length > 0 && (
                <ul className="list-disc pl-5">
                    {failure.products.map((p) => (
                        <li key={p.productRef}>
                            {p.name ?? p.productRef}
                            {!!p.missingQty && ` — ${t('inventory_view:adjustments.missing_qty', { defaultValue: 'faltam {{count}} un.', count: p.missingQty })}`}
                            {!!p.missingValueCents && ` — ${t('inventory_view:adjustments.missing_value', { defaultValue: 'faltam {{value}}', value: formatBRL(p.missingValueCents / 100) })}`}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
