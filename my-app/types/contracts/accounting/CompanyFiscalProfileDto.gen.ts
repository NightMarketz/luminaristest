// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface CompanyFiscalProfileAnoParamInput {
ano: number
}
export interface CompanyFiscalProfileCopyParamInput {
ano: number
anoAnterior: number
}
export interface CompanyFiscalProfileScopeInput {
unitId: string
}
export interface EcfTransmitidaInput {
unitId: string
recibo: string
}
export interface CompanyDeclaranteInput {
nome?: string
cnpj?: string
uf?: ("AC" | "AL" | "AM" | "AP" | "BA" | "CE" | "DF" | "ES" | "GO" | "MA" | "MG" | "MS" | "MT" | "PA" | "PB" | "PE" | "PI" | "PR" | "RJ" | "RN" | "RO" | "RR" | "RS" | "SC" | "SE" | "SP" | "TO")
codMun?: string
ie?: string
im?: string
codNat?: string
cnaeFiscal?: string
endereco?: string
num?: string
compl?: string
bairro?: string
cep?: string
numTel?: string
email?: string
}
export interface UpsertCompanyFiscalProfileInput {
unitId: string
regime: ("MEI" | "SIMPLES" | "PRESUMIDO" | "REAL")
grandePorte?: (boolean | null)
inativa?: boolean
condicoes?: {
aporteInvestidorAnjo?: (boolean | null)
livroCaixaSemEscrituracao?: (boolean | null)
distribuicaoAcimaBase?: (boolean | null)
}
declarante?: ({
nome?: string
cnpj?: string
uf?: ("AC" | "AL" | "AM" | "AP" | "BA" | "CE" | "DF" | "ES" | "GO" | "MA" | "MG" | "MS" | "MT" | "PA" | "PB" | "PE" | "PI" | "PR" | "RJ" | "RN" | "RO" | "RR" | "RS" | "SC" | "SE" | "SP" | "TO")
codMun?: string
ie?: string
im?: string
codNat?: string
cnaeFiscal?: string
endereco?: string
num?: string
compl?: string
bairro?: string
cep?: string
numTel?: string
email?: string
} | null)
ecd?: ({
indNire: ("0" | "1")
nire?: string
numOrd: string
natLivr: string
} | null)
ecf?: ({
indAliqCsll: ("1" | "3" | "4" | "7" | "8")
indRecReceita: ("1" | "2")
} | null)
contadorContactId?: (string | null)
representanteLegalSignerId?: (string | null)
formaApuracaoIrpjCsll?: (("TRIMESTRAL" | "ANUAL") | null)
lucroRealObrigatorio?: (boolean | null)
inicioAtividadeEm?: (string | null)
encerramentoAtividadeEm?: (string | null)
baixaCnpjEm?: (string | null)
lc224AcrescimoSuspenso?: boolean
lc224LiminarReferencia?: (string | null)
prestadoraExclusivaServicos?: boolean
declaraNaoProfissaoRegulamentada?: boolean
ibsCbsOpcaoS1?: (("DAS" | "REGULAR") | null)
ibsCbsOpcaoS2?: (("DAS" | "REGULAR") | null)
meiContribuinteIcms?: (boolean | null)
meiContribuinteIss?: (boolean | null)
meiTransportadorCargas?: (boolean | null)
meiOcupacoes?: ([string, ...(string)[]] | null)
simplesRegimeApuracao?: ("COMPETENCIA" | "CAIXA")
simplesExclusaoEfeitosEm?: (string | null)
simplesCaixaPrazoCartaoDebitoDias?: (number | null)
simplesCaixaPrazoCartaoCreditoDias?: (number | null)
jcpBaseContas?: ({
/**
 * @maxItems 50
 */
CAPITAL_INTEGRALIZADO: string[]
/**
 * @maxItems 50
 */
RESERVAS_CAPITAL: string[]
/**
 * @maxItems 50
 */
RESERVAS_LUCROS: string[]
/**
 * @maxItems 50
 */
ACOES_TESOURARIA: string[]
/**
 * @maxItems 50
 */
LUCROS_ACUMULADOS: string[]
} | null)
receitaTotalAnoAnteriorCents?: (number | null)
reinfClassTrib?: (("01" | "02" | "03") | null)
sociedadeEmpresaria?: boolean
alvaraSanitarioValidoAte?: (string | null)
alvaraSourceDocumentId?: (string | null)
declaraLocacaoImovelProprio?: (boolean | null)
declaraCessaoMaoDeObraMedica?: (boolean | null)
/**
 * @maxItems 20
 */
complianceAutoConfirmFamilies?: string[]
complianceCutoffBusinessDay?: number
assessmentUnitId?: (string | null)
complianceTrackingSince?: (string | null)
}
export interface OnboardingFiscalInput {
regime: ("MEI" | "SIMPLES" | "PRESUMIDO" | "REAL" | "NAO_SEI")
grandePorte?: (boolean | null)
icmsContribuinte?: (boolean | null)
}
export interface JcpBaseContasInput {
/**
 * @maxItems 50
 */
CAPITAL_INTEGRALIZADO: string[]
/**
 * @maxItems 50
 */
RESERVAS_CAPITAL: string[]
/**
 * @maxItems 50
 */
RESERVAS_LUCROS: string[]
/**
 * @maxItems 50
 */
ACOES_TESOURARIA: string[]
/**
 * @maxItems 50
 */
LUCROS_ACUMULADOS: string[]
}
