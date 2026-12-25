// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface TaxObligationListQueryInput {
unitId: string
year: number
state?: ("EXPECTED" | "AWAITING_PREREQUISITE" | "PREVIEW_CALCULATED" | "CONFIRMED" | "FILE_GENERATED" | "AWAITING_HUMAN" | "COMPLETED" | "WAIVED")
until?: string
}
export interface PrerequisiteInput {
code: string
detail: string
}
export interface OccurrencePreviewInput {
taxes: {
[k: string]: {
baseCents: (string | null)
dueCents: string
payableCents: string
}
}
parametersSha256: string
notices: {
code: string
detail: string
blocking: boolean
}[]
calculatedAt: string
}
export interface TaxObligationViewInput {
id: string
obligation: string
period: string
dueDate: string
dueRule: string
dueSource: string
state: ("EXPECTED" | "AWAITING_PREREQUISITE" | "PREVIEW_CALCULATED" | "CONFIRMED" | "FILE_GENERATED" | "AWAITING_HUMAN" | "COMPLETED" | "WAIVED")
dueStatus: (("ON_TIME" | "DUE_SOON" | "OVERDUE") | null)
businessDaysToDue: number
prerequisites: {
code: string
detail: string
}[]
preview: ({
taxes: {
[k: string]: {
baseCents: (string | null)
dueCents: string
payableCents: string
}
}
parametersSha256: string
notices: {
code: string
detail: string
blocking: boolean
}[]
calculatedAt: string
} | null)
sourceType: (string | null)
sourceId: (string | null)
notice: (string | null)
marked: boolean
informedInput: ({
[k: string]: unknown
} | null)
}
export interface TaxObligationScopeInput {
unitId: string
}
export interface ComplianceCycleRunResultInput {
materialized: number
previews: number
awaiting: number
confirmed: number
completed: number
files: number
unchanged: number
failures: number
}
export interface TaxObligationMarkInput {
unitId: string
state: ("COMPLETED" | "WAIVED")
kind: ("FILED" | "PAID" | "WAIVED")
receipt?: string
reason?: string
}
export interface TaxObligationInputInput {
unitId: string
input: {
[k: string]: unknown
}
}
