import React from 'react';
import { useTranslation } from 'next-i18next';
import type { ExpiryStatus } from '../expiry';

/** Selo de validade das linhas de estoque, da lista de produtos e da venda. */
export function ExpiryBadge({ status }: { status: ExpiryStatus | null }) {
    const { t } = useTranslation(['common', 'inventory_view']);
    if (!status) return null;
    return (
        <span
            className={`inline-flex shrink-0 px-2 py-0.5 rounded text-[10px] font-black uppercase ${status === 'expired'
                ? 'text-red-600 bg-red-50 dark:bg-red-950/30'
                : 'text-amber-700 bg-amber-50 dark:text-amber-400 dark:bg-amber-950/30'}`}
        >
            {status === 'expired'
                ? t('inventory_view:status.expired', 'Vencido')
                : t('inventory_view:status.expiring', 'Vencendo')}
        </span>
    );
}
