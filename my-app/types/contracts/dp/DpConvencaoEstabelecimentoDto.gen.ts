// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface CreateEstabelecimentoConvencaoInput {
unitId: string
convencaoId?: string
motivoNenhuma?: string
vigenteDesde: string
vigenteAte?: (string | null)
fonte: string
}
export interface CreateRepisCertificadoInput {
unitId: string
convencaoId: string
tipo: ("PLENO" | "SO_PISO")
identificacao: string
vigenteDesde: string
vigenteAte: string
fonte: string
adotaHoraExtraReduzida?: boolean
adotaAdicionalTempoReduzido?: boolean
motivoSoPiso?: ("EQUIVALENCIA_SALARIAL" | "EMPRESA_ACIMA_DO_LIMITE")
beneficioConcedido?: (string | null)
certidaoBeneficio?: (string | null)
termoRtDesde?: (string | null)
termoRtAte?: (string | null)
}
export interface DesenquadrarRepisInput {
unitId: string
desde: string
motivo: string
}
export interface UpdateEstabelecimentoConvencaoInput {
unitId: string
vigenteDesde?: string
vigenteAte?: (string | null)
fonte?: string
}
export interface UpdateRepisCertificadoInput {
unitId: string
identificacao?: string
vigenteDesde?: string
vigenteAte?: string
fonte?: string
adotaHoraExtraReduzida?: boolean
adotaAdicionalTempoReduzido?: boolean
motivoSoPiso?: ("EQUIVALENCIA_SALARIAL" | "EMPRESA_ACIMA_DO_LIMITE")
beneficioConcedido?: (string | null)
certidaoBeneficio?: (string | null)
termoRtDesde?: (string | null)
termoRtAte?: (string | null)
}
