'use client';

import React from 'react';
import { useTranslation } from 'next-i18next';
import { formatBRL } from '../../../shared/utils/formatters';
import type { InventoryListViewInput } from '../../../../../types/contracts/accounting/InventoryDto.gen';
import { blockedText } from '../lib/adjustmentText';
import type { ValuedStockStatus } from '../hooks/useValuedStock';
import { useFocusFallback } from '../hooks/useFocusFallback';

interface ValuedStockPanelProps {
    status: ValuedStockStatus;
    units: { id: string; name: string }[];
    onSelectUnit: (unitId: string) => void;
    onRetry: () => void;
    openingToClassifyCents: number;
    openingGuard?: InventoryListViewInput['openingGuard'];
    unvaluedCount: number;
    valuedCount: number;
    canWrite: boolean;
    onOpeningStock: () => void;
    onInformCost: () => void;
    /** Botão "Importar estoque inicial": aparece onde e quando o "Estoque inicial" aparece. */
    openingImport?: React.ReactNode;
}

const box = 'rounded-2xl border px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3';
const neutral = `${box} border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-gray-600 dark:text-neutral-300`;
const warning = `${box} border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200`;
const button = 'rounded-xl bg-blue-600 px-3 py-2 text-xs font-black text-white hover:bg-blue-700 focus-visible:ring-2 focus-visible:ring-blue-400';

/** Faixas e estados do estoque valorado, acima da tabela. */
export function ValuedStockPanel(props: ValuedStockPanelProps) {
    const { t } = useTranslation(['inventory_view']);
    const { ref, arm } = useFocusFallback();
    const armed = (action: () => void) => () => { arm(); action(); };
    return (
        <div ref={ref} tabIndex={-1} role="region" aria-label={t('inventory_view:title', 'Estoque')}>
            <ValuedStockContent
                {...props}
                onSelectUnit={(unitId) => { arm(); props.onSelectUnit(unitId); }}
                onRetry={armed(props.onRetry)}
                onOpeningStock={armed(props.onOpeningStock)}
                onInformCost={armed(props.onInformCost)}
            />
        </div>
    );
}

function ValuedStockContent({
    status, units, onSelectUnit, onRetry, openingToClassifyCents, openingGuard, unvaluedCount, valuedCount, canWrite, onOpeningStock, onInformCost, openingImport,
}: ValuedStockPanelProps) {
    const { t } = useTranslation(['inventory_view']);

    if (status === 'no-unit') {
        return (
            <div className={neutral}>
                <label htmlFor="valued-unit">{t('inventory_view:valued.choose_unit', 'Escolha uma unidade para ver custo e valor do estoque.')}</label>
                <select id="valued-unit" value="" onChange={(e) => onSelectUnit(e.target.value)}
                    className="max-w-full rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs">
                    <option value="" disabled>{t('inventory_view:valued.unit_placeholder', 'Unidade...')}</option>
                    {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
            </div>
        );
    }
    if (status === 'loading') {
        return <div role="status" className={neutral}>{t('inventory_view:valued.loading', 'Carregando o valor do estoque...')}</div>;
    }
    if (status === 'forbidden') {
        return <div role="alert" className={warning}>{t('inventory_view:valued.forbidden', 'Sem permissão para ver o valor do estoque.')}</div>;
    }
    if (status === 'error') {
        return (
            <div role="alert" className={warning}>
                <span>{t('inventory_view:valued.load_error', 'Não deu para carregar o valor do estoque.')}</span>
                <button type="button" className={button} onClick={onRetry}>{t('inventory_view:valued.retry', 'Tentar de novo')}</button>
            </div>
        );
    }
    return (
        <div className="space-y-2">
            {openingToClassifyCents > 0 && (
                <div className={warning}>
                    {t('inventory_view:valued.to_classify', { defaultValue: 'Falta o contador classificar: {{value}}', value: formatBRL(openingToClassifyCents / 100) })}
                </div>
            )}
            {openingGuard && (
                // Compensado é informação e fica para sempre; alerta é só o que alguém ainda resolve.
                <div className={openingGuard.stopped.length > 0 ? warning : neutral}>
                    <div className="min-w-0 space-y-1 break-words">
                        {openingGuard.compensatedCents > 0 && (
                            <p>{t('inventory_view:valued.compensated', { defaultValue: 'Compensado contra o balanço de abertura: {{value}}', value: formatBRL(openingGuard.compensatedCents / 100) })}</p>
                        )}
                        {openingGuard.uncoveredCents > 0 && (
                            <p>{t('inventory_view:valued.uncovered', { defaultValue: 'Estoque que o balanço deixou de cobrir: {{value}}', value: formatBRL(openingGuard.uncoveredCents / 100) })}</p>
                        )}
                        {openingGuard.entries.map((e) => (
                            <p key={e.entryId} className="text-xs">
                                {t('inventory_view:valued.guard_entry', {
                                    defaultValue: 'Lançamento de {{date}}: {{value}}',
                                    date: e.date.split('-').reverse().join('/'),
                                    value: formatBRL(e.cents / 100),
                                })}
                            </p>
                        ))}
                        {openingGuard.stopped.map((s) => (
                            <p key={s.adjustmentId} className="text-xs">{t('inventory_view:valued.guard_stopped', 'Parado, veja a aba Ajustes.')} {blockedText(t, s.reason)}</p>
                        ))}
                    </div>
                </div>
            )}
            {unvaluedCount > 0 && (
                <div className={warning}>
                    <span>{t('inventory_view:valued.unvalued', { defaultValue: 'Produtos sem valor: {{count}}', count: unvaluedCount })}</span>
                    {canWrite && <button type="button" className={button} onClick={onInformCost}>{t('inventory_view:valued.inform_cost', 'Informar o custo')}</button>}
                </div>
            )}
            {(canWrite || (valuedCount === 0 && unvaluedCount === 0)) && (
                <div className="flex flex-wrap items-center justify-end gap-3 text-xs text-gray-500 dark:text-neutral-400">
                    {valuedCount === 0 && unvaluedCount === 0 && <span>{t('inventory_view:valued.empty', 'Nenhum produto com valor no estoque ainda.')}</span>}
                    {canWrite && <button type="button" className={button} onClick={onOpeningStock}>{t('inventory_view:valued.opening_stock', 'Estoque inicial')}</button>}
                    {canWrite && openingImport}
                </div>
            )}
        </div>
    );
}
