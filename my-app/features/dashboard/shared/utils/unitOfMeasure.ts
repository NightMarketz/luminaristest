/** Unidade de medida do produto; linha gravada antes do campo existir vale `UN`. */
export const unitOfMeasureOf = (record: { data?: object | null }): string =>
    String((record.data as Record<string, unknown> | null | undefined)?.unitOfMeasure || 'UN');
