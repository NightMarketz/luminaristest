// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface DpAfastamentoViewInput {
id: string
vinculoId: string
motivo: string
inicio: string
fim: (string | null)
observacao: (string | null)
dataFato: (string | null)
responsavelSobrevivente: (boolean | null)
estabilidadeAte: (string | null)
avisos: {
codigo: ("DURACAO_NAO_CONFERIDA" | "ESTABILIDADE_DA_MATERNIDADE" | "ESTABILIDADE_SEM_DATA" | "TERMINO_NA_ESTABILIDADE")
detalhe: string
}[]
createdAt: string
updatedAt: string
}
export interface DpCargoViewInput {
id: string
nome: string
cbo: string
createdAt: string
updatedAt: string
pisoEstadualResposta: (string | null)
pisoEstadualFonte: (string | null)
}
export interface DpCargosPaginaInput {
items: {
id: string
nome: string
cbo: string
createdAt: string
updatedAt: string
pisoEstadualResposta: (string | null)
pisoEstadualFonte: (string | null)
}[]
total: number
page: number
limit: number
}
export interface DpConvencaoParametroViewInput {
id: string
convencaoId: string
chave: string
discriminador: (string | null)
valorInt: string
clausula: string
vigenteDesde: string
vigenteAte: (string | null)
createdAt: string
updatedAt: string
regime: string
admitidoDesde: (string | null)
admitidoAte: (string | null)
funcao: (string | null)
instrumento: (string | null)
}
export interface DpConvencaoViewInput {
id: string
sindicatoId: string
identificacao: string
vigenteDesde: string
vigenteAte: (string | null)
fonte: string
createdAt: string
updatedAt: string
sindicatoPatronalId: (string | null)
dataBaseMes: (number | null)
temTabelaDeJornada: (boolean | null)
exigeTermoRt: (boolean | null)
}
export interface DpConvencoesPaginaInput {
items: {
id: string
sindicatoId: string
identificacao: string
vigenteDesde: string
vigenteAte: (string | null)
fonte: string
createdAt: string
updatedAt: string
sindicatoPatronalId: (string | null)
dataBaseMes: (number | null)
temTabelaDeJornada: (boolean | null)
exigeTermoRt: (boolean | null)
}[]
total: number
page: number
limit: number
}
export interface DpDependenteViewInput {
id: string
trabalhadorId: string
nome: string
cpfMascarado: (string | null)
nascimento: string
tipo: string
deduzIrrf: boolean
salarioFamilia: boolean
invalido: boolean
vigenteDesde: string
vigenteAte: (string | null)
createdAt: string
updatedAt: string
}
export interface DpFeriasImplantacaoViewInput {
id: string
vinculoId: string
aquisitivoInicio: string
diasGozados: number
fonte: string
informadoPorId: string
createdAt: string
updatedAt: string
}
export interface DpFeriasViewInput {
vinculoId: string
natureza: ("EMPREGO" | "TSVE")
dataRef: string
periodos: {
aquisitivoInicio: string
aquisitivoFim: string
concessivoFim: string
diasGozadosImplantados: (number | null)
}[]
}
export interface DpJornadaComAvisosInput {
id: string
nome: string
minutosSemanais: number
tipoJornada: string
diasTrabalho: ("SEG" | "TER" | "QUA" | "QUI" | "SEX" | "SAB" | "DOM")[]
minutosPorDia: (number | null)
tempoParcial: boolean
descricao: (string | null)
createdAt: string
updatedAt: string
avisos: {
codigo: ("JORNADA_ACIMA_DO_LIMITE" | "REPOUSO_ABAIXO_DO_MINIMO")
mensagem: string
}[]
}
export interface DpJornadaViewInput {
id: string
nome: string
minutosSemanais: number
tipoJornada: string
diasTrabalho: ("SEG" | "TER" | "QUA" | "QUI" | "SEX" | "SAB" | "DOM")[]
minutosPorDia: (number | null)
tempoParcial: boolean
descricao: (string | null)
createdAt: string
updatedAt: string
}
export interface DpJornadasPaginaInput {
items: {
id: string
nome: string
minutosSemanais: number
tipoJornada: string
diasTrabalho: ("SEG" | "TER" | "QUA" | "QUI" | "SEX" | "SAB" | "DOM")[]
minutosPorDia: (number | null)
tempoParcial: boolean
descricao: (string | null)
createdAt: string
updatedAt: string
}[]
total: number
page: number
limit: number
}
export interface DpLancamentoViewInput {
id: string
vinculoId: string
competencia: string
rubrica: string
data: (string | null)
quantidadeMin: (number | null)
valorCents: (string | null)
origem: string
moduloKey: (string | null)
observacao: (string | null)
informadoPorId: string
createdAt: string
updatedAt: string
}
export interface DpLotacaoViewInput {
id: string
unitId: string
codigo: string
descricao: string
createdAt: string
updatedAt: string
}
export interface DpLotacoesPaginaInput {
items: {
id: string
unitId: string
codigo: string
descricao: string
createdAt: string
updatedAt: string
}[]
total: number
page: number
limit: number
}
export interface DpModuleViewInput {
key: ("DP-PONTO" | "DP-PAG" | "DP-BEN" | "DP-ADM" | "DP-APP" | "DP-DES" | "DP-GED" | "DP-CAT" | "DP-BI")
name: {
pt: string
en: string
}
aiDescription: string
dependsOn: ("DP-PONTO" | "DP-PAG" | "DP-BEN" | "DP-ADM" | "DP-APP" | "DP-DES" | "DP-GED" | "DP-CAT" | "DP-BI")[]
requiresOneOf: [("DP-PONTO" | "DP-PAG" | "DP-BEN" | "DP-ADM" | "DP-APP" | "DP-DES" | "DP-GED" | "DP-CAT" | "DP-BI"), ("DP-PONTO" | "DP-PAG" | "DP-BEN" | "DP-ADM" | "DP-APP" | "DP-DES" | "DP-GED" | "DP-CAT" | "DP-BI"), ...(("DP-PONTO" | "DP-PAG" | "DP-BEN" | "DP-ADM" | "DP-APP" | "DP-DES" | "DP-GED" | "DP-CAT" | "DP-BI"))[]][]
featureDir: string
provides: ("JORNADA_APURADA")[]
disponivel: boolean
}
export interface DpModuloAtivacaoViewInput {
id: string
moduleKey: string
competenciaInicio: string
competenciaFim: (string | null)
motivo: string
motivoFim: (string | null)
createdAt: string
updatedAt: string
}
export interface DpOutraRemuneracaoViewInput {
id: string
vinculoId: string
competencia: string
remuneracaoCents: string
contribuicaoCents: string
ordem: string
categoriaOutraFonte: string
cnpjOutroEmpregador: string
documento: string
informadoPorId: string
createdAt: string
updatedAt: string
}
export interface DpRubricasViewInput {
conferidoPeloContador: boolean
rubricas: {
codigo: string
nome: {
pt: string
en: string
}
tipo: ("PROVENTO" | "DESCONTO" | "INFORMATIVA")
natureza: string
incidencia: {
cp: string
irrf: string
fgts: string
}
/**
 * @minItems 1
 */
categorias: [("101" | "103" | "723" | "901"), ...(("101" | "103" | "723" | "901"))[]]
calculo: ("CONTRATUAL" | "LEGAL" | "INFORMADO" | "DERIVADO")
}[]
}
export interface DpSindicatoViewInput {
id: string
cnpj: string
nome: string
createdAt: string
updatedAt: string
}
export interface DpSindicatosPaginaInput {
items: {
id: string
cnpj: string
nome: string
createdAt: string
updatedAt: string
}[]
total: number
page: number
limit: number
}
export interface DpTrabalhadorItemInput {
id: string
nome: string
cpfMascarado: string
nascimento: string
pcd: boolean
employeeRef: (string | null)
partnerId: (string | null)
pessoaOperacionalRemovida: boolean
}
export interface DpTrabalhadorViewInput {
id: string
nome: string
nascimento: string
pcd: boolean
employeeRef: (string | null)
partnerId: (string | null)
pessoaOperacionalRemovida: boolean
cpf: string
origem: string
createdAt: string
updatedAt: string
}
export interface DpTrabalhadoresPaginaInput {
items: {
id: string
nome: string
cpfMascarado: string
nascimento: string
pcd: boolean
employeeRef: (string | null)
partnerId: (string | null)
pessoaOperacionalRemovida: boolean
}[]
total: number
page: number
limit: number
}
export interface DpVersaoViewInput {
id: string
vinculoId: string
vigenteDesde: string
vigenteAte: (string | null)
lotacaoId: string
cargoId: (string | null)
jornadaId: (string | null)
sindicatoId: (string | null)
salarioCents: string
unidadeSalario: string
createdAt: string
updatedAt: string
}
export interface DpVinculoDetalheViewInput {
id: string
trabalhadorId: string
unitId: string
matricula: string
categoria: string
dataInicio: string
dataTermino: (string | null)
origem: string
createdAt: string
updatedAt: string
versoes: {
id: string
vinculoId: string
vigenteDesde: string
vigenteAte: (string | null)
lotacaoId: string
cargoId: (string | null)
jornadaId: (string | null)
sindicatoId: (string | null)
salarioCents: string
unidadeSalario: string
createdAt: string
updatedAt: string
}[]
}
export interface DpVinculoItemInput {
id: string
trabalhadorId: string
unitId: string
matricula: string
categoria: string
dataInicio: string
dataTermino: (string | null)
origem: string
createdAt: string
updatedAt: string
trabalhadorNome: string
}
export interface DpVinculoViewInput {
id: string
trabalhadorId: string
unitId: string
matricula: string
categoria: string
dataInicio: string
dataTermino: (string | null)
origem: string
createdAt: string
updatedAt: string
}
export interface DpVinculosPaginaInput {
items: {
id: string
trabalhadorId: string
unitId: string
matricula: string
categoria: string
dataInicio: string
dataTermino: (string | null)
origem: string
createdAt: string
updatedAt: string
trabalhadorNome: string
}[]
total: number
page: number
limit: number
}
export interface DpEstabelecimentoConvencaoViewInput {
id: string
unitId: string
convencaoId: (string | null)
motivoNenhuma: (string | null)
vigenteDesde: string
vigenteAte: (string | null)
fonte: string
createdAt: string
updatedAt: string
}
export interface DpEstabelecimentoConvencoesPaginaInput {
items: {
id: string
unitId: string
convencaoId: (string | null)
motivoNenhuma: (string | null)
vigenteDesde: string
vigenteAte: (string | null)
fonte: string
createdAt: string
updatedAt: string
}[]
total: number
page: number
limit: number
}
export interface DpRepisCertificadoViewInput {
id: string
unitId: string
convencaoId: string
identificacao: string
tipo: string
adotaHoraExtraReduzida: (boolean | null)
adotaAdicionalTempoReduzido: (boolean | null)
motivoSoPiso: (string | null)
beneficioConcedido: (string | null)
certidaoBeneficio: (string | null)
termoRtDesde: (string | null)
termoRtAte: (string | null)
desenquadradoDesde: (string | null)
desenquadramentoMotivo: (string | null)
vigenteDesde: string
vigenteAte: string
fonte: string
createdAt: string
updatedAt: string
}
export interface DpRepisCertificadosPaginaInput {
items: {
id: string
unitId: string
convencaoId: string
identificacao: string
tipo: string
adotaHoraExtraReduzida: (boolean | null)
adotaAdicionalTempoReduzido: (boolean | null)
motivoSoPiso: (string | null)
beneficioConcedido: (string | null)
certidaoBeneficio: (string | null)
termoRtDesde: (string | null)
termoRtAte: (string | null)
desenquadradoDesde: (string | null)
desenquadramentoMotivo: (string | null)
vigenteDesde: string
vigenteAte: string
fonte: string
createdAt: string
updatedAt: string
}[]
total: number
page: number
limit: number
}
