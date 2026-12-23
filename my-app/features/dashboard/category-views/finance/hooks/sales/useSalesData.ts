'use client';

import { useMemo, useState, useCallback } from 'react';
import type { IDynamicTable, IDynamicTableData } from '../../../../components/shared/dynamic-tables.client';
import { useTableData } from '../../../../components/shared/dynamic-tables.client';
import { normalizeRows } from '../../utils/normalizers';
import { useSalesAnalytics } from '../analytics/useSalesAnalytics';
import { useFinanceData } from '../shared/useFinanceData';
import { useTableRelationLookups } from '../../../../shared/hooks/useTableRelationLookups';
import { FinanceService } from '../../services/FinanceService';
import { salesService, type SalePaymentMethod } from '@/lib/services/sales.service';
import { SaleRecord, SaleItemRecord } from '../../types/sales.types';
import type { StockIndexEntry } from '../../components/sales/create/types';
import { expiryStatus, todayInUnit } from '../../../inventory/expiry';

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

function mapToRecord(m?: Map<string, string>): Record<string, string> {
    return m ? Object.fromEntries(m) : {};
}

/**
 * O motor grava o campo `date` (date-only) como ISO à meia-noite UTC (`2026-12-01T00:00:00.000Z`); lido como instante, em UTC-3 vira
 * o dia anterior às 21h. Só essa forma é reduzida a `YYYY-MM-DD` — qualquer outro valor (instante real, ausente) passa intacto.
 */
const ENGINE_DAY_ISO = /^\d{4}-\d{2}-\d{2}T00:00:00(\.000)?Z$/;
function withWrittenDay(row: IDynamicTableData): IDynamicTableData {
    const date = row.data?.date;
    return typeof date === 'string' && ENGINE_DAY_ISO.test(date) ? { ...row, data: { ...row.data, date: date.slice(0, 10) } } : row;
}

// ─────────────────────────────────────────────────────────────

/**
 * Hook para gerenciar o carregamento e normalização de dados de vendas
 */
export function useSalesData(tables: IDynamicTable[]) {
    // 1. Descoberta de tabelas
    const { salesTable, saleItemsTable } = useFinanceData(tables);

    // 2. Descoberta da tabela de product units (para stock lookup no modal Nova Venda)
    const productUnitsTable = useMemo(
        () => tables.find(t =>
            t.name === 'Product Units' ||
            t.name === 'productUnits' ||
            (t.category === 'inventory' && t.name.toLowerCase().includes('unit'))
        ) || null,
        [tables]
    );

    // Unidades: o fuso de cada uma decide se a validade do produto já venceu (CP-11).
    const unitsTable = useMemo(() => tables.find(t => t.name.toLowerCase() === 'units') || null, [tables]);

    // 3. Fetch de dados
    const {
        records: rawSaleRecords,
        isLoading: isLoadingSales,
        error: salesError,
        refetch
    } = useTableData(salesTable?.id || '');
    // A data da venda entra no módulo como o DIA escrito (todos os consumidores — lista, filtro de período, analítica — já leem certo).
    const saleRecords = useMemo(() => (rawSaleRecords || []).map(withWrittenDay), [rawSaleRecords]);

    const {
        table: saleItemsData,
        records: saleItemRecords,
        isLoading: isLoadingItems,
        error: itemsError,
        refetch: refetchItems
    } = useTableData(saleItemsTable?.id || '');

    const { records: rawProductUnits } = useTableData(productUnitsTable?.id || '');
    const { records: rawUnits } = useTableData(unitsTable?.id || '');

    // 4. Normalização
    const salesList = useMemo(() => normalizeRows<SaleRecord>(saleRecords || []), [saleRecords]);
    const itemsList = useMemo(() => normalizeRows<SaleItemRecord>(saleItemRecords || []), [saleItemRecords]);

    // 5. Stock index — flat map `${productId}|${unitId}` → { stock, reserved, salePrice, expired }
    const stockIndex = useMemo((): Record<string, StockIndexEntry> => {
        const idx: Record<string, StockIndexEntry> = {};
        const timeZones = new Map((rawUnits || []).map(u => [u.id, u.data?.timeZone]));
        (rawProductUnits || []).forEach(pu => {
            // useTableData always returns IDynamicTableData — pu.data is Record<string, unknown>
            const d = pu.data;
            if (!d?.productId || !d?.unitId) return;
            const key = `${String(d.productId)}|${String(d.unitId)}`;
            idx[key] = {
                stock: Number(d.stock ?? 0),
                reserved: Number(d.reserved ?? 0),
                salePrice: Number(d.salePrice ?? 0),
                expired: expiryStatus(d.nextExpiryDate, todayInUnit(timeZones.get(String(d.unitId)))) === 'expired',
            };
        });
        return idx;
    }, [rawProductUnits, rawUnits]);

    // 6. Analytics
    const analytics = useSalesAnalytics(saleRecords || [], saleItemRecords || []);

    // 7. Relation Maps — useTableRelationLookups (Gold Standard)
    const { relationLookups: salesLookups, isLoadingRelations: isLoadingSalesRel } =
        useTableRelationLookups(salesTable, tables);
    const { relationLookups: itemsLookups, isLoadingRelations: isLoadingItemsRel } =
        useTableRelationLookups(saleItemsData, tables);
    const isLoadingRelations = isLoadingSalesRel || isLoadingItemsRel;

    const customerNameMap = useMemo(() => mapToRecord(salesLookups.customerId), [salesLookups]);
    const unitNameMap     = useMemo(() => mapToRecord(salesLookups.unitId),     [salesLookups]);
    const productNameMap  = useMemo(() => mapToRecord(itemsLookups.productId),  [itemsLookups]);
    const serviceNameMap  = useMemo(() => mapToRecord(itemsLookups.serviceId),  [itemsLookups]);
    const packageNameMap  = useMemo(() => mapToRecord(itemsLookups.packageId),  [itemsLookups]);

    // 8. Mutation: updateSale
    const [updating, setUpdating] = useState<string | null>(null);
    const salesTableId = salesTable?.id;

    const updateSale = useCallback(async (
        saleId: string,
        payload: Record<string, unknown>,
        successMessage?: string
    ): Promise<void> => {
        if (!salesTableId) return;
        try {
            setUpdating(saleId);
            await FinanceService.updateSale(salesTableId, saleId, payload, successMessage);
            await Promise.all([refetch(), refetchItems()]);
        } catch {
            // Erro notificado pelo apiClient
        } finally {
            setUpdating(null);
        }
    }, [salesTableId, refetch, refetchItems]);

    // 9. Mutations dedicadas do ciclo da venda (LAC-A): pay/cancel/return vão às rotas
    // /api/sales/* — NUNCA ao PUT genérico, que bate no immutableAfter da venda Finalized e
    // pula as bridges contábeis. O tableId exigido pelos DTOs .strict() vive AQUI (salesTable.id).
    const runSaleTransition = useCallback(async (
        saleId: string,
        action: (tableId: string) => Promise<unknown>,
    ): Promise<void> => {
        if (!salesTableId) return;
        try {
            setUpdating(saleId);
            await action(salesTableId);
            await Promise.all([refetch(), refetchItems()]);
        } catch {
            // Erro notificado pelo apiClient
        } finally {
            setUpdating(null);
        }
    }, [salesTableId, refetch, refetchItems]);

    const paySale = useCallback((
        saleId: string,
        payment: { paymentMethod: SalePaymentMethod; paymentReference?: string; packageId?: string },
    ) => runSaleTransition(saleId, (tableId) =>
        salesService.paySale({
            tableId,
            saleId,
            paymentMethod: payment.paymentMethod,
            paymentReference: payment.paymentReference,
            packageId: payment.packageId,
        })
    ), [runSaleTransition]);

    const cancelSale = useCallback((saleId: string, reason?: string) =>
        runSaleTransition(saleId, (tableId) =>
            salesService.cancelSale({ tableId, saleId, reason: reason || undefined })
        ), [runSaleTransition]);

    const returnSale = useCallback((saleId: string, reason?: string) =>
        runSaleTransition(saleId, (tableId) =>
            salesService.returnSale({ tableId, saleId, reason: reason || undefined })
        ), [runSaleTransition]);

    const isLoading = isLoadingSales || isLoadingItems || isLoadingRelations;

    return {
        salesTable,
        saleItemsTable,
        salesList,
        itemsList,
        analytics,
        stockIndex,
        productNameMap,
        serviceNameMap,
        packageNameMap,
        customerNameMap,
        unitNameMap,
        isLoading,
        /** A última busca falhou: a lista na tela é a anterior. */
        loadFailed: Boolean(salesError || itemsError),
        refetch,
        refetchItems,
        updating,
        updateSale,
        paySale,
        cancelSale,
        returnSale,
    };
}
