// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface DependentLegalRowInput {
id: string
tabela: string
chave: string
discriminador: (string | null)
erro: string
}
export interface LegalParameterDependentsConflictInput {
code: "PARAMETRO_LEGAL_COM_DEPENDENTE"
message: string
/**
 * @minItems 1
 * @maxItems 50
 */
dependentes: [{
id: string
tabela: string
chave: string
discriminador: (string | null)
erro: string
}, ...({
id: string
tabela: string
chave: string
discriminador: (string | null)
erro: string
})[]]
total: number
}
export interface ListLegalParametersQueryInput {
tabela?: string
status?: ("DRAFT" | "PUBLISHED" | "REVOKED")
}
export interface ListRecalcJobsQueryInput {
status?: ("PENDING" | "DONE")
legalParameterId?: string
page?: number
pageSize?: number
}
export interface ProposeLegalParameterInput {
tabela: string
chave: string
discriminador?: string
valorInt?: number
valorTexto?: string
valorJson?: unknown
fonte: string
fonteUrl?: string
fonteSha256?: string
vigenteDesde: string
vigenteAte?: string
supersedesId?: string
motivo: string
}
export interface VigenteLegalParameterQueryInput {
tabela: string
chave: string
data: string
discriminador?: string
}
