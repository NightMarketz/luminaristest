// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface FiscalProfilePolicyPayloadInput {
regimeTributario: ("SIMPLES" | "PRESUMIDO" | "REAL")
icmsContribuinte: boolean
pisCofinsRegime: ("SIMPLES" | "CUMULATIVO" | "NAO_CUMULATIVO")
pisCofinsCreditExcludesIcms?: boolean
pisCofinsCreditIncludesIpi?: boolean
pisCofinsCreditFromSimplesSupplier?: boolean
pisCofinsCreditMonofasicoInsumo?: boolean
icmsRecuperavelAccountId?: (string | null)
pisCofinsRecuperavelAccountId?: (string | null)
insumoExpenseAccountId?: (string | null)
insumoStockAccountId?: (string | null)
irpjDespesaAccountId?: (string | null)
csllDespesaAccountId?: (string | null)
irpjRecolherAccountId?: (string | null)
csllRecolherAccountId?: (string | null)
pisDespesaAccountId?: (string | null)
cofinsDespesaAccountId?: (string | null)
pisRecolherAccountId?: (string | null)
cofinsRecolherAccountId?: (string | null)
pisCofinsCreditoOutrosAccountId?: (string | null)
pisCofinsRetidoCompensarAccountId?: (string | null)
pisCofinsRetencaoConciliarAccountId?: (string | null)
simplesDasDeducaoAccountId?: (string | null)
simplesRecolherAccountId?: (string | null)
irpjSaldoNegativoAccountId?: (string | null)
csllSaldoNegativoAccountId?: (string | null)
dividendosPagarAccountId?: (string | null)
jcpPagarAccountId?: (string | null)
irrfRecolherAccountId?: (string | null)
jcpDespesaAccountId?: (string | null)
ibsRecolherAccountId?: (string | null)
cbsRecolherAccountId?: (string | null)
ibsRecuperarAccountId?: (string | null)
cbsRecuperarAccountId?: (string | null)
retencaoIrrfRecolherAccountId?: (string | null)
retencaoCsrfRecolherAccountId?: (string | null)
retencaoInssRecolherAccountId?: (string | null)
retencaoIssRecolherAccountId?: (string | null)
retencaoIrrfCompensarAccountId?: (string | null)
retencaoCsllCompensarAccountId?: (string | null)
retencaoInssCompensarAccountId?: (string | null)
retencaoConciliarAccountId?: (string | null)
partnerAccountRef?: (string | null)
codMun?: (string | null)
inscricaoMunicipal?: (string | null)
cnae?: (string | null)
dpsSerie?: number
inscricaoEstadual?: (string | null)
nfeSerie?: number
nfceSerie?: number
razaoSocial?: (string | null)
enderLogradouro?: (string | null)
enderNumero?: (string | null)
enderComplemento?: (string | null)
enderBairro?: (string | null)
enderMunicipio?: (string | null)
enderCep?: (string | null)
regEspTrib?: number
regApTribSN?: (number | null)
issAliquotaBp?: (number | null)
issRetidoTomadorPj?: boolean
pacoteFatoGerador?: ("CONSUMO" | "VENDA")
pacoteCTribNac?: (string | null)
pacoteCNBS?: (string | null)
ibsCbsInformar?: boolean
ibsCbsCst?: (string | null)
ibsCbsClassTrib?: (string | null)
pTotTribFedCent?: (number | null)
pTotTribEstCent?: (number | null)
pTotTribMunCent?: (number | null)
pTotTribSNCent?: (number | null)
emissaoForaDoMes?: ("AVISAR" | "BLOQUEAR")
cancelPrazoDias?: (number | null)
substPrazoDias?: (number | null)
prazoFonte?: (string | null)
nfeCancelPrazoHoras?: (number | null)
nfceCancelPrazoMinutos?: (number | null)
}
export interface FiscalProfileScopeQueryInput {
unitId: string
}
export interface UpsertFiscalProfileInput {
unitId: string
regimeTributario: ("SIMPLES" | "PRESUMIDO" | "REAL")
icmsContribuinte: boolean
pisCofinsRegime: ("SIMPLES" | "CUMULATIVO" | "NAO_CUMULATIVO")
pisCofinsCreditExcludesIcms?: boolean
pisCofinsCreditIncludesIpi?: boolean
pisCofinsCreditFromSimplesSupplier?: boolean
pisCofinsCreditMonofasicoInsumo?: boolean
icmsRecuperavelAccountId?: (string | null)
pisCofinsRecuperavelAccountId?: (string | null)
insumoExpenseAccountId?: (string | null)
insumoStockAccountId?: (string | null)
irpjDespesaAccountId?: (string | null)
csllDespesaAccountId?: (string | null)
irpjRecolherAccountId?: (string | null)
csllRecolherAccountId?: (string | null)
pisDespesaAccountId?: (string | null)
cofinsDespesaAccountId?: (string | null)
pisRecolherAccountId?: (string | null)
cofinsRecolherAccountId?: (string | null)
pisCofinsCreditoOutrosAccountId?: (string | null)
pisCofinsRetidoCompensarAccountId?: (string | null)
pisCofinsRetencaoConciliarAccountId?: (string | null)
simplesDasDeducaoAccountId?: (string | null)
simplesRecolherAccountId?: (string | null)
irpjSaldoNegativoAccountId?: (string | null)
csllSaldoNegativoAccountId?: (string | null)
dividendosPagarAccountId?: (string | null)
jcpPagarAccountId?: (string | null)
irrfRecolherAccountId?: (string | null)
jcpDespesaAccountId?: (string | null)
ibsRecolherAccountId?: (string | null)
cbsRecolherAccountId?: (string | null)
ibsRecuperarAccountId?: (string | null)
cbsRecuperarAccountId?: (string | null)
retencaoIrrfRecolherAccountId?: (string | null)
retencaoCsrfRecolherAccountId?: (string | null)
retencaoInssRecolherAccountId?: (string | null)
retencaoIssRecolherAccountId?: (string | null)
retencaoIrrfCompensarAccountId?: (string | null)
retencaoCsllCompensarAccountId?: (string | null)
retencaoInssCompensarAccountId?: (string | null)
retencaoConciliarAccountId?: (string | null)
partnerAccountRef?: (string | null)
codMun?: (string | null)
inscricaoMunicipal?: (string | null)
cnae?: (string | null)
dpsSerie?: number
inscricaoEstadual?: (string | null)
nfeSerie?: number
nfceSerie?: number
razaoSocial?: (string | null)
enderLogradouro?: (string | null)
enderNumero?: (string | null)
enderComplemento?: (string | null)
enderBairro?: (string | null)
enderMunicipio?: (string | null)
enderCep?: (string | null)
regEspTrib?: number
regApTribSN?: (number | null)
issAliquotaBp?: (number | null)
issRetidoTomadorPj?: boolean
pacoteFatoGerador?: ("CONSUMO" | "VENDA")
pacoteCTribNac?: (string | null)
pacoteCNBS?: (string | null)
ibsCbsInformar?: boolean
ibsCbsCst?: (string | null)
ibsCbsClassTrib?: (string | null)
pTotTribFedCent?: (number | null)
pTotTribEstCent?: (number | null)
pTotTribMunCent?: (number | null)
pTotTribSNCent?: (number | null)
emissaoForaDoMes?: ("AVISAR" | "BLOQUEAR")
cancelPrazoDias?: (number | null)
substPrazoDias?: (number | null)
prazoFonte?: (string | null)
nfeCancelPrazoHoras?: (number | null)
nfceCancelPrazoMinutos?: (number | null)
}
