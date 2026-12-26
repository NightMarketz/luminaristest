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

const VARIANT_LABEL_MAX = 40;
const VariantLabelListSchema = z.array(z.string().trim().min(1).max(VARIANT_LABEL_MAX)).max(20).default([]);

export const ProductVariantParamsSchema = z.object({ productId: z.string().cuid() }).strict();

/** POST /api/product-catalog/products/:productId/variants — uma linha de produto por combinação de cor e tamanho (CP-23). */
export const CreateProductVariantsSchema = z
  .object({
    /** Unidade em que a pessoa está: é a trilha de auditoria e o escopo do perfil fiscal. As variações nascem em todas. */
    unitId: z.string().cuid(),
    colors: VariantLabelListSchema,
    sizes: VariantLabelListSchema,
    /** Cor e tamanho do próprio produto de origem. */
    origin: z
      .object({ color: z.string().trim().max(VARIANT_LABEL_MAX).optional(), size: z.string().trim().max(VARIANT_LABEL_MAX).optional() })
      .strict()
      .optional(),
    copyFiscalProfile: z.boolean().default(true),
  })
  .strict()
  .refine((body) => body.colors.length + body.sizes.length > 0, { message: 'Informe ao menos uma cor ou um tamanho.' });
export type CreateProductVariantsInput = z.infer<typeof CreateProductVariantsSchema>;

/** POST /api/product-catalog/products/:productId/variants/fiscal-profiles — preenche só quem ficou sem perfil (CP-24). */
export const CopyVariantFiscalProfilesSchema = z.object({ unitId: z.string().cuid() }).strict();

const VariantLabelsShape = { color: z.string().nullable(), size: z.string().nullable() };

export const VariantFiscalProfilesResponseSchema = z
  .object({
    copied: z.number().int(),
    /** Variações do grupo que seguem sem perfil fiscal: a nota delas não sai. */
    missing: z.array(z.string()),
  })
  .strict();
export type VariantFiscalProfilesResponse = z.infer<typeof VariantFiscalProfilesResponseSchema>;

export const CreateProductVariantsResponseSchema = z
  .object({
    variantGroup: z.string(),
    created: z.array(z.object({ id: z.string(), name: z.string(), ...VariantLabelsShape }).strict()),
    skipped: z.array(z.object(VariantLabelsShape).strict()),
    fiscalProfiles: VariantFiscalProfilesResponseSchema.extend({
      skippedReason: z.enum(['NO_SOURCE_PROFILE', 'NO_FISCAL_PERMISSION', 'NOT_REQUESTED']).nullable(),
    }).strict(),
  })
  .strict();
export type CreateProductVariantsResponse = z.infer<typeof CreateProductVariantsResponseSchema>;
