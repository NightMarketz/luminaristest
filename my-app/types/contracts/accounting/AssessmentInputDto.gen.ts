// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface AssumptionInput {
code: string
component: string
period: string
assumedValueCents: (string | null)
reason: string
}
export interface EligibilityReasonInput {
code: string
legalBasis: string
detail: string
effectiveFrom: (string | null)
state: ("ELIGIBLE" | "BARRED" | "UNVERIFIED")
}
export interface EligibilityInput {
state: ("ELIGIBLE" | "BARRED" | "UNVERIFIED")
reasons: {
code: string
legalBasis: string
detail: string
effectiveFrom: (string | null)
state: ("ELIGIBLE" | "BARRED" | "UNVERIFIED")
}[]
}
export type EvidenceGradeInput = ("TIED_OUT" | "FACTS_ONLY" | "WITH_ASSUMPTIONS")
export interface TieOutRowInput {
period: string
component: string
simulatedCents: string
assessedCents: (string | null)
differenceCents: (string | null)
state: ("MATCHES" | "DIVERGES" | "NOT_ASSESSED")
}
