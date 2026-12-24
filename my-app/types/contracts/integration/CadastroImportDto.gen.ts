// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export type CadastroImportErrorInput = ({
code: "FILE_ALREADY_IMPORTED"
details: {
previousJobId: string
importedAt: string
remaining: number
}
} | {
code: "JOB_BUSY"
details: {
jobId: string
}
} | {
code: "INVALID_STATE"
details: {
status: ("VALIDATED" | "COMMITTING" | "COMMITTED" | "PARTIAL" | "FAILED" | "UNDONE")
}
} | {
code: "PREVIEW_EXPIRED"
details: {
previewExpiresAt: string
}
} | {
code: "IMPORT_TOO_MANY_ROWS"
details: {
rows: number
max: number
}
})
export interface CadastroImportFileQueryInput {
format?: ("csv" | "xlsx")
}
export interface CadastroImportJobListResponseInput {
items: {
id: string
kind: ("IMPORT_CUSTOMERS" | "IMPORT_PRODUCTS" | "IMPORT_SERVICES" | "IMPORT_STOCK")
status: ("VALIDATED" | "COMMITTING" | "COMMITTED" | "PARTIAL" | "FAILED" | "UNDONE")
totalRows: number
validRows: number
invalidRows: number
toCreate: number
toUpdate: number
toSkip: number
committedRows: number
failedRows: number
remaining: number
originalName: (string | null)
createdAt: string
committedAt: (string | null)
undoneRows: number
keptRows: number
previewExpiresAt: string
personalDataPurged: boolean
stock: ({
date: string
totalCents: (number | null)
adjustmentId: (string | null)
adjustmentStatus: (("DRAFT" | "APPLYING" | "APPLIED" | "REVERSING" | "REVERSED") | null)
blockedReason: (string | null)
} | null)
}[]
total: number
page: number
limit: number
}
export interface CadastroImportJobResponseInput {
id: string
kind: ("IMPORT_CUSTOMERS" | "IMPORT_PRODUCTS" | "IMPORT_SERVICES" | "IMPORT_STOCK")
status: ("VALIDATED" | "COMMITTING" | "COMMITTED" | "PARTIAL" | "FAILED" | "UNDONE")
totalRows: number
validRows: number
invalidRows: number
toCreate: number
toUpdate: number
toSkip: number
committedRows: number
failedRows: number
remaining: number
originalName: (string | null)
createdAt: string
committedAt: (string | null)
undoneRows: number
keptRows: number
previewExpiresAt: string
personalDataPurged: boolean
stock: ({
date: string
totalCents: (number | null)
adjustmentId: (string | null)
adjustmentStatus: (("DRAFT" | "APPLYING" | "APPLIED" | "REVERSING" | "REVERSED") | null)
blockedReason: (string | null)
} | null)
}
export type CadastroImportKindInput = ("IMPORT_CUSTOMERS" | "IMPORT_PRODUCTS" | "IMPORT_SERVICES" | "IMPORT_STOCK")
export interface CadastroImportRowErrorInput {
field: string
code: string
message: string
}
export interface CadastroImportRowListResponseInput {
items: {
rowNumber: number
status: ("VALID" | "INVALID" | "COMMITTED" | "FAILED" | "SKIPPED" | "UNDONE" | "KEPT")
action: (("CREATE" | "UPDATE" | "SKIP") | null)
externalCode: (string | null)
warnings: {
code: string
message: string
}[]
errors: {
field: string
code: string
message: string
}[]
}[]
total: number
page: number
limit: number
}
export interface CadastroImportRowResponseInput {
rowNumber: number
status: ("VALID" | "INVALID" | "COMMITTED" | "FAILED" | "SKIPPED" | "UNDONE" | "KEPT")
action: (("CREATE" | "UPDATE" | "SKIP") | null)
externalCode: (string | null)
warnings: {
code: string
message: string
}[]
errors: {
field: string
code: string
message: string
}[]
}
export interface CadastroImportRowWarningInput {
code: string
message: string
}
export interface CadastroImportStockInput {
date: string
totalCents: (number | null)
adjustmentId: (string | null)
adjustmentStatus: (("DRAFT" | "APPLYING" | "APPLIED" | "REVERSING" | "REVERSED") | null)
blockedReason: (string | null)
}
export interface CadastroImportUploadResponseInput {
job: {
id: string
kind: ("IMPORT_CUSTOMERS" | "IMPORT_PRODUCTS" | "IMPORT_SERVICES" | "IMPORT_STOCK")
status: ("VALIDATED" | "COMMITTING" | "COMMITTED" | "PARTIAL" | "FAILED" | "UNDONE")
totalRows: number
validRows: number
invalidRows: number
toCreate: number
toUpdate: number
toSkip: number
committedRows: number
failedRows: number
remaining: number
originalName: (string | null)
createdAt: string
committedAt: (string | null)
undoneRows: number
keptRows: number
previewExpiresAt: string
personalDataPurged: boolean
stock: ({
date: string
totalCents: (number | null)
adjustmentId: (string | null)
adjustmentStatus: (("DRAFT" | "APPLYING" | "APPLIED" | "REVERSING" | "REVERSED") | null)
blockedReason: (string | null)
} | null)
}
warnings: {
code: string
message: string
}[]
}
export interface CreateCadastroImportInput {
kind: ("IMPORT_CUSTOMERS" | "IMPORT_PRODUCTS" | "IMPORT_SERVICES" | "IMPORT_STOCK")
mode?: ("CREATE_AND_UPDATE" | "CREATE_ONLY")
force?: ("true" | "false")
date?: string
}
export interface ListCadastroImportJobsQueryInput {
kind?: ("IMPORT_CUSTOMERS" | "IMPORT_PRODUCTS" | "IMPORT_SERVICES" | "IMPORT_STOCK")
page?: number
limit?: number
}
export interface ListCadastroImportRowsQueryInput {
status?: ("VALID" | "INVALID" | "COMMITTED" | "FAILED" | "SKIPPED" | "UNDONE" | "KEPT")
page?: number
limit?: number
}
export interface UndoCadastroImportInput {
reversalDate?: string
}
