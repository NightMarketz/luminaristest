'use client';

import React, { useMemo, useState, useEffect, useCallback } from 'react';
import type { IDynamicTable } from '../../../components/shared/dynamic-tables.client';
import { useSalesData, useSalesLogic } from '../hooks';
import { SaleRecord } from '../types/sales.types';
import { StandardPagination } from '@/features/dashboard/shared/components/StandardPagination';

import { SalesTable, SaleDetailPanel, SalesFilterBar } from '../components/sales';
import SalesCreateModal from '../components/sales/SalesCreateModal';
import { SalePaymentModal, SaleReasonModal } from '../components/sales/SaleActionModals';
import { useConfirmModal } from '@/components/ui/feedback/useConfirmModal';
import { useTranslation } from 'next-i18next';
import { useFilterPersistence } from '../../shared/hooks/useFilterPersistence';
import { saleLinesSubtotal } from '../utils/packageSale';
import { sumSaleTotals } from '../hooks/analytics/useSalesAnalytics';


const noop = () => {};

interface SalesViewProps {
    tables: IDynamicTable[];
    isWidgetMode?: boolean;
    isFilterOpenOverride?: boolean;
    /** Incrementado por FinanceView após criação — dispara refetch aqui */
    refreshKey?: number;
    /** Controlado por FinanceView — abre o modal de criação */
    isCreateOpen?: boolean;
    onCloseCreate?: () => void;
}

export function SalesView({
    tables,
    isWidgetMode,
    isFilterOpenOverride,
    refreshKey,
    isCreateOpen = false,
    onCloseCreate,
}: SalesViewProps) {
    // 1. Hook de Dados (Discovery + Fetch + Normalization + Analytics)
    const {
        salesTable,
        saleItemsTable,
        itemsList,
        analytics,
        isLoading,
        loadFailed,
        refetch,
        refetchItems,
        productNameMap,
        serviceNameMap,
        packageNameMap,
        customerNameMap,
        unitNameMap,
        salesList,
        stockIndex,
        updating,
        updateSale,
        paySale,
        cancelSale,
        returnSale,
    } = useSalesData(tables);

    // 2. Hook de Lógica (Filtros + Sort + Paginação)
    const {
        query,
        setQuery,
        statusFilter,
        setStatusFilter,
        periodFilter,
        setPeriodFilter,
        periodLabels,
        currentPage,
        setCurrentPage,
        totalPages,
        filteredSales,
        paginatedSales,
        itemsPerPage,
    } = useSalesLogic(salesList, salesTable?.schema);

    // O "Total Pago" acompanha o que está filtrado (todas as páginas), não o histórico inteiro.
    const filteredPaidTotal = useMemo(() => sumSaleTotals(filteredSales).paidTotal, [filteredSales]);

    // 3. Filter Persistence — FinanceView pode sobrescrever via isFilterOpenOverride
    const { isOpen: localFilterOpen } = useFilterPersistence('finance-sales', false);
    const isFilterOpen = isFilterOpenOverride !== undefined ? isFilterOpenOverride : localFilterOpen;

    // 4. Estado da View
    const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);

    // 4b. Transições dedicadas da venda (LAC-A) — o modal certo por intenção; Draft-cancel é a
    // única que fica no PUT genérico (F-A1(a): Draft não tem efeito contábil a estornar).
    const [saleToPay, setSaleToPay] = useState<SaleRecord | null>(null);
    const [reasonAction, setReasonAction] = useState<{ kind: 'cancel' | 'return'; sale: SaleRecord } | null>(null);
    const { confirmNode: draftCancelConfirmNode, confirm: confirmDraftCancel } = useConfirmModal();

    const { t } = useTranslation(['common', 'finance_view']);

    const handleRequestPay = useCallback((sale: SaleRecord) => setSaleToPay(sale), []);
    const handleRequestReturn = useCallback((sale: SaleRecord) => setReasonAction({ kind: 'return', sale }), []);
    const handleRequestCancel = useCallback((sale: SaleRecord) => {
        const isFinalized = String(sale.status || '').toLowerCase() === 'finalized';
        if (isFinalized) {
            // Finalized: rota dedicada (estorno contábil via bridge) + motivo opcional.
            setReasonAction({ kind: 'cancel', sale });
            return;
        }
        // Draft: sem lançamento a estornar — PUT genérico segue correto (F-A1(a) ratificado).
        void confirmDraftCancel({
            title: t('finance_view:sales.confirm_cancel', 'Cancelar venda?'),
            message: t('finance_view:sales.confirm_cancel_message', 'Esta ação não pode ser desfeita. A venda será marcada como cancelada.'),
            variant: 'danger',
            confirmLabel: t('common:cancel', 'Cancelar venda'),
            onConfirm: () => updateSale(sale.id, { status: 'Cancelled' }, t('finance_view:sales.success_cancelled', 'Venda cancelada com sucesso.')),
        });
    }, [confirmDraftCancel, t, updateSale]);

    // 5. Refetch quando FinanceView cria uma nova venda
    useEffect(() => {
        if (!refreshKey) return;
        refetch();
        refetchItems();
    }, [refreshKey, refetch, refetchItems]);

    const handleRefresh = useCallback(() => {
        refetch();
        refetchItems();
    }, [refetch, refetchItems]);

    // 6. Fechar o modal (criou, desistiu ou falhou) sempre recarrega: a venda pode ter sido gravada com a resposta
    // perdida, e as mensagens do formulário mandam conferir esta lista. O modal chama `onClose` também depois de criar.
    const handleCloseCreate = useCallback(() => {
        handleRefresh();
        onCloseCreate?.();
    }, [handleRefresh, onCloseCreate]);

    // 7. Tentativa que falhou: tira os filtros, que esconderiam a venda que a mensagem manda conferir.
    const handleCreateFailed = useCallback(() => {
        setQuery('');
        setStatusFilter('all');
        setPeriodFilter('all');
    }, [setQuery, setStatusFilter, setPeriodFilter]);

    // Subtotal calculado dos itens da venda selecionada
    const computedSubtotal = useMemo(() => {
        if (!selectedSale) return 0;
        return saleLinesSubtotal(itemsList.filter((it) => String(it.saleId || '') === String(selectedSale.id)));
    }, [selectedSale, itemsList]);

    // Item 7 (F-FE-VP-2): na venda de pacote, o pacote vendido não paga a si mesmo
    const soldPackageId = useMemo(() => {
        if (!saleToPay) return undefined;
        const item = itemsList.find((it) => String(it.saleId || '') === String(saleToPay.id) && it.packageId);
        return item?.packageId ? String(item.packageId) : undefined;
    }, [saleToPay, itemsList]);

    return (
        <div className="flex flex-col h-full overflow-hidden bg-gray-50 dark:bg-black">
            {/* Filter Bar */}
            {!isWidgetMode && (
                <SalesFilterBar
                    isOpen={isFilterOpen}
                    query={query}
                    setQuery={setQuery}
                    statusFilter={statusFilter}
                    setStatusFilter={setStatusFilter}
                    periodFilter={periodFilter}
                    setPeriodFilter={setPeriodFilter}
                    periodLabels={periodLabels}
                    totalRecords={filteredSales.length}
                    totalAmount={filteredPaidTotal}
                />
            )}

            {/* Main content — table (2/3) + detail panel (1/3) */}
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-4 p-4 md:p-6 overflow-hidden">
                {/* Sales table column */}
                <div className="lg:col-span-2 flex flex-col min-h-0 overflow-hidden">
                    <SalesTable
                        sales={paginatedSales}
                        selectedSaleId={selectedSale?.id}
                        saleIdToSubtotal={analytics.saleIdToSubtotal}
                        customerNameMap={customerNameMap}
                        isLoading={isLoading}
                        loadFailed={loadFailed}
                        isUpdating={updating}
                        isWidgetMode={isWidgetMode}
                        onSelectSale={setSelectedSale}
                        onUpdateSale={updateSale}
                        onRequestPay={handleRequestPay}
                        onRequestCancel={handleRequestCancel}
                        onRequestReturn={handleRequestReturn}
                        onRefresh={handleRefresh}
                    />
                    {/* Pagination — controlled by useSalesLogic, shown below table */}
                    {!isWidgetMode && filteredSales.length > 0 && (
                        <div className="shrink-0 bg-white dark:bg-neutral-900 border-t border-gray-200 dark:border-gray-800 rounded-b-xl">
                            <StandardPagination
                                currentPage={currentPage}
                                totalPages={totalPages}
                                totalItems={filteredSales.length}
                                itemsPerPage={itemsPerPage}
                                onPageChange={setCurrentPage}
                            />
                        </div>
                    )}
                </div>

                {/* Detail panel column */}
                <div className="overflow-y-auto custom-scrollbar">
                    <SaleDetailPanel
                        sale={selectedSale}
                        table={salesTable}
                        items={itemsList}
                        computedSubtotal={computedSubtotal}
                        isUpdating={updating}
                        productNameMap={productNameMap}
                        serviceNameMap={serviceNameMap}
                        packageNameMap={packageNameMap}
                        customerNameMap={customerNameMap}
                        unitNameMap={unitNameMap}
                        onUpdateSale={updateSale}
                        onRequestPay={handleRequestPay}
                        onRequestCancel={handleRequestCancel}
                        onRequestReturn={handleRequestReturn}
                    />
                </div>
            </div>

            {/* Modais das transições dedicadas (LAC-A) + confirm do Draft-cancel */}
            {draftCancelConfirmNode}
            <SalePaymentModal
                sale={saleToPay}
                soldPackageId={soldPackageId}
                packageNameMap={packageNameMap}
                isOpen={saleToPay != null}
                onClose={() => setSaleToPay(null)}
                onConfirm={async (payment) => {
                    if (saleToPay) await paySale(saleToPay.id, payment);
                }}
            />
            <SaleReasonModal
                isOpen={reasonAction != null}
                kind={reasonAction?.kind ?? 'cancel'}
                onClose={() => setReasonAction(null)}
                onConfirm={async (reason) => {
                    if (!reasonAction) return;
                    if (reasonAction.kind === 'cancel') await cancelSale(reasonAction.sale.id, reason);
                    else await returnSale(reasonAction.sale.id, reason);
                }}
            />

            {/* Modal de criação — controlado por FinanceView via isCreateOpen/onCloseCreate */}
            {isCreateOpen && salesTable && saleItemsTable && (
                <SalesCreateModal
                    isOpen={isCreateOpen}
                    onClose={handleCloseCreate}
                    salesTable={salesTable}
                    saleItemsTable={saleItemsTable}
                    stockIndex={stockIndex}
                    onCreated={noop}
                    onFailed={handleCreateFailed}
                />
            )}
        </div>
    );
}
