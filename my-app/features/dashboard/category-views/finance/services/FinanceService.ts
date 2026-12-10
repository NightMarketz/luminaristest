/**
 * Funções puras do módulo financeiro: payload do item de venda e URLs de analytics.
 *
 * Não importa `lib/services` (Contrato §3): quem chama a API são os hooks
 * (`hooks/sales/useSaleActions` nas escritas da venda; `hooks/analytics/*` nas leituras).
 */

import type { SaleItemData, NewSaleItem } from '@/features/dashboard/category-views/finance/types/sales.types';
import { lineQuantity } from '../utils/packageSale';

/** Item do modal Nova Venda → linha da tabela de itens (função com retorno declarado, regra do mapper do my-app/CLAUDE.md).
 *  atalho: `SaleItemData` tem index signature — o retorno declarado não barra chave extra; o shape é este literal. */
export function toSaleItemPayload(saleId: string, item: NewSaleItem): SaleItemData {
    return {
        saleId,
        productId: item.productId ?? undefined,
        serviceId: item.serviceId ?? undefined,
        packageId: item.packageId ?? undefined,
        type: item.itemType,
        quantity: lineQuantity(item),
        unitPrice: item.unitPrice || 0,
        commission: item.commission ?? undefined,
        responsibleEmployeeId: item.responsibleEmployeeId ?? undefined,
        appointmentId: item.appointmentId ?? undefined,
        description: item.description ?? undefined,
    };
}

/** URL dos dados de um gráfico: do preset quando há `presetKey`, senão a rota geral. */
export function chartDataUrl(
    chartKey: string,
    datePreset: string,
    presetKey?: string,
    extraParams?: Record<string, string>
): string {
    const search = new URLSearchParams({ key: chartKey, datePreset, ...(extraParams || {}) });
    return presetKey
        ? `/analytics/presets/${encodeURIComponent(presetKey)}/data?${search.toString()}`
        : `/analytics/data?${search.toString()}`;
}

/** URL da descoberta de KPIs de uma tabela. */
export function discoverKpisUrl(tableId: string, datePreset: string): string {
    const search = new URLSearchParams({ datePreset });
    return `/analytics/discover/${encodeURIComponent(tableId)}?${search.toString()}`;
}

/** URL do drill-down; `queryParams` já vem serializado. */
export function drillDownUrl(queryParams: string): string {
    return `/analytics/drill-down?${queryParams}`;
}
