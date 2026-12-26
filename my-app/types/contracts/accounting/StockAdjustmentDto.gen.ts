// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface AbortStockAdjustmentInput {
unitId: string
reversalDate: string
}
export interface CreateStockAdjustmentInput {
unitId: string
clientKey: string
kind: ("OPENING" | "VALUATION")
occurredOn: string
note?: string
/**
 * @minItems 1
 * @maxItems 500
 */
lines: [{
productRef: string
qty: number
unitCostCents: number
}, ...({
productRef: string
qty: number
unitCostCents: number
})[]]
}
export interface ListStockAdjustmentsQueryInput {
unitId: string
page?: number
limit?: number
}
export interface RetryStockAdjustmentInput {
unitId: string
date?: string
}
export interface ReverseStockAdjustmentInput {
unitId: string
reversalDate: string
reason?: string
}
export interface StockAdjustmentLineInput {
productRef: string
qty: number
unitCostCents: number
}
export interface StockAdjustmentListItemInput {
id: string
kind: ("OPENING" | "VALUATION")
status: ("DRAFT" | "APPLYING" | "APPLIED" | "REVERSING" | "REVERSED")
occurredOn: string
valueCents: number
coveredCents: number
postCents: number
entryId: (string | null)
reversalEntryId: (string | null)
blockedReason: (string | null)
lineCount: number
}
export interface StockAdjustmentListViewInput {
items: {
id: string
kind: ("OPENING" | "VALUATION")
status: ("DRAFT" | "APPLYING" | "APPLIED" | "REVERSING" | "REVERSED")
occurredOn: string
valueCents: number
coveredCents: number
postCents: number
entryId: (string | null)
reversalEntryId: (string | null)
blockedReason: (string | null)
lineCount: number
}[]
total: number
}
export interface StockAdjustmentResponseInput {
id: string
kind: ("OPENING" | "VALUATION")
status: ("DRAFT" | "APPLYING" | "APPLIED" | "REVERSING" | "REVERSED")
occurredOn: string
valueCents: number
coveredCents: number
postCents: number
entryId: (string | null)
reversalEntryId: (string | null)
blockedReason: (string | null)
lines: {
productRef: string
qtyDelta: number
valueCents: number
}[]
}
export interface StockAdjustmentUnitQueryInput {
unitId: string
}
export interface UnvaluedItemInput {
productRef: string
physicalQty: number
soldWithoutCostQty: number
valuedQty: number
unvaluedQty: number
}
