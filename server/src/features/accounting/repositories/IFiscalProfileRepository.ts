import type { FiscalProfile, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

export interface FiscalProfileData {
  regimeTributario: string;
  icmsContribuinte: boolean;
  pisCofinsRegime: string;
  pisCofinsCreditExcludesIcms: boolean;
  pisCofinsCreditIncludesIpi: boolean;
  pisCofinsCreditFromSimplesSupplier: boolean;
  pisCofinsCreditMonofasicoInsumo: boolean; // lacuna c516
  icmsRecuperavelAccountId?: string | null;
  pisCofinsRecuperavelAccountId?: string | null;
  insumoStockAccountId?: string | null; // INSUMO-INVENTARIO-PERIODICO item 1
  // X7 Fase A (BRIEF item 3, F-TA-6 a)
  irpjDespesaAccountId?: string | null;
  csllDespesaAccountId?: string | null;
  irpjRecolherAccountId?: string | null;
  csllRecolherAccountId?: string | null;
  // X8 (BRIEF item 2, F-PCB-1 b)
  pisDespesaAccountId?: string | null;
  cofinsDespesaAccountId?: string | null;
  pisRecolherAccountId?: string | null;
  cofinsRecolherAccountId?: string | null;
  pisCofinsCreditoOutrosAccountId?: string | null; // X8 PR-3 (L-5)
  pisCofinsRetidoCompensarAccountId?: string | null; // X8 PR-3 (retenções)
  pisCofinsRetencaoConciliarAccountId?: string | null; // X8 PR-3 (retenções)
  simplesDasDeducaoAccountId?: string | null; // X14 PR-3 item 21
  simplesRecolherAccountId?: string | null;
  irpjSaldoNegativoAccountId?: string | null; // X7 Fase B item 16
  csllSaldoNegativoAccountId?: string | null;
  dividendosPagarAccountId?: string | null; // IRRF-DISTRIBUICAO item 7
  jcpPagarAccountId?: string | null;
  irrfRecolherAccountId?: string | null;
  jcpDespesaAccountId?: string | null;
  ibsRecolherAccountId?: string | null; // IBS-CBS-2027 PR-2 item 12
  cbsRecolherAccountId?: string | null;
  ibsRecuperarAccountId?: string | null; // IBS-CBS-2027 PR-3 item 14
  cbsRecuperarAccountId?: string | null;
  retencaoIrrfRecolherAccountId?: string | null; // RETENCOES-FONTE PR-1 item 8
  retencaoCsrfRecolherAccountId?: string | null;
  retencaoInssRecolherAccountId?: string | null;
  retencaoIssRecolherAccountId?: string | null;
  retencaoIrrfCompensarAccountId?: string | null;
  retencaoCsllCompensarAccountId?: string | null;
  retencaoInssCompensarAccountId?: string | null;
  retencaoConciliarAccountId?: string | null;
  issDeducaoAccountId?: string | null; // RETENCOES-FONTE item 25
  issRetidoTomadorAccountId?: string | null;
  partnerAccountRef?: string | null;
  // BE-INCR-DFE (BRIEF item 1) — emitente + D1f configurável
  codMun?: string | null;
  inscricaoMunicipal?: string | null;
  cnae?: string | null;
  dpsSerie: number;
  inscricaoEstadual?: string | null; // BE-INCR-NFCE item 8
  nfeSerie: number; // BE-INCR-NFCE item 9
  nfceSerie: number;
  // BE-INCR-NFCE PR-3 — emitente da NF-e/NFC-e (C03, C06–C13)
  razaoSocial?: string | null;
  enderLogradouro?: string | null;
  enderNumero?: string | null;
  enderComplemento?: string | null;
  enderBairro?: string | null;
  enderMunicipio?: string | null;
  enderCep?: string | null;
  regEspTrib: number;
  regApTribSN?: number | null;
  issAliquotaBp?: number | null;
  issRetidoTomadorPj: boolean;
  pacoteFatoGerador: string;
  // BE-INCR-PACOTE-VALIDADE 13a (F-PV-9b a) — cTribNac/cNBS do pacote (NFS-e do pacote VENDA e do vencido em CONSUMO)
  pacoteCTribNac?: string | null;
  pacoteCNBS?: string | null;
  ibsCbsInformar: boolean;
  ibsCbsCst?: string | null;
  ibsCbsClassTrib?: string | null;
  pTotTribFedCent?: number | null;
  pTotTribEstCent?: number | null;
  pTotTribMunCent?: number | null;
  pTotTribSNCent?: number | null;
  emissaoForaDoMes: string;
  d1fConfirmado: boolean;
  // BE-INCR-DFE-EVENTOS (nó X11, item 2) — prazos do município (F-EVT-1 a)
  cancelPrazoDias?: number | null;
  substPrazoDias?: number | null;
  prazoFonte?: string | null;
  nfeCancelPrazoHoras?: number | null; // BE-INCR-NFCE item 27
  nfceCancelPrazoMinutos?: number | null;
}

/** BE-INCR-NFE-COST-REGIME (nó X6, item 2) — único lugar com `prisma.fiscalProfile.*`. `tx?` em todos. */
export interface IFiscalProfileRepository {
  findByScope(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<FiscalProfile | null>;
  /** X13 PR-2 (F-XP-8 a): perfis vivos de TODAS as unidades do dono — instância = CNPJ raiz (R8). */
  findManyByOwner(ownerUserId: string, tx?: Prisma.TransactionClient): Promise<FiscalProfile[]>;
  upsert(scope: AccountingScope, data: FiscalProfileData, tx?: Prisma.TransactionClient): Promise<FiscalProfile>;
  softDelete(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<number>;
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
