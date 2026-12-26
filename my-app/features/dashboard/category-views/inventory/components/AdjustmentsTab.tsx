'use client';

import React, { useState } from 'react';
import { useTranslation } from 'next-i18next';
import { StandardPagination } from '../../../shared/components/StandardPagination';
import { formatBRL } from '../../../shared/utils/formatters';
import { notify } from '../../../../../lib/notifications/notify';
import { ADJUSTMENTS_PER_PAGE, useStockAdjustments, type AdjustmentAction, type AdjustmentListItem } from '../hooks/useStockAdjustments';
import { blockedText } from '../lib/adjustmentText';
import { AdjustmentActionModal, type DatedAction } from './AdjustmentActionModal';
import { AdjustmentFailureNotice } from './AdjustmentFailureNotice';
import { useFocusFallback } from '../hooks/useFocusFallback';

const button = 'rounded-xl border border-gray-200 dark:border-neutral-700 px-3 py-2 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-neutral-800 disabled:opacity-50';
const note = 'm-3 rounded-2xl border border-gray-200 dark:border-neutral-800 px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3';

/** O que a pessoa pode fazer com o ajuste no estado em que está. */
function actionsOf(a: AdjustmentListItem): ('retry' | DatedAction)[] {
    const stopped = a.status === 'APPLYING' || a.status === 'REVERSING';
    if (a.status === 'APPLIED') return a.blockedReason ? ['retry', 'redate', 'reverse'] : ['reverse'];
    if (!stopped) return [];
    // Com o lançamento feito a data não muda mais (o servidor recusa).
    const posted = a.status === 'APPLYING' ? a.entryId : a.reversalEntryId;
    return ['retry', ...(posted ? [] : (['redate'] as const)), ...(a.status === 'APPLYING' ? (['abort'] as const) : [])];
}

/** Lista de ajustes de estoque (EV-20). Montar com `key={unitId}`. */
export function AdjustmentsTab({ unitId, onChanged }: { unitId: string; onChanged: () => void }) {
    const { t, i18n } = useTranslation(['inventory_view']);
    const { status, items, total, canWrite, page, setPage, reload, run, busy, failure, clearFailure } = useStockAdjustments(unitId, onChanged);
    const [dialog, setDialog] = useState<{ id: string; kind: DatedAction } | null>(null);
    const { ref, arm } = useFocusFallback();
    /** O mesmo bloco em todos os estados: é para ele que o foco volta. */
    const region = (children: React.ReactNode) => (
        <div ref={ref} tabIndex={-1} role="region" aria-label={t('inventory_view:tabs.adjustments', 'Ajustes')} className="flex h-full min-h-0 flex-col overflow-auto">
            {children}
        </div>
    );

    if (status === 'loading') return region(<div role="status" className={note}>{t('inventory_view:adjustments.loading', 'Carregando os ajustes...')}</div>);
    if (status === 'forbidden') return region(<div role="alert" className={note}>{t('inventory_view:adjustments.forbidden', 'Sem permissão para ver os ajustes de estoque.')}</div>);
    if (status === 'error') {
        return region(
            <div role="alert" className={note}>
                <span>{t('inventory_view:adjustments.load_error', 'Não deu para carregar os ajustes.')}</span>
                <button type="button" className={button} onClick={() => { arm(); void reload(); }}>{t('inventory_view:valued.retry', 'Tentar de novo')}</button>
            </div>,
        );
    }

    const label = (key: 'retry' | DatedAction) => ({
        retry: t('inventory_view:valued.retry', 'Tentar de novo'),
        redate: t('inventory_view:adjustments.redate', 'Trocar a data'),
        reverse: t('inventory_view:adjustments.reverse', 'Estornar'),
        abort: t('inventory_view:adjustments.abort', 'Desistir'),
    }[key]);
    const day = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString(i18n.language, { timeZone: 'UTC' });

    const perform = async (id: string, action: AdjustmentAction) => {
        const result = await run(id, action);
        if (!result) return;
        setDialog(null);
        const finished = (result.status === 'APPLIED' || result.status === 'REVERSED') && !result.blockedReason;
        if (finished) notify(t('inventory_view:adjustments.done', 'Feito.'), 'success');
        else notify(`${t('inventory_view:adjustments.still_stopped', 'O ajuste continua parado.')} ${blockedText(t, result.blockedReason)}`, 'warning');
    };

    return region(
        <>
            {failure && !dialog && <div className="px-3 pt-3"><AdjustmentFailureNotice failure={failure} /></div>}
            {total === 0 && <p className={note}>{t('inventory_view:adjustments.empty', 'Nenhum ajuste de estoque nesta unidade.')}</p>}
            <ul className="space-y-2 p-3">
                {items.map((a) => (
                    <li key={a.id} className="rounded-2xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-sm">
                                {t(`inventory_view:adjustments.kind.${a.kind}`, a.kind === 'OPENING' ? 'Estoque inicial' : 'Custo informado')}
                                {' · '}{day(a.occurredOn)}
                            </span>
                            <span className="font-black text-sm">{formatBRL(a.valueCents / 100)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-neutral-400">
                            <span className="rounded-full bg-gray-100 dark:bg-neutral-800 px-2 py-0.5 font-black">
                                {t(`inventory_view:adjustments.status.${a.status}`, t('inventory_view:adjustments.status.UNKNOWN', 'Em andamento'))}
                            </span>
                            <span>{t('inventory_view:adjustments.products', { defaultValue: 'Produtos: {{count}}', count: a.lineCount })}</span>
                        </div>
                        {(a.blockedReason || a.status === 'APPLYING' || a.status === 'REVERSING') && (
                            <p className="text-xs text-amber-700 dark:text-amber-300">{blockedText(t, a.blockedReason)}</p>
                        )}
                        {canWrite && actionsOf(a).length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                {actionsOf(a).map((key) => (
                                    <button key={key} type="button" className={button} disabled={busy}
                                        onClick={() => {
                                            clearFailure();
                                            arm();
                                            if (key === 'retry') void perform(a.id, { type: 'retry' });
                                            else setDialog({ id: a.id, kind: key });
                                        }}>
                                        {label(key)}
                                    </button>
                                ))}
                            </div>
                        )}
                    </li>
                ))}
            </ul>
            <StandardPagination
                currentPage={page}
                totalPages={Math.ceil(total / ADJUSTMENTS_PER_PAGE)}
                totalItems={total}
                itemsPerPage={ADJUSTMENTS_PER_PAGE}
                onPageChange={setPage}
                scrollToTop={false}
            />
            {dialog && (
                <AdjustmentActionModal
                    kind={dialog.kind}
                    busy={busy}
                    failure={failure}
                    onClose={() => { setDialog(null); clearFailure(); }}
                    onConfirm={(action) => void perform(dialog.id, action)}
                />
            )}
        </>,
    );
}
