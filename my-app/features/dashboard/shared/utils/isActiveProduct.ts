/** Produto sem `isActive` (gravado antes do campo existir) vale ativo. Referência estável: serve de `filterRecord`. */
export const isActiveProduct = (record: { data?: object | null }): boolean =>
    (record.data as Record<string, unknown> | null | undefined)?.isActive !== false;
