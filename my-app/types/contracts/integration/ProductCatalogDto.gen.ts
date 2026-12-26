// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface CopyVariantFiscalProfilesInput {
unitId: string
}
export interface CreateProductVariantsResponseInput {
variantGroup: string
created: {
id: string
name: string
color: (string | null)
size: (string | null)
}[]
skipped: {
color: (string | null)
size: (string | null)
}[]
fiscalProfiles: {
copied: number
missing: string[]
skippedReason: (("NO_SOURCE_PROFILE" | "NO_FISCAL_PERMISSION" | "NOT_REQUESTED") | null)
}
}
export interface CreateProductVariantsInput {
unitId: string
/**
 * @maxItems 20
 */
colors?: string[]
/**
 * @maxItems 20
 */
sizes?: string[]
origin?: {
color?: string
size?: string
}
copyFiscalProfile?: boolean
}
export interface ProductLookupQueryInput {
code: string
unitId?: string
}
export interface ProductLookupResponseInput {
match: ("barcode" | "sku")
product: {
id: string
name: string
brand: (string | null)
sku: (string | null)
barcode: (string | null)
unitOfMeasure: string
usageType: (string | null)
isActive: boolean
variantGroup: (string | null)
color: (string | null)
size: (string | null)
}
productUnit: ({
id: string
unitId: string
salePrice: (number | null)
stock: number
reserved: number
available: number
reorderPoint: (number | null)
nextExpiryDate: (string | null)
expired: boolean
} | null)
}
export interface ProductVariantParamsInput {
productId: string
}
export interface VariantFiscalProfilesResponseInput {
copied: number
missing: string[]
}
