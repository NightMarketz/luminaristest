'use client';

/**
 * ProductsTable - Tabela de produtos com estoque por unidade
 * 
 * @description
 * Componente de tabela extraído para simplificar o InternalProductsView.
 * Renderiza a lista de produtos com suas respectivas linhas de estoque.
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'next-i18next';
import { ProductRow } from './ProductRow';
import { VariantGroupRow } from './VariantGroupRow';
import { variantGroupOf, type VariantGroup } from '../utils/variantGroups';
import { useTableColumnControls, ColumnDefinition } from '../../shared/hooks/useTableColumnControls';
import { useColumnSort } from '../../shared/hooks/useColumnSort';
import { MdArrowUpward, MdArrowDownward, MdUnfoldMore } from 'react-icons/md';
import type { SortOption } from '../../shared/SortSelect';
import { CustomizeColumnsPanel } from '../../../shared/components/CustomizeColumnsPanel';
import { isTableSchema, type ITableSchema } from '../../../components/shared/dynamic-tables.client';
import type {
    DynamicRecord,
    ProductData,
    UnitData,
    InventoryLookup
} from '../hooks/useProductsData';
import { ConfirmModal } from '@/components/ui/feedback/ConfirmModal';
import { isActiveProduct } from '../../../shared/utils/isActiveProduct';
import { unitOfMeasureOf } from '../../../shared/utils/unitOfMeasure';
import type { RecordFormRules } from '../../../components/forms/recordFormRules';

import { sortableThProps } from '../../shared/hooks/a11yProps';
// ─────────────────────────────────────────────────────────────
// Module-level constants (stable references, never recreated on render)
// ─────────────────────────────────────────────────────────────

const STRUCTURAL = new Set(['name', 'productName', 'salePrice', 'stock', 'isActive']);

const COL_TO_FIELD: Record<string, string> = {
    product:  'name',
    sku:      'sku',
    category: 'category',
    brand:    'brand',
    type:     'usageType',
};



interface ProductsTableProps {
    products: DynamicRecord<ProductData>[];
    units: DynamicRecord<UnitData>[];
    inventoryLookup: InventoryLookup;
    productTableId: string;
    productSchema: { schema?: unknown } | null;
    inventoryTableId: string;
    inventorySchema: { schema?: unknown } | null;
    onProductEdit: () => void;
    onInventoryEdit: () => void;
    onDeleteConfirm?: (product: DynamicRecord<ProductData>) => Promise<void>;
    /** Inativar e reativar; ausente quando a conta ainda não tem o campo. */
    onSetActive?: (product: DynamicRecord<ProductData>, isActive: boolean) => Promise<void>;
    onCreateVariants?: (product: DynamicRecord<ProductData>) => void;
    /** Grupos da lista (id do produto de origem → nome e contagem). */
    variantGroups?: Map<string, VariantGroup>;
    formRules?: RecordFormRules;
    activeSortConfig?: SortOption | null;
    onSortChange?: (sort: SortOption | null) => void;
    isWidgetMode?: boolean;
    hasInventory?: boolean;
    hasUnits?: boolean;
    productRelationLookups?: Record<string, Map<string, string>>;
}

export function ProductsTable({
    products,
    units,
    inventoryLookup,
    productTableId,
    productSchema,
    inventoryTableId,
    inventorySchema,
    onProductEdit,
    onInventoryEdit,
    onDeleteConfirm,
    onSetActive,
    onCreateVariants,
    variantGroups,
    formRules,
    activeSortConfig,
    onSortChange,
    isWidgetMode = false,
    hasInventory = true,
    hasUnits = true,
    productRelationLookups = {},
}: ProductsTableProps) {
    const { t } = useTranslation(['common', 'database']);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [closedGroups, setClosedGroups] = useState<string[]>([]);
    const toggleGroup = useCallback((id: string) => setClosedGroups(prev => (prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id])), []);
    const [productToDelete, setProductToDelete] = useState<DynamicRecord<ProductData> | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    // `blocked` = chegou aqui porque apagar foi recusado: o diálogo explica e oferece inativar.
    const [inactivation, setInactivation] = useState<{ product: DynamicRecord<ProductData>; blocked: boolean } | null>(null);
    const [isInactivating, setIsInactivating] = useState(false);
    const [inactivateError, setInactivateError] = useState<string | null>(null);

    const openInactivation = useCallback((product: DynamicRecord<ProductData>, blocked = false) => {
        setInactivateError(null);
        setInactivation({ product, blocked });
    }, []);

    const handleInactivateConfirm = useCallback(async () => {
        if (!inactivation || !onSetActive) return;
        setIsInactivating(true);
        setInactivateError(null);
        try {
            await onSetActive(inactivation.product, false);
            setInactivation(null);
        } catch (err: unknown) {
            setInactivateError(err instanceof Error ? err.message : t('products_view.inactivate_error', 'Não foi possível inativar o produto.'));
        } finally {
            setIsInactivating(false);
        }
    }, [inactivation, onSetActive, t]);

    const handleToggleActive = useCallback((product: DynamicRecord<ProductData>) => {
        if (isActiveProduct(product)) openInactivation(product);
        else void onSetActive?.(product, true).catch(() => undefined); // o aviso de erro já sai do serviço
    }, [openInactivation, onSetActive]);

    const stockByUnit = useMemo(() => {
        if (!inactivation) return [];
        const byUnit = inventoryLookup[inactivation.product.id] ?? {};
        return units
            .map(u => ({ id: u.id, name: String(u.data?.name ?? ''), stock: Number(byUnit[u.id]?.data?.stock ?? 0) }))
            .filter(u => u.stock !== 0);
    }, [inactivation, inventoryLookup, units]);

    const handleDeleteConfirm = useCallback(async () => {
        if (!productToDelete) return;
        setIsDeleting(true);
        setDeleteError(null);
        try {
            if (onDeleteConfirm) await onDeleteConfirm(productToDelete);
            else onProductEdit();
            setProductToDelete(null);
        } catch (err: unknown) {
            // 400 = o cadastro recusou: o produto tem estoque ou está em venda. Ativo, dá para inativar no lugar.
            const refused = (err as { status?: number } | null)?.status === 400;
            if (refused && onSetActive && isActiveProduct(productToDelete)) {
                setProductToDelete(null);
                openInactivation(productToDelete, true);
            } else if (refused) {
                setDeleteError(t('products_view.delete_blocked', 'Este produto não pode ser apagado porque tem estoque ou está em uso em vendas ou outros cadastros.'));
            } else {
                setDeleteError(err instanceof Error ? err.message : t('products_view.delete_error', 'Não foi possível apagar o produto.'));
            }
        } finally {
            setIsDeleting(false);
        }
    }, [productToDelete, onDeleteConfirm, onProductEdit, onSetActive, openInactivation, t]);

    const productDataColumns = useMemo(() => {
        if (!isTableSchema(productSchema?.schema)) return [];
        return productSchema!.schema!.fields.filter(f => !f.hidden && !STRUCTURAL.has(f.name)).map(f => ({
            id: f.name === 'usageType' ? 'type' : f.name,
            label: String(t(`database:fields.${f.name}`, f.label || f.name)),
            type: f.type,
            defaultVisible: ['sku', 'usageType'].includes(f.name),
            defaultWidth: f.type === 'number' ? 120 : 150,
            minWidth: 30,
        }));
    }, [productSchema, t]);

    const initialColumns = useMemo(() => {
        const cols: ColumnDefinition[] = [
            { id: 'product', label: t('database:fields.product', 'Product / Identification'), type: 'string', defaultVisible: true, defaultWidth: 350, minWidth: 30 },
            ...productDataColumns,
        ];
        if (hasUnits && hasInventory) cols.push({ id: 'unit', label: t('database:fields.unitId', 'Business Unit'), type: 'relation', defaultVisible: true, defaultWidth: 150, minWidth: 30 });
        if (hasInventory) {
            cols.push({ id: 'price',    label: t('database:fields.salePrice', 'Unit Price'),  type: 'number', defaultVisible: true, defaultWidth: 130, minWidth: 30 });
            cols.push({ id: 'quantity', label: t('database:fields.quantity', 'Quantity'),     type: 'number', defaultVisible: true, defaultWidth: 120, minWidth: 30 });
        }
        cols.push({ id: 'actions', label: t('actionsColumn', 'Actions'), type: 'actions', defaultVisible: !isWidgetMode, defaultWidth: 90, minWidth: 20 });
        return cols;
    }, [t, productDataColumns, hasUnits, hasInventory, isWidgetMode]);

    const { columns, visibleCols, toggleColumn, isVisible, colWidths, tableWidth, onMouseDown, activeResizingColId, moveColumn, resetColumns } = useTableColumnControls(initialColumns, 'lum-products-grid-config');

    const numericColIds = useMemo(() => {
        const schema = productSchema?.schema;
        if (!schema || !isTableSchema(schema)) return new Set<string>();
        return new Set(schema.fields.filter(f => f.type === 'number').map(f => f.name));
    }, [productSchema]);

    const { isSortable, handleColSort, getColSortState } = useColumnSort(
        activeSortConfig ?? null,
        onSortChange ?? (() => {}),
        { colToField: COL_TO_FIELD }
    );

    const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
    useEffect(() => {
        setPortalRoot(document.getElementById('products-table-actions-portal'));
    }, []);

    return (
        <div className="flex flex-col gap-2 h-full">
            {!isWidgetMode && portalRoot && createPortal(
                <CustomizeColumnsPanel
                    columns={columns}
                    visibleCols={visibleCols}
                    onToggle={toggleColumn}
                    onMoveColumn={moveColumn}
                    onReset={resetColumns}
                    isOpen={isMenuOpen}
                    onOpenChange={setIsMenuOpen}
                    isWidgetMode={isWidgetMode}
                />,
                portalRoot
            )}

            <div className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-gray-800 rounded-xl shadow-sm flex-1 overflow-auto custom-scrollbar relative">
                <table className="divide-y divide-gray-200 dark:divide-gray-800 border-collapse table-fixed" style={{ width: `max(100%, ${tableWidth}px)` }}>
                    <colgroup>
                        {columns.map(col => {
                            if (!isVisible(col.id)) return null;
                            const width = colWidths[col.id];
                            return <col key={`col-${col.id}`} style={{ width, minWidth: width, maxWidth: width }} />;
                        })}
                        <col style={{ width: 'auto' }} />
                    </colgroup>
                    <thead className="bg-gray-100/50 dark:bg-neutral-800/50 sticky top-0 z-10 w-full shadow-sm">
                        <tr>
                            {columns.filter(col => isVisible(col.id)).map((col) => {
                                const isRight = numericColIds.has(col.id) || col.id === 'price' || col.id === 'quantity';
                                const isCenter = col.id === 'type' || col.id === 'actions' || col.id === 'category' || col.id === 'brand' || col.id === 'sku';
                                const alignClass = isRight ? 'text-right' : isCenter ? 'text-center' : 'text-left';
                                const sortable = isSortable(col);
                                const sortState = getColSortState(col.id);

                                return (
                                    <th
                                        key={col.id}
                                        scope="col"
                                        title={col.label}
                                        {...sortableThProps(sortable, sortState, () => handleColSort(col.id))}
                                        className={`px-2 py-3 text-[11px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-wider border-b border-gray-200 dark:border-gray-800 select-none group relative z-20 hover:bg-gray-200/80 dark:hover:bg-neutral-700/50 transition-colors ${sortable ? 'cursor-pointer' : ''} ${alignClass}`}
                                    >
                                        <div className="flex items-center gap-1 w-full" style={{ justifyContent: isRight ? 'flex-end' : isCenter ? 'center' : 'flex-start' }}>
                                            <span className="truncate">{col.label}</span>
                                            {sortable && (
                                                <span className={`shrink-0 transition-opacity ${sortState ? 'opacity-100 text-blue-500' : 'opacity-0 group-hover:opacity-40'}`}>
                                                    {sortState?.direction === 'desc'
                                                        ? <MdArrowDownward size={13} />
                                                        : sortState
                                                        ? <MdArrowUpward size={13} />
                                                        : <MdUnfoldMore size={13} />}
                                                </span>
                                            )}
                                        </div>
                                        <div
                                            className={`absolute right-0 top-1.5 bottom-1.5 w-1 cursor-col-resize z-20 touch-none rounded-full transition-colors duration-200 ${activeResizingColId === col.id ? 'bg-blue-600 dark:bg-blue-500 scale-x-150' : 'bg-transparent group-hover:bg-gray-300 dark:group-hover:bg-neutral-700 hover:!bg-blue-500 dark:hover:!bg-blue-400'}`}
                                            onMouseDown={(e) => { e.stopPropagation(); onMouseDown(e, col.id); }}
                                        />
                                    </th>
                                );
                            })}
                            <th className="px-2 py-3 border-b border-gray-200 dark:border-gray-800"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800 bg-white dark:bg-neutral-950 w-full block sm:table-row-group">
                        {products.map((product, index) => {
                            const groupId = variantGroupOf(product);
                            const group = groupId ? variantGroups?.get(groupId) : undefined;
                            const isClosed = !!group && closedGroups.includes(groupId!);
                            const startsGroup = !!group && (index === 0 || variantGroupOf(products[index - 1]) !== groupId);
                            return (
                            <React.Fragment key={product.id}>
                            {startsGroup && (
                                <VariantGroupRow
                                    group={group}
                                    colSpan={columns.filter(c => isVisible(c.id)).length + 1}
                                    isOpen={!isClosed}
                                    onToggle={() => toggleGroup(groupId!)}
                                />
                            )}
                            {!isClosed && <ProductRow
                                product={product}
                                units={units}
                                inventoryLookup={inventoryLookup}
                                productTableId={productTableId}
                                productSchema={productSchema}
                                inventoryTableId={inventoryTableId}
                                inventorySchema={inventorySchema}
                                onProductEdit={onProductEdit}
                                onInventoryEdit={onInventoryEdit}
                                isWidgetMode={isWidgetMode}
                                isVisible={isVisible}
                                orderedCols={columns.filter(c => isVisible(c.id)).map(c => c.id)}
                                onDeleteClick={(product) => setProductToDelete(product)}
                                onToggleActive={onSetActive ? handleToggleActive : undefined}
                                onCreateVariants={onCreateVariants}
                                formRules={formRules}
                                productRelationLookups={productRelationLookups}
                                hasInventory={hasInventory}
                                hasUnits={hasUnits}
                            />}
                            </React.Fragment>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <ConfirmModal
                isOpen={productToDelete !== null}
                onClose={() => {
                    setProductToDelete(null);
                    setDeleteError(null);
                }}
                onConfirm={handleDeleteConfirm}
                isLoading={isDeleting}
                error={deleteError}
                title={t('products_view.delete_title', 'Apagar produto?')}
                message={t('products_view.delete_message', 'O produto sai do cadastro. Para só parar de vender e poder voltar atrás, use Inativar.')}
                confirmLabel={t('products_view.delete_confirm', 'Sim, apagar')}
            />

            <ConfirmModal
                isOpen={inactivation !== null}
                onClose={() => setInactivation(null)}
                onConfirm={handleInactivateConfirm}
                variant="warning"
                isLoading={isInactivating}
                error={inactivateError}
                title={t('products_view.inactivate_title', 'Inativar "{{name}}"?', { name: String(inactivation?.product.data?.name ?? '') })}
                message={[
                    inactivation?.blocked && t('products_view.delete_blocked', 'Este produto não pode ser apagado porque tem estoque ou está em uso em vendas ou outros cadastros.'),
                    t('products_view.inactivate_message', 'O produto sai da lista e não entra em venda nova. Vendas abertas com ele continuam, e dá para reativar quando quiser.'),
                ].filter(Boolean).join(' ')}
                confirmLabel={t('confirm_inactivate', 'Sim, inativar')}
            >
                {hasInventory && (
                    <div className="text-xs text-gray-600 dark:text-gray-300">
                        <p className="font-bold">{t('products_view.stock_kept', 'Saldo que continua no estoque:')}</p>
                        {stockByUnit.length === 0 ? (
                            <p>{t('products_view.no_stock', 'Sem saldo em nenhuma unidade.')}</p>
                        ) : (
                            <ul>
                                {stockByUnit.map(u => <li key={u.id}>{`${u.name}: ${u.stock} ${unitOfMeasureOf(inactivation!.product)}`}</li>)}
                            </ul>
                        )}
                    </div>
                )}
            </ConfirmModal>
        </div>
    );
}
