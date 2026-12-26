'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'next-i18next';
import { Modal } from '../../../../../components/ui/Modal';
import type { AdjustmentAction } from '../hooks/useStockAdjustments';
import type { AdjustmentFailure } from '../lib/adjustmentText';
import { todayLocal } from '../lib/valuedStock';
import { AdjustmentFailureNotice } from './AdjustmentFailureNotice';

export type DatedAction = 'reverse' | 'abort' | 'redate';

interface AdjustmentActionModalProps {
    kind: DatedAction;
    busy: boolean;
    failure: AdjustmentFailure | null;
    onClose: () => void;
    onConfirm: (action: AdjustmentAction) => void;
    /** O estorno da importação por planilha não guarda motivo. */
    withReason?: boolean;
    /** Frase a mais junto da recusa. */
    note?: string;
}

const field = 'mt-1 block w-full rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm';

/** As três ações que pedem data: estornar, desistir e trocar a data. */
export function AdjustmentActionModal({ kind, busy, failure, onClose, onConfirm, withReason = true, note }: AdjustmentActionModalProps) {
    const { t } = useTranslation(['inventory_view']);
    const [date, setDate] = useState(() => todayLocal());
    const [reason, setReason] = useState('');
    // O envio desabilita o botão e o foco cai no body: depois da recusa ele volta.
    const submitRef = useRef<HTMLButtonElement>(null);
    useEffect(() => { if (failure) submitRef.current?.focus(); }, [failure]);
    const title = {
        reverse: t('inventory_view:adjustments.reverse', 'Estornar'),
        abort: t('inventory_view:adjustments.abort', 'Desistir'),
        redate: t('inventory_view:adjustments.redate', 'Trocar a data'),
    }[kind];

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!date) return;
        onConfirm(
            kind === 'redate' ? { type: 'retry', date }
                : kind === 'abort' ? { type: 'abort', reversalDate: date }
                    : { type: 'reverse', reversalDate: date, reason: reason.trim() || undefined },
        );
    };

    return (
        <Modal isOpen onClose={onClose} title={title} subtitle={null}>
            <form onSubmit={handleSubmit} noValidate className="space-y-4 p-6">
                <p className="text-sm text-gray-600 dark:text-neutral-300">
                    {kind === 'redate'
                        ? t('inventory_view:adjustments.redate_help', 'O ajuste é tentado de novo com o lançamento nesta data.')
                        : t('inventory_view:adjustments.undo_help', 'O lançamento e o estoque deste ajuste são desfeitos nesta data.')}
                </p>
                <label className="block text-xs font-semibold">
                    {t('inventory_view:entry.date', 'Data')}
                    <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
                </label>
                {kind === 'reverse' && withReason && (
                    <label className="block text-xs font-semibold">
                        {t('inventory_view:adjustments.reason', 'Motivo (opcional)')}
                        <input value={reason} maxLength={280} onChange={(e) => setReason(e.target.value)} className={field} />
                    </label>
                )}
                {failure && <AdjustmentFailureNotice failure={failure} />}
                {note && <p className="text-sm font-semibold">{note}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 dark:border-neutral-700 px-4 py-2 text-xs font-semibold">
                        {t('inventory_view:entry.close', 'Fechar')}
                    </button>
                    <button ref={submitRef} type="submit" disabled={busy || !date} className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50">
                        {title}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
