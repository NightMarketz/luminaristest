import React from 'react';
import { useTranslation } from 'next-i18next';

/** Selo "Inativo" das listas (produtos e estoque). */
export function InactiveBadge() {
    const { t } = useTranslation(['common', 'database']);
    return (
        <span className="inline-flex shrink-0 px-2 py-0.5 rounded text-[10px] font-black uppercase text-red-600 bg-red-50 dark:bg-red-950/30">
            {t('database:options.Inactive', 'Inativo')}
        </span>
    );
}
