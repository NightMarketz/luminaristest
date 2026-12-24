// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface CreateCargoInput {
unitId: string
nome: string
cbo: string
pisoEstadualResposta?: (("ALCANCA" | "NAO_ALCANCA") | null)
pisoEstadualFonte?: (string | null)
}
export interface CreateConvencaoParametroInput {
unitId: string
chave: "PISO_SALARIAL_CENTS"
discriminador: string
valorInt: unknown
clausula: string
vigenteDesde: string
vigenteAte: string
regime: ("GERAL" | "REPIS")
funcao: string
admitidoDesde?: (string | null)
admitidoAte?: (string | null)
instrumento?: (string | null)
}
export interface CreateConvencaoInput {
unitId: string
sindicatoId: string
identificacao: string
vigenteDesde: string
vigenteAte?: (string | null)
fonte: string
temTabelaDeJornada: boolean
exigeTermoRt: boolean
sindicatoPatronalId?: (string | null)
dataBaseMes?: (number | null)
}
export interface CreateJornadaInput {
unitId: string
nome: string
minutosSemanais?: number
tipoJornada: ("2" | "3" | "4" | "5" | "6" | "7" | "9")
descricao?: (string | null)
/**
 * @minItems 1
 * @maxItems 7
 */
diasTrabalho: [("SEG" | "TER" | "QUA" | "QUI" | "SEX" | "SAB" | "DOM"), ...(("SEG" | "TER" | "QUA" | "QUI" | "SEX" | "SAB" | "DOM"))[]]
minutosPorDia: number
tempoParcial?: boolean
}
export interface CreateLotacaoInput {
unitId: string
codigo: string
descricao: string
}
export interface CreateSindicatoInput {
unitId: string
cnpj: string
nome: string
}
export interface DpListQueryInput {
unitId: string
q?: string
page?: number
limit?: number
}
export interface DpParametroIdParamInput {
id: string
parametroId: string
}
export interface DpVinculoListQueryInput {
unitId: string
q?: string
page?: number
limit?: number
trabalhadorId?: string
}
export interface UpdateCargoInput {
unitId: string
nome?: string
cbo?: string
pisoEstadualResposta?: (("ALCANCA" | "NAO_ALCANCA") | null)
pisoEstadualFonte?: (string | null)
}
export interface UpdateConvencaoParametroInput {
unitId: string
valorInt?: unknown
clausula?: string
vigenteDesde?: string
vigenteAte?: string
funcao?: string
admitidoDesde?: (string | null)
admitidoAte?: (string | null)
instrumento?: (string | null)
}
export interface UpdateConvencaoInput {
unitId: string
identificacao?: string
vigenteDesde?: string
vigenteAte?: (string | null)
fonte?: string
temTabelaDeJornada?: boolean
exigeTermoRt?: boolean
sindicatoPatronalId?: (string | null)
dataBaseMes?: (number | null)
}
export interface UpdateJornadaInput {
unitId: string
nome?: string
minutosSemanais?: number
tipoJornada?: ("2" | "3" | "4" | "5" | "6" | "7" | "9")
descricao?: (string | null)
/**
 * @minItems 1
 * @maxItems 7
 */
diasTrabalho?: [("SEG" | "TER" | "QUA" | "QUI" | "SEX" | "SAB" | "DOM"), ...(("SEG" | "TER" | "QUA" | "QUI" | "SEX" | "SAB" | "DOM"))[]]
minutosPorDia?: number
tempoParcial?: boolean
}
export interface UpdateLotacaoInput {
unitId: string
codigo?: string
descricao?: string
}
export interface UpdateSindicatoInput {
unitId: string
cnpj?: string
nome?: string
}
