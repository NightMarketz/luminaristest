'use client';

import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { MdInventory2, MdHistory, MdPlaylistAddCheck } from 'react-icons/md';
import type { IDynamicTable, IDynamicTableData } from '../../components/shared/dynamic-tables.client';
import { InventoryFilterBar } from './components/InventoryFilterBar';
import MovementModal from './components/MovementModal';
import GenericDataSidebar from '../../components/shared/GenericDataSidebar';
import CategoryHeader from '../shared/components/CategoryHeader';
import CategoryTabs from '../shared/components/CategoryTabs';
import { useInventoryData, useInventoryLogic } from './hooks';
import { useFilterPersistence } from '../shared/hooks/useFilterPersistence';
import { useTranslation } from 'next-i18next';

import { ValuedStockPanel } from './components/ValuedStockPanel';
import { StockEntryModal, type StockEntryKind } from './components/StockEntryModal';
import { AdjustmentsTab } from './components/AdjustmentsTab';
import { useValuedStock } from './hooks/useValuedStock';
import { ImportButton } from '../../components/import/ImportButton';
import { ImportAssistant } from '../../components/import/ImportAssistant';

// Tab Components
import { StockTab } from './components/StockTab';
import { MovementsTab } from './components/MovementsTab';

interface InternalInventoryViewProps {
    tables: IDynamicTable[];
    isWidgetMode?: boolean;
}

export default function InternalInventoryView({ tables, isWidgetMode = false }: InternalInventoryViewProps) {
    const { t } = useTranslation(['common', 'inventory_view']);
    const [activeTab, setActiveTab] = useState<'stock' | 'movements' | 'adjustments'>('stock');

    // --- Data Hook ---
    const {
        products,
        units,
        movements,
        inventoryLookup,
        productNameMap,
        unitNameMap,
        productsTable,
        movementsTable,
        inventoryTable,
        suppliersTableId,
        refetchInventory,
        isLoading,
        stockLoad,
        movementsRelationLookups,
        inventoryRelationLookups,
        saveInlinePrice,
        createMovement,
    } = useInventoryData(tables);

    // --- Sidebar State ---
    const [selectedItem, setSelectedItem] = useState<{
        record: IDynamicTableData | null;
        table: IDynamicTable | null;
    } | null>(null);

    // --- Stock + Movements Logic Hook ---
    const {
        query, setQuery,
        unitFilter, setUnitFilter,
        lowStockOnly, setLowStockOnly,
        expiryFilter, setExpiryFilter,
        hasRowFilter, matchesRowFilter, getExpiryStatus,
        movementModal, setMovementModal,
        editingPriceId, setEditingPriceId,
        editingPriceValue, setEditingPriceValue,
        isSavingPrice,
        filteredProducts,
        paginatedProducts,
        stockPage, setStockPage,
        totalStockPages,
        unitOptions,
        stats,
        activeUnits,
        handleSaveInlinePrice,
        sortConfig, setSortConfig,
        movementsQuery, setMovementsQuery,
        movementsTypeFilter, setMovementsTypeFilter,
        movementsPage, setMovementsPage,
        filteredMovements,
        paginatedMovements,
        movementsTotalPages,
        ITEMS_PER_PAGE,
    } = useInventoryLogic({
        products,
        inventoryLookup,
        units,
        movements,
        onSaveInlinePrice: saveInlinePrice,
        productsSchema: productsTable?.schema,
        movementsSchema: movementsTable?.schema,
    });

    // --- Estoque valorado (EV-17 a EV-19): sempre de uma unidade só ---
    const valuedUnitId = unitFilter || (units.length === 1 ? String(units[0].id) : null);
    const valuedStock = useValuedStock(valuedUnitId);
    // O modal guarda a unidade em que abriu: trocou de unidade, ele some (nada da anterior fica na tela).
    const [entry, setEntry] = useState<{ kind: StockEntryKind; unitId: string; only?: string[] } | null>(null);
    const openEntry = useCallback(
        (kind: StockEntryKind, only?: string[]) => { if (valuedUnitId) setEntry({ kind, unitId: valuedUnitId, only }); },
        [valuedUnitId]
    );
    const saleProducts = useMemo(
        () => products
            .filter((p) => p.data?.usageType !== 'Internal Use')
            .map((p) => ({ id: String(p.id), name: String(p.data?.name ?? p.id) })),
        [products]
    );
    // Atalho do modal de movimentação: o "Estoque inicial" é de uma unidade, a da linha que estava aberta.
    const openOpeningFor = useCallback((unitId: string) => {
        setMovementModal({ open: false, row: null });
        setUnitFilter(unitId);
        setEntry({ kind: 'OPENING', unitId });
    }, [setMovementModal, setUnitFilter]);
    const handleStockChanged = useCallback(
        () => { void valuedStock.reload(); void refetchInventory(); },
        [valuedStock.reload, refetchInventory]
    );
    // Quem leva aos ajustes (o assistente e o botão que o abriu) sai da tela: o foco vai para o conteúdo da aba.
    const tabContentRef = useRef<HTMLDivElement>(null);
    const focusTabContent = useRef(false);
    useEffect(() => {
        if (!focusTabContent.current || activeTab !== 'adjustments') return;
        focusTabContent.current = false;
        tabContentRef.current?.focus();
    }, [activeTab]);
    const goToAdjustments = useCallback((unitId: string) => {
        focusTabContent.current = true;
        setUnitFilter(unitId);
        setActiveTab('adjustments');
    }, [setUnitFilter]);
    // Atalho do modal de movimentação para a planilha: o modal fecha, e o assistente não pode sair junto.
    const [importUnitId, setImportUnitId] = useState<string | null>(null);
    const importOpeningFor = useCallback((unitId: string) => {
        setMovementModal({ open: false, row: null });
        setUnitFilter(unitId);
        setImportUnitId(unitId);
    }, [setMovementModal, setUnitFilter]);
    const unvaluedList = useMemo(() => Array.from(valuedStock.unvalued.values()), [valuedStock.unvalued]);

    // --- Filter Persistence ---
    const { isOpen: isFilterOpen, toggle: toggleFilter } = useFilterPersistence('inventory', false);
    const activeFiltersCount = (query ? 1 : 0) + (unitFilter ? 1 : 0) + (lowStockOnly ? 1 : 0) + (expiryFilter ? 1 : 0);

    // --- Stable callbacks ---
    const handleTabChange = useCallback(
        (id: string) => setActiveTab(id as 'stock' | 'movements' | 'adjustments'),
        []
    );

    const handleCloseMovementModal = useCallback(
        () => setMovementModal({ open: false, row: null }),
        [setMovementModal]
    );

    const handleMovementSuccess = useCallback(
        () => setMovementModal({ open: false, row: null }),
        [setMovementModal]
    );

    const handleCloseSidebar = useCallback(() => setSelectedItem(null), []);

    return (
        <div className="flex h-full bg-gray-50 dark:bg-black overflow-hidden relative font-sans flex-col">
            {!isWidgetMode && (
                <CategoryHeader
                    title={activeTab === 'stock' ? t('inventory_view:title', 'Estoque')
                        : activeTab === 'adjustments' ? t('inventory_view:tabs.adjustments', 'Ajustes')
                            : t('inventory_view:history.title', 'Histórico de Movimentações')}
                    icon={activeTab === 'stock' ? <MdInventory2 size={20} /> : activeTab === 'adjustments' ? <MdPlaylistAddCheck size={20} /> : <MdHistory size={20} />}
                    iconBgClass="bg-blue-600 shadow-blue-500/20"
                    isWidgetMode={isWidgetMode}
                    portalId="inventory-table-actions-portal"
                    filterProps={{
                        isOpen: isFilterOpen,
                        onToggle: toggleFilter,
                        activeCount: activeFiltersCount
                    }}
                />
            )}

            <InventoryFilterBar
                // Nos ajustes o único recorte é a unidade, que o filtro de estoque já guarda.
                isOpen={isFilterOpen}
                activeTab={activeTab === 'movements' ? 'movements' : 'stock'}
                // Stock props
                query={query}
                setQuery={setQuery}
                unitFilter={unitFilter}
                setUnitFilter={setUnitFilter}
                lowStockOnly={lowStockOnly}
                setLowStockOnly={setLowStockOnly}
                expiryFilter={expiryFilter}
                setExpiryFilter={setExpiryFilter}
                units={unitOptions}
                stats={stats}
                sortConfig={sortConfig}
                setSortConfig={setSortConfig}
                products={products}
                // Movements props
                movementsQuery={movementsQuery}
                setMovementsQuery={setMovementsQuery}
                movementsTypeFilter={movementsTypeFilter}
                setMovementsTypeFilter={setMovementsTypeFilter}
                movements={movements}
            />

            <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-white dark:bg-neutral-950 transition-colors">
                {!isWidgetMode && (
                    <CategoryTabs
                        tabs={[
                            { id: 'stock',     label: t('inventory_view:tabs.stock',     'Estoque'),        icon: MdInventory2 },
                            { id: 'movements', label: t('inventory_view:tabs.movements', 'Movimentações'),  icon: MdHistory    },
                            { id: 'adjustments', label: t('inventory_view:tabs.adjustments', 'Ajustes'),     icon: MdPlaylistAddCheck }
                        ]}
                        activeTabId={activeTab}
                        onTabChange={handleTabChange}
                        colorTheme="blue"
                    />
                )}

                <div ref={tabContentRef} tabIndex={-1} className="flex-1 min-h-0 relative">
                    {activeTab === 'stock' ? (
                        <div className="flex h-full min-h-0 flex-col">
                        <div className="shrink-0 px-3 pt-3">
                            <ValuedStockPanel
                                status={valuedStock.status}
                                units={unitOptions}
                                onSelectUnit={setUnitFilter}
                                onRetry={() => void valuedStock.reload()}
                                openingToClassifyCents={valuedStock.openingToClassifyCents}
                                openingGuard={valuedStock.openingGuard}
                                unvaluedCount={unvaluedList.length}
                                valuedCount={valuedStock.items.size}
                                canWrite={valuedStock.canWrite}
                                onOpeningStock={() => openEntry('OPENING')}
                                onInformCost={() => openEntry('VALUATION')}
                                openingImport={valuedUnitId && (
                                    <ImportButton kind="IMPORT_STOCK" unitId={valuedUnitId} onDataChanged={handleStockChanged} onGoToAdjustments={goToAdjustments} />
                                )}
                            />
                        </div>
                        <div className="flex-1 min-h-0">
                        <StockTab
                            load={stockLoad}
                            products={products}
                            filteredProducts={filteredProducts}
                            paginatedProducts={paginatedProducts}
                            activeUnits={activeUnits}
                            inventoryLookup={inventoryLookup}
                            unitFilter={unitFilter}
                            hasRowFilter={hasRowFilter}
                            matchesRowFilter={matchesRowFilter}
                            getExpiryStatus={getExpiryStatus}
                            editingPriceId={editingPriceId}
                            editingPriceValue={editingPriceValue}
                            isSavingPrice={isSavingPrice}
                            setEditingPriceId={setEditingPriceId}
                            setEditingPriceValue={setEditingPriceValue}
                            handleSaveInlinePrice={handleSaveInlinePrice}
                            sortConfig={sortConfig}
                            setSortConfig={setSortConfig}
                            isWidgetMode={isWidgetMode}
                            stockPage={stockPage}
                            setStockPage={setStockPage}
                            totalStockPages={totalStockPages}
                            itemsPerPage={ITEMS_PER_PAGE}
                            setMovementModal={setMovementModal}
                            setSelectedItem={setSelectedItem}
                            productTable={productsTable ?? null}
                            inventoryTable={inventoryTable ?? null}
                            inventoryRelationLookups={inventoryRelationLookups}
                            valued={{
                                unitId: valuedUnitId,
                                items: valuedStock.items,
                                unvalued: valuedStock.unvalued,
                                canWrite: valuedStock.canWrite,
                                onInformCost: (productRef) => openEntry('VALUATION', [productRef]),
                            }}
                        />
                        </div>
                        </div>
                    ) : activeTab === 'adjustments' ? (
                        valuedUnitId ? (
                            <AdjustmentsTab key={valuedUnitId} unitId={valuedUnitId} onChanged={handleStockChanged} />
                        ) : (
                            <div className="p-3">
                                <ValuedStockPanel
                                    status="no-unit"
                                    units={unitOptions}
                                    onSelectUnit={setUnitFilter}
                                    onRetry={handleStockChanged}
                                    openingToClassifyCents={0}
                                    unvaluedCount={0}
                                    valuedCount={0}
                                    canWrite={false}
                                    onOpeningStock={() => openEntry('OPENING')}
                                    onInformCost={() => openEntry('VALUATION')}
                                />
                            </div>
                        )
                    ) : (
                        <MovementsTab
                            isLoading={isLoading}
                            filteredMovements={filteredMovements}
                            paginatedMovements={paginatedMovements}
                            productNameMap={productNameMap}
                            unitNameMap={unitNameMap}
                            movementsRelationLookups={movementsRelationLookups}
                            movementsPage={movementsPage}
                            setMovementsPage={setMovementsPage}
                            movementsTotalPages={movementsTotalPages}
                            itemsPerPage={ITEMS_PER_PAGE}
                            movementsTable={inventoryTable ?? null}
                        />
                    )}
                </div>
            </main>

            {movementModal.open && movementModal.row && (
                <MovementModal
                    isOpen={movementModal.open}
                    onClose={handleCloseMovementModal}
                    row={movementModal.row}
                    suppliersTableId={suppliersTableId ?? ''}
                    onCreateMovement={createMovement}
                    onSuccess={handleMovementSuccess}
                    saleProduct={saleProducts.some((p) => p.id === String(movementModal.row?.data.productId))}
                    onOpenOpeningStock={valuedStock.canWrite || !valuedUnitId ? () => openOpeningFor(String(movementModal.row?.data.unitId)) : undefined}
                    onImportOpeningStock={valuedStock.canWrite || !valuedUnitId ? () => importOpeningFor(String(movementModal.row?.data.unitId)) : undefined}
                />
            )}

            {entry && entry.unitId === valuedUnitId && (
                <StockEntryModal
                    key={`${entry.kind}:${entry.unitId}`}
                    kind={entry.kind}
                    unitId={entry.unitId}
                    products={saleProducts}
                    unvalued={unvaluedList}
                    only={entry.only}
                    onClose={() => setEntry(null)}
                    onSaved={handleStockChanged}
                    onSwitchToValuation={(only) => setEntry({ kind: 'VALUATION', unitId: entry.unitId, only })}
                />
            )}

            {importUnitId && (
                <ImportAssistant
                    kind="IMPORT_STOCK"
                    unitId={importUnitId}
                    onClose={() => setImportUnitId(null)}
                    onDataChanged={handleStockChanged}
                    onGoToAdjustments={goToAdjustments}
                />
            )}

            <GenericDataSidebar
                isOpen={!!selectedItem}
                onClose={handleCloseSidebar}
                table={selectedItem?.table ?? null}
                record={selectedItem?.record ?? null}
                onRefresh={refetchInventory}
            />
        </div>
    );
}
