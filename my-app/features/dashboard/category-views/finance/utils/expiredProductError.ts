/** Recusa do servidor por produto vencido na unidade (400 `PRODUCT_EXPIRED`, CP-11), pronta para o texto da tela. */
export function expiredProductError(err: unknown): { product: string; date: string } | null {
    const e = err as { code?: unknown; details?: { productName?: unknown; nextExpiryDate?: unknown } } | null | undefined;
    if (e?.code !== 'PRODUCT_EXPIRED') return null;
    return {
        product: String(e.details?.productName ?? ''),
        date: String(e.details?.nextExpiryDate ?? '').slice(0, 10).split('-').reverse().join('/'),
    };
}
