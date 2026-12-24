/** Mínimo usado quando a linha da unidade não tem um gravado. */
export const DEFAULT_REORDER_POINT = 5;

/** Mínimo da linha: ausente, nulo ou ilegível vale o padrão; `0` gravado é mínimo zero de verdade. */
function minimumOf(reorderPoint: unknown): number {
    if (reorderPoint === null || reorderPoint === undefined || reorderPoint === '') return DEFAULT_REORDER_POINT;
    const n = Number(reorderPoint);
    return Number.isFinite(n) ? n : DEFAULT_REORDER_POINT;
}

/** Estoque baixo (CP-8): o disponível (saldo menos reserva) chegou ao mínimo da unidade. */
export function isLowStock(stock: unknown, reserved: unknown, reorderPoint: unknown): boolean {
    return Number(stock || 0) - Number(reserved || 0) <= minimumOf(reorderPoint);
}

/** O mesmo, a partir da linha de estoque de um produto numa unidade. */
export function isLowStockRow(data: Record<string, unknown> | undefined): boolean {
    return isLowStock(data?.stock, data?.reserved, data?.reorderPoint);
}
