// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface ScanBankSettlementsInput {
unitId: string
statementId: string
}
export interface BankSettlementSplitInput {
ibsCents: number
cbsCents: number
competencia?: string
}
export interface ConfirmBankSettlementInput {
unitId: string
method: ("Cash" | "Pix" | "TED" | "Boleto" | "ProviderBalance")
split?: {
ibsCents: number
cbsCents: number
competencia?: string
}
/**
 * @minItems 1
 * @maxItems 5
 */
withholdings?: [{
tributo: ("IRRF" | "CSLL" | "COFINS" | "PIS" | "INSS")
amountCents: number
documento: string
}, ...({
tributo: ("IRRF" | "CSLL" | "COFINS" | "PIS" | "INSS")
amountCents: number
documento: string
})[]]
}
export interface RejectBankSettlementInput {
unitId: string
reason: string
}
export interface RetryBankSettlementInput {
unitId: string
method: ("Cash" | "Pix" | "TED" | "Boleto" | "ProviderBalance")
}
export interface ListBankSettlementsQueryInput {
unitId: string
statementId?: string
status?: ("PENDING" | "CONFIRMING" | "CONFIRMED" | "REJECTED" | "FAILED" | "STALE")
page?: number
limit?: number
}
