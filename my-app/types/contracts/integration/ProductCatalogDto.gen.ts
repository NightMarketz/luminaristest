// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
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
