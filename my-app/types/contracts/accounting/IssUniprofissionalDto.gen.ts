// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface IssUniprofissionalEnquadramentoCreateInput {
unitId: string
codMun: string
subitem: string
profissionaisHabilitados: number
documentoTipo: ("INSCRICAO_MUNICIPAL" | "DECISAO_JUDICIAL")
sourceDocumentId: string
vigenteDesde: string
vigenteAte?: (string | null)
}
export interface IssUniprofissionalIdParamInput {
id: string
}
export interface IssUniprofissionalScopeQueryInput {
unitId: string
}
export interface IssUniprofissionalSimulacaoQueryInput {
unitId: string
ano: number
profissionais?: number
subitem?: string
}
export interface IssUniprofissionalSimulacaoInput {
ano: number
codMun: string
regime: string
issFaturamentoCents: string
issFixoCents: (string | null)
profissionais: (number | null)
economiaCents: (string | null)
checklist: {
requisito: ("PRESTACAO_PESSOAL" | "RESPONSABILIDADE_TECNICA_INDIVIDUAL" | "SEM_ESTRUTURA_EMPRESARIAL" | "SOCIOS_HABILITADOS" | "EXIGENCIA_MUNICIPAL")
atendido: (boolean | null)
fonte: string
}[]
avisos: string[]
parametrosSha256: string
}
