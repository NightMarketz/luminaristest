import { z } from 'zod';

/** GET /api/product-catalog/lookup — busca por código lido ou digitado (CP-12). */
export const ProductLookupQuerySchema = z
  .object({
    code: z.string().trim().min(1).max(64),
    unitId: z.string().cuid().optional(),
  })
  .strict();
export type ProductLookupQuery = z.infer<typeof ProductLookupQuerySchema>;

export const ProductLookupResponseSchema = z
  .object({
    match: z.enum(['barcode', 'sku']),
    product: z
      .object({
        id: z.string(),
        name: z.string(),
        brand: z.string().nullable(),
        sku: z.string().nullable(),
        barcode: z.string().nullable(),
        /** `UN` quando a linha ainda não tem o campo. */
        unitOfMeasure: z.string(),
        usageType: z.string().nullable(),
        isActive: z.boolean(),
        variantGroup: z.string().nullable(),
        color: z.string().nullable(),
        size: z.string().nullable(),
      })
      .strict(),
    /** Nulo sem `unitId` ou quando o produto não tem linha naquela unidade. */
    productUnit: z
      .object({
        id: z.string(),
        unitId: z.string(),
        salePrice: z.number().nullable(),
        stock: z.number().int(),
        reserved: z.number().int(),
        available: z.number().int(),
        reorderPoint: z.number().int().nullable(),
        /** O dia escrito na validade. */
        nextExpiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
        /** Dia escrito menor que hoje no fuso da unidade: a venda recusa (CP-11). */
        expired: z.boolean(),
      })
      .strict()
      .nullable(),
  })
  .strict();
export type ProductLookupResponse = z.infer<typeof ProductLookupResponseSchema>;
