'use client';

import React, { useState } from 'react';
import { useTranslation } from 'next-i18next';
import { Modal } from '../../../../../components/ui/Modal';
import { notify } from '../../../../../lib/notifications/notify';
import { nonEmpty } from '../../../../../lib/utils/nonEmpty';
import type { StockAdjustmentLineInput, StockAdjustmentResponseInput, UnvaluedItemInput } from '../../../../../types/contracts/accounting/StockAdjustmentDto.gen';
import { useStockAdjustmentSubmit, type AdjustmentFailure } from '../hooks/useStockAdjustmentSubmit';
import { parseReaisToCents, todayLocal } from '../lib/valuedStock';

export type StockEntryKind = 'OPENING' | 'VALUATION';

interface StockEntryModalProps {
    kind: StockEntryKind;
    unitId: string;
    /** Produtos de venda. */
    products: { id: string; name: string }[];
    unvalued: UnvaluedItemInput[];
    /** Só estes produtos (atalho "sem custo" ou recusa da carga inicial). */
    only?: string[];
    onClose: () => void;
    /** Algo foi gravado (mesmo parado): quem abriu relê as listas. */
    onSaved: () => void;
    onSwitchToValuation: (productRefs: string[]) => void;
}

interface Row { key: number; productRef: string; qty: string; cost: string }

/** `MAX_ADJUSTMENT_LINES` do servidor. */
const MAX_LINES = 500;
/** Recusas que o EV-18 resolve. */
const VALUATION_SOLVES = ['HAS_PHYSICAL_STOCK', 'HAS_SALES_WITHOUT_COST'];
const field = 'w-full min-w-0 rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm';
const secondary = 'rounded-xl border border-gray-200 dark:border-neutral-700 px-4 py-2 text-xs font-semibold';
const primary = 'rounded-xl bg-blue-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50';

/** "Estoque inicial" (EV-19) e "informar o custo" (EV-18): o mesmo documento de ajuste, com `kind` diferente. */
export function StockEntryModal({ kind, unitId, products, unvalued, only, onClose, onSaved, onSwitchToValuation }: StockEntryModalProps) {
    const { t } = useTranslation(['inventory_view']);
    const nameOf = (ref: string) => products.find((p) => p.id === ref)?.name ?? ref;
    const [date, setDate] = useState(() => todayLocal());
    const [rows, setRows] = useState<Row[]>(() =>
        kind === 'OPENING'
            ? [{ key: 0, productRef: '', qty: '', cost: '' }]
            : unvalued
                .filter((u) => !only || only.includes(u.productRef))
                .map((u, key): Row => ({ key, productRef: u.productRef, qty: String(u.unvaluedQty), cost: '' })),
    );
    const [invalid, setInvalid] = useState<string | null>(null);
    /** Documento gravado que ainda não terminou: reenviar o mesmo conteúdo retoma. */
    const [stopped, setStopped] = useState<StockAdjustmentResponseInput | null>(null);
    const { submit, submitting, failure } = useStockAdjustmentSubmit();
    const dirty = !stopped && (kind === 'OPENING' ? rows.some((r) => r.productRef || r.qty || r.cost) : rows.some((r) => r.cost));

    const patch = (key: number, change: Partial<Row>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...change } : r)));

    /** Linhas prontas, ou o motivo de ainda não dar para enviar. */
    const readLines = (): StockAdjustmentLineInput[] | string => {
        // Na valoração, linha sem custo fica para depois.
        const filled = kind === 'VALUATION' ? rows.filter((r) => r.cost.trim()) : rows;
        if (filled.length === 0) return t('inventory_view:entry.invalid_empty', 'Informe o custo de pelo menos um produto.');
        if (filled.length > MAX_LINES) return t('inventory_view:entry.invalid_too_many', { defaultValue: 'No máximo {{max}} produtos por vez.', max: MAX_LINES });
        const lines: StockAdjustmentLineInput[] = [];
        for (const row of filled) {
            if (!row.productRef) return t('inventory_view:entry.invalid_product', 'Escolha o produto de cada linha.');
            const qty = /^\d+$/.test(row.qty.trim()) ? Number(row.qty) : 0;
            if (qty <= 0 || !Number.isSafeInteger(qty)) return t('inventory_view:entry.invalid_qty', 'A quantidade é um número inteiro maior que zero.');
            const unitCostCents = parseReaisToCents(row.cost);
            if (!unitCostCents) return t('inventory_view:entry.invalid_cost', 'O custo unitário é maior que zero, com até 2 casas. Ex.: 12,50');
            if (lines.some((l) => l.productRef === row.productRef)) return t('inventory_view:entry.invalid_duplicate', 'O mesmo produto está em duas linhas.');
            lines.push({ productRef: row.productRef, qty, unitCostCents });
        }
        return lines;
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        const lines = readLines();
        if (typeof lines === 'string') { setInvalid(lines); return; }
        if (!date) { setInvalid(t('inventory_view:entry.invalid_date', 'Informe a data.')); return; }
        const filledLines = nonEmpty(lines);
        if (!filledLines) return;
        setInvalid(null);
        const saved = await submit({ unitId, kind, occurredOn: date, lines: filledLines }, onSaved);
        if (!saved) return;
        if (saved.status === 'APPLIED') {
            notify(t('inventory_view:entry.saved', 'Estoque lançado.'), 'success');
            onClose();
        } else {
            setStopped(saved);
        }
    };

    const canSwitch = kind === 'OPENING' && failure?.products.some(
        (p) => VALUATION_SOLVES.includes(p.reason ?? '') && unvalued.some((u) => u.productRef === p.productRef),
    );

    const failureText = (f: AdjustmentFailure): string => {
        if (f.status === undefined) return t('inventory_view:entry.errors.NO_RESPONSE', 'Sem resposta do servidor. Tente de novo aqui mesmo, sem mudar nada: não sai em dobro.');
        if (f.status === 403) return t('inventory_view:entry.errors.FORBIDDEN', 'Sem permissão para ajustar o estoque.');
        const generic = t('inventory_view:entry.errors.UNKNOWN', 'Não deu para gravar. Confira os dados e tente de novo.');
        const server = f.message && f.message !== '[object Object]' ? f.message : generic;
        return f.code ? t(`inventory_view:entry.errors.${f.code}`, server) : server;
    };

    const blocked = (reason: string | null): string => {
        const generic = t('inventory_view:blocked.UNKNOWN', 'Os passos ainda não terminaram. Tente de novo em alguns minutos.');
        return reason ? t(`inventory_view:blocked.${reason}`, generic) : generic;
    };

    return (
        <Modal
            isOpen
            onClose={onClose}
            isDirty={dirty}
            maxWidth="max-w-2xl"
            subtitle={null}
            title={kind === 'OPENING'
                ? t('inventory_view:entry.opening_title', 'Estoque inicial')
                : t('inventory_view:entry.valuation_title', 'Informar o custo')}
        >
            <form onSubmit={handleSubmit} noValidate className="space-y-4 p-6">
                <label className="block text-xs font-semibold">
                    {t('inventory_view:entry.date', 'Data')}
                    <input type="date" value={date} disabled={!!stopped} onChange={(e) => setDate(e.target.value)} className={`${field} mt-1 sm:w-48 block`} />
                </label>

                {kind === 'VALUATION' && rows.length === 0 && <p role="status" className="text-sm">{t('inventory_view:entry.nothing_unvalued', 'Nenhum produto está sem valor.')}</p>}

                <fieldset disabled={!!stopped} className="space-y-3">
                    {rows.map((row, index) => (
                        <div key={row.key} className="grid grid-cols-2 gap-2 rounded-2xl border border-gray-200 dark:border-neutral-800 p-3 sm:grid-cols-[1fr_6rem_8rem_auto] sm:items-end">
                            <label className="col-span-2 sm:col-span-1 min-w-0 text-xs font-semibold">
                                {t('inventory_view:entry.product', 'Produto')}
                                {kind === 'OPENING' ? (
                                    <select value={row.productRef} onChange={(e) => patch(row.key, { productRef: e.target.value })} className={`${field} mt-1`}>
                                        <option value="">{t('inventory_view:entry.product_placeholder', 'Escolha...')}</option>
                                        {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                    </select>
                                ) : (
                                    <span className="mt-1 block truncate py-2 text-sm font-normal">{nameOf(row.productRef)}</span>
                                )}
                            </label>
                            <label className="min-w-0 text-xs font-semibold">
                                {t('inventory_view:entry.qty', 'Quantidade')}
                                <input inputMode="numeric" value={row.qty} onChange={(e) => patch(row.key, { qty: e.target.value })} className={`${field} mt-1`} />
                            </label>
                            <label className="min-w-0 text-xs font-semibold">
                                {t('inventory_view:entry.unit_cost', 'Custo unitário (R$)')}
                                <input inputMode="decimal" value={row.cost} placeholder="0,00" onChange={(e) => patch(row.key, { cost: e.target.value })} className={`${field} mt-1`} />
                            </label>
                            {kind === 'OPENING' && rows.length > 1 && (
                                <button type="button" className={secondary} onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                                    aria-label={t('inventory_view:entry.remove_line', { defaultValue: 'Remover linha {{n}}', n: index + 1 })}>
                                    {t('inventory_view:entry.remove', 'Remover')}
                                </button>
                            )}
                        </div>
                    ))}
                    {kind === 'OPENING' && rows.length < MAX_LINES && (
                        <button type="button" className={secondary}
                            onClick={() => setRows((prev) => [...prev, { key: prev[prev.length - 1].key + 1, productRef: '', qty: '', cost: '' }])}>
                            {t('inventory_view:entry.add_line', 'Adicionar produto')}
                        </button>
                    )}
                </fieldset>

                {invalid && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{invalid}</p>}
                {failure && (
                    <div role="alert" className="space-y-2 text-sm text-red-600 dark:text-red-400">
                        <p>{failureText(failure)}</p>
                        {failure.products.length > 0 && <ul className="list-disc pl-5">{failure.products.map((p) => <li key={p.productRef}>{p.name ?? nameOf(p.productRef)}</li>)}</ul>}
                        {canSwitch && (
                            <button type="button" className={secondary} onClick={() => onSwitchToValuation(failure.products.map((p) => p.productRef))}>
                                {t('inventory_view:entry.go_to_valuation', 'Informar o custo do que já existe')}
                            </button>
                        )}
                    </div>
                )}
                {stopped && (
                    <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">
                        {t('inventory_view:entry.stopped', 'O ajuste foi registrado, mas não terminou.')}{' '}{blocked(stopped.blockedReason)}
                    </p>
                )}

                <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" className={secondary} onClick={onClose}>{t('inventory_view:entry.close', 'Fechar')}</button>
                    {rows.length > 0 && (
                        <button type="submit" className={primary} disabled={submitting}>
                            {submitting
                                ? t('inventory_view:entry.saving', 'Gravando...')
                                : stopped ? t('inventory_view:valued.retry', 'Tentar de novo') : t('inventory_view:entry.save', 'Gravar')}
                        </button>
                    )}
                </div>
            </form>
        </Modal>
    );
}
