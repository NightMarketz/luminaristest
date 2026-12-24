'use client';

import { useState, useMemo, useCallback } from 'react';
import { useTranslation } from 'next-i18next';
import { intlLocale } from '@/lib/utils/locale';
import { filterByQuery } from '../../../shared/utils/formatters';
import { getSearchableFields } from '../../shared/utils/sortUtils';
import type { SortOption } from '../../shared/SortSelect';
import { sortRecords } from '../../shared/SortSelect';
import { notify } from '../../../../../lib/notifications/notify';
import type { IDynamicTableData } from '../../../components/shared/dynamic-tables.client';
import { isActiveProduct } from '../../../shared/utils/isActiveProduct';
import { isLowStockRow } from '../lowStock';
import { expiryStatus, todayInUnit, type ExpiryStatus } from '../expiry';

// ─────────────────────────────────────────────────────────────
// Module-level constants — stable references, never recreated on render
// ─────────────────────────────────────────────────────────────

const ITEMS_PER_PAGE = 25;

// ─────────────────────────────────────────────────────────────

interface UseInventoryLogicProps {
    products: IDynamicTableData[];
    inventoryLookup: Record<string, Record<string, IDynamicTableData>>;
    units: IDynamicTableData[];
    movements: IDynamicTableData[];
    onSaveInlinePrice: (invRecordId: string, newPrice: number) => Promise<void>;
    productsSchema?: unknown;
    movementsSchema?: unknown;
}

export function useInventoryLogic({
    products: allProducts,
    inventoryLookup,
    units,
    movements,
    onSaveInlinePrice,
    productsSchema,
    movementsSchema,
}: UseInventoryLogicProps) {
    const { i18n } = useTranslation();
    const activeLocale = intlLocale(i18n.language);

    // --- Filtering State ---
    const [query, setQuery]               = useState('');
    const [unitFilter, setUnitFilter]     = useState('');
    const [lowStockOnly, setLowStockOnly] = useState(false);
    const [expiryFilter, setExpiryFilter] = useState<ExpiryStatus | ''>('');
    const [sortConfig, setSortConfig]     = useState<SortOption | null>(null);

    // --- Modal State ---
    const [movementModal, setMovementModal] = useState<{ open: boolean; row: IDynamicTableData | null }>({ open: false, row: null });

    // --- Inline Edit State ---
    const [editingPriceId, setEditingPriceId]     = useState<string | null>(null);
    const [editingPriceValue, setEditingPriceValue] = useState<string>('');
    const [isSavingPrice, setIsSavingPrice]         = useState(false);

    // --- Stock Pagination State ---
    const [stockPage, setStockPage] = useState(1);

    // --- Movements Filter + Pagination State ---
    const [movementsQuery, setMovementsQuery]               = useState('');
    const [movementsTypeFilter, setMovementsTypeFilter]     = useState('');
    const [movementsPage, setMovementsPage]                 = useState(1);

    // Produto inativo só aparece enquanto tem saldo em alguma unidade (CP-6).
    const products = useMemo(
        () => allProducts.filter(p => isActiveProduct(p) || Object.values(inventoryLookup[p.id] || {}).some(inv => Number(inv.data.stock || 0) !== 0)),
        [allProducts, inventoryLookup]
    );

    // "Hoje" de cada unidade, no fuso dela: decide vencido e vencendo (CP-9).
    const todayByUnit = useMemo(
        () => Object.fromEntries(units.map(u => [u.id, todayInUnit(u.data.timeZone)])) as Record<string, string>,
        [units]
    );
    const getExpiryStatus = useCallback(
        (unitId: string, inv: IDynamicTableData | undefined) => expiryStatus(inv?.data.nextExpiryDate, todayByUnit[unitId] ?? todayInUnit(undefined)),
        [todayByUnit]
    );

    // Os alertas valem por linha (produto × unidade): a tabela mostra só as unidades que casam (CP-8, CP-10).
    const hasRowFilter = lowStockOnly || expiryFilter !== '';
    const matchesRowFilter = useCallback(
        (product: IDynamicTableData, unitId: string, inv: IDynamicTableData | undefined) =>
            (!lowStockOnly || (!!inv && isActiveProduct(product) && isLowStockRow(inv.data)))
            && (!expiryFilter || getExpiryStatus(unitId, inv) === expiryFilter),
        [lowStockOnly, expiryFilter, getExpiryStatus]
    );

    // --- Filter Logic ---
    const filteredProducts = useMemo(() => {
        let result = filterByQuery(products, query, getSearchableFields(productsSchema));

        if (hasRowFilter) {
            result = result.filter(prod => Object.entries(inventoryLookup[prod.id] || {}).some(
                ([unitId, inv]) => (!unitFilter || unitId === unitFilter) && matchesRowFilter(prod, unitId, inv)
            ));
        }

        if (sortConfig) {
            result = sortRecords(result, sortConfig);
        } else {
            result.sort((a, b) => String(a.data.name || '').localeCompare(String(b.data.name || ''), activeLocale));
        }

        return result;
    }, [products, query, hasRowFilter, matchesRowFilter, unitFilter, inventoryLookup, sortConfig, activeLocale, productsSchema]);

    // --- Stock Pagination ---
    const totalStockPages = Math.ceil(filteredProducts.length / ITEMS_PER_PAGE);
    const paginatedProducts = useMemo(() => {
        const start = (stockPage - 1) * ITEMS_PER_PAGE;
        return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
    }, [filteredProducts, stockPage]);

    // --- Units ---
    const activeUnits = useMemo(() => {
        if (unitFilter) return units.filter(u => u.id === unitFilter);
        return units;
    }, [units, unitFilter]);

    const unitOptions = useMemo(() =>
        units.map(u => ({ id: u.id, name: String(u.data.name || 'Unidade') })),
    [units]);

    // --- Stats ---
    const stats = useMemo(() => {
        const totalSkus = products.length;
        let totalItems = 0;
        let criticalItems = 0;
        let expiringItems = 0;
        let expiredItems = 0;
        let totalValue = 0;

        const listedIds = new Set(products.map(p => p.id));
        const inactiveIds = new Set(allProducts.filter(p => !isActiveProduct(p)).map(p => p.id));
        Object.entries(inventoryLookup).forEach(([productId, unitMap]) => {
            Object.entries(unitMap).forEach(([unitId, inv]) => {
                const stock     = Number(inv.data.stock     || 0);
                const salePrice = Number(inv.data.salePrice || 0);
                totalItems += stock;
                totalValue += stock * salePrice;
                if (!inactiveIds.has(productId) && isLowStockRow(inv.data)) criticalItems++;
                const expiry = listedIds.has(productId) ? getExpiryStatus(unitId, inv) : null;
                if (expiry === 'expired') expiredItems++;
                else if (expiry === 'expiring') expiringItems++;
            });
        });

        return { totalSkus, totalItems, criticalItems, expiringItems, expiredItems, totalValue };
    }, [allProducts, products, inventoryLookup, getExpiryStatus]);

    // --- Movements Filter ---
    const filteredMovements = useMemo(() => {
        let result = filterByQuery(movements, movementsQuery, getSearchableFields(movementsSchema));
        if (movementsTypeFilter) {
            result = result.filter(m => (m.data.type || 'In') === movementsTypeFilter);
        }
        return result.sort((a, b) =>
            new Date(String(b.data.date || '')).getTime() - new Date(String(a.data.date || '')).getTime()
        );
    }, [movements, movementsQuery, movementsTypeFilter, movementsSchema]);

    // --- Movements Pagination ---
    const movementsTotalPages = Math.ceil(filteredMovements.length / ITEMS_PER_PAGE);
    const paginatedMovements = useMemo(() => {
        const start = (movementsPage - 1) * ITEMS_PER_PAGE;
        return filteredMovements.slice(start, start + ITEMS_PER_PAGE);
    }, [filteredMovements, movementsPage]);

    // --- Wrapped Handlers — reset pages inline, no useEffect watcher needed ---
    const handleQueryChange            = useCallback((v: string)            => { setQuery(v);              setStockPage(1);     }, []);
    const handleUnitFilterChange       = useCallback((v: string)            => { setUnitFilter(v);         setStockPage(1);     }, []);
    const handleLowStockChange         = useCallback((v: boolean)           => { setLowStockOnly(v);       setStockPage(1);     }, []);
    const handleExpiryFilterChange     = useCallback((v: ExpiryStatus | '') => { setExpiryFilter(v);       setStockPage(1);     }, []);
    const handleSortChange             = useCallback((v: SortOption | null) => { setSortConfig(v);         setStockPage(1);     }, []);
    const handleMovementsQueryChange   = useCallback((v: string)            => { setMovementsQuery(v);     setMovementsPage(1); }, []);
    const handleMovementsTypeChange    = useCallback((v: string)            => { setMovementsTypeFilter(v); setMovementsPage(1); }, []);

    // --- Inline Price Save — delegates HTTP to data hook via callback ---
    const handleSaveInlinePrice = useCallback(async (invRecordId: string, newPrice: number) => {
        try {
            setIsSavingPrice(true);
            await onSaveInlinePrice(invRecordId, newPrice);
            setEditingPriceId(null);
            setEditingPriceValue('');
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Erro ao salvar preço.';
            notify(msg, 'error');
        } finally {
            setIsSavingPrice(false);
        }
    }, [onSaveInlinePrice]);

    return {
        // Filter state — exposed via wrapped handlers
        query,        setQuery:        handleQueryChange,
        unitFilter,   setUnitFilter:   handleUnitFilterChange,
        lowStockOnly, setLowStockOnly: handleLowStockChange,
        expiryFilter, setExpiryFilter: handleExpiryFilterChange,
        sortConfig,   setSortConfig:   handleSortChange,

        // Modal + inline edit state
        movementModal, setMovementModal,
        editingPriceId, setEditingPriceId,
        editingPriceValue, setEditingPriceValue,
        isSavingPrice,

        // Movements filter state
        movementsQuery, setMovementsQuery:           handleMovementsQueryChange,
        movementsTypeFilter, setMovementsTypeFilter: handleMovementsTypeChange,

        // Stock computed + pagination
        filteredProducts,
        hasRowFilter,
        matchesRowFilter,
        getExpiryStatus,
        paginatedProducts,
        stockPage, setStockPage,
        totalStockPages,

        // Movements computed + pagination
        filteredMovements,
        paginatedMovements,
        movementsPage, setMovementsPage,
        movementsTotalPages,

        // Other computed
        activeUnits,
        unitOptions,
        stats,

        // Actions
        handleSaveInlinePrice,

        // Constant (consumed by view for pagination display)
        ITEMS_PER_PAGE,
    };
}
