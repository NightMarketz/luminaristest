'use client';

import { useCallback, useMemo } from 'react';
import { DynamicTableService } from '@/lib/services/dynamic-table.service';
import type { SaleData, NewSaleItem } from '../../types/sales.types';
import { toSaleItemPayload } from '../../services/FinanceService';

export interface SaleActions {
    /** Cria a venda e depois os itens; devolve o id da venda. */
    createSaleWithItems: (
        salesTableId: string,
        saleItemsTableId: string,
        saleData: SaleData,
        items: NewSaleItem[]
    ) => Promise<string>;
    /** PUT genérico da venda (rascunho, finalização por update). */
    updateSale: (
        salesTableId: string,
        saleId: string,
        saleData: Partial<SaleData>,
        successMessage?: string
    ) => Promise<unknown>;
}

/**
 * Escritas da venda sobre as tabelas dinâmicas (Contrato §3: o hook fica entre a tela e `lib/services`).
 * As ações devolvem a Promise e têm identidade estável; quem chama decide aviso, estado e recarga.
 *
 * Forma: só ações, sem `saving` (BRIEF §5.2) — o "enviando" é de quem chama (`useSalesCreateForm`,
 * `useSalesData`) e cobre também o que vem depois da escrita.
 */
export function useSaleActions(): SaleActions {
    const createSaleWithItems = useCallback<SaleActions['createSaleWithItems']>(async (salesTableId, saleItemsTableId, saleData, items) => {
        // 1. Cria o registro da venda
        const saleResponse = await DynamicTableService.createRecord(salesTableId, { data: saleData }) as { data?: { id?: string }; id?: string };
        const saleId = saleResponse?.data?.id ?? saleResponse?.id;

        if (!saleId) {
            throw new Error('Failed to create sale: No ID returned');
        }

        // 2. Cria os itens em paralelo
        await Promise.all(items.map(item =>
            DynamicTableService.createRecord(saleItemsTableId, { data: toSaleItemPayload(saleId, item) })
        ));

        return saleId;
    }, []);

    const updateSale = useCallback<SaleActions['updateSale']>((salesTableId, saleId, saleData, successMessage) => (
        DynamicTableService.updateRecord(
            salesTableId,
            saleId,
            { data: saleData },
            { successMessage: successMessage }
        )
    ), []);

    return useMemo(() => ({ createSaleWithItems, updateSale }), [createSaleWithItems, updateSale]);
}
