/**
 * BE-INCR-RESET-CONSISTENTE item 9 (nó I7, F-I7-1 → "409 só com movimento") — classificação FECHADA das tabelas
 * contábeis para o "Resetar sistema". Todo `model` do schema com `unitId` ou com `userId` contábil cai em exatamente uma
 * classe (teste-guarda `accountingResetClassification.test.ts` lê o `schema.prisma`):
 *   - TRAIL: a trilha encadeada. Nunca apagada, nunca bloqueia (`audit-log-no-fk-cascade`).
 *   - SETUP: exatamente o que o onboarding escreve (E7), MEDIDO pelo item 10 — sai pelo serviço da contabilidade.
 *   - BLOCKING: todo o resto. Uma linha qualquer ⇒ 409. Regra: o que o onboarding não escreve, bloqueia; tabela nova
 *     nasce BLOCKING até alguém a classificar.
 */
export const ACCOUNTING_RESET_TRAIL = ['AuditEvent', 'AuditChainHead'] as const;

/**
 * Ordem = ordem segura de remoção (filhos antes dos pais): quem referencia `Account` (`onDelete: Restrict`) sai antes,
 * `Account` por último entre eles; `AccountingPeriodTransition` antes do `AccountingPeriod`.
 */
export const ACCOUNTING_RESET_SETUP = [
  // CICLO-FISCAL (dono, 23/12/2026: "só se alguém já mexeu"): a rotina gera o calendário sozinha e o gera de novo depois.
  // Tabela DIVIDIDA (ACCOUNTING_RESET_SPLIT): bloqueia só a ocorrência confirmada, marcada ou com entrada digitada.
  'TaxObligationOccurrence',
  // MEDIDO no item 10: o perfil fiscal da unidade grava uma versão APPLIED "sem contador" no onboarding. Tabela DIVIDIDA
  // (ACCOUNTING_RESET_SPLIT): só as versões sem contador são SETUP; as com contador bloqueiam.
  'AccountingPolicyVersion',
  // X10i PR-1 (dono, questionário, 2026-10-17, na integração do #650: "SETUP (sai no reset)"). Sem FK: posição livre.
  'FiscalCertificate',
  // X10a PR-7 (EMENDA-PSC E-3/E-4): como o FiscalCertificate — credencial da unidade, sem FK.
  'PscCredential',
  'PscAuthorization',
  // X10a EMENDA-4 AL-PR-2: o assinador local é cadastro da unidade, como a credencial do PSC. O vínculo referencia o
  // dispositivo (FK Restrict) e sai antes dele.
  'DfeSignerDeviceUnit',
  'DfeSignerDevice',
  'DfeSignerPairingCode',
  // X10a PR-8: o CSC da NFC-e é cadastro da unidade, como a credencial do PSC — sem FK.
  'NfceCsc',
  'ReferentialMapping',
  'RoleAccountOverride',
  'FiscalProfile',
  'AccountingScopeSettings',
  'ServiceFiscalProfile',
  'ProductFiscalProfile', // BE-INCR-NFCE item 10 — cadastro (SETUP), como o perfil do serviço
  'AccountingBinding',
  'KitInstallation',
  'AccountingPeriodTransition',
  'AccountingPeriod',
  'CompanyFiscalProfile',
  'Account',
] as const;

export const ACCOUNTING_RESET_BLOCKING = [
  'JournalEntry',
  'JournalEntrySequence',
  'Posting',
  'PostingDimension',
  'DimensionDefinition',
  'DimensionValue',
  'JournalEntrySource',
  'SourceDocument',
  'DocumentAttachment',
  'AccountingDataExchangeJob',
  'AccountingDataExchangeRow',
  'BankStatement',
  'BankStatementLine',
  'ReconciliationMatch',
  'ReconcilePendingItem',
  'BankSettlementItem',
  'CustomerPackageBalance',
  'PackageBalanceMovement',
  'PackageValidityAcceptance',
  'Payable',
  'PayablePayment',
  'Receivable',
  'ReceivableReceipt',
  'Counterparty',
  'WithholdingProfile', // RETENCOES-FONTE PR-1: o onboarding não escreve perfil de retenção ⇒ bloqueia
  'TaxWithholding', // RETENCOES-FONTE PR-2: retenção com lançamento e título de imposto ⇒ bloqueia
  'InventoryItem',
  'StockAdjustment', // ESTOQUE-COM-VALOR PR-2: documento com movimento de estoque e lançamento ⇒ bloqueia
  'KitUpgradeRun',
  'KitUpgradePending',
  'CompanySigner',
  'Partner', // IRRF-DISTRIBUICAO PR-1: o onboarding não escreve sócio ⇒ bloqueia
  'ProfitDistributionEvent', // IRRF-DISTRIBUICAO PR-2: evento com lançamento e IRRF ⇒ bloqueia
  'InterestOnEquityCalculation', // IRRF-DISTRIBUICAO PR-4: JCP com lançamento e Parte A ⇒ bloqueia
  'IssBeneficioMunicipal',
  // EFICIENCIA-FISCAL PR-1: o onboarding não escreve política, custo de serviço nem sugestão (a sugestão é trilha) ⇒ bloqueia.
  'TaxOptimizationPolicy',
  'ServiceCostEvidence',
  'TaxOptimizationSuggestion',
  'ProductDestinationDefault',
  'FiscalDocument',
  'FiscalDocumentPendingAttachment',
  'FiscalDocumentSequence',
  'FiscalNumberVoid', // BE-INCR-NFCE PR-4: pedido de inutilização enviado à SEFAZ ⇒ bloqueia, como a sequência
  // X10a PR-9: estado da contingência e a nota normal órfã seguem o FiscalDocument (emissão real à SEFAZ) ⇒ bloqueiam.
  'NfceContingencia',
  'NfceContingenciaOrfa',
  'FixedAssetClass',
  'DepreciationRate',
  'FixedAsset',
  'AccountingContact',
  'AccountingDeliveryLog',
  'AccountingReview',
  'AccountingReviewFinding',
  'LalurEntry',
  'LalurParteBAccount',
  'LalurParteBMovement',
  'LalurParteBClosing',
  'AccountantAssignment',
  'PaymentAccount',
  'CollectionCharge',
  'TaxAssessment',
  'ConsumptionTaxAssessment', // IBS-CBS-2027 PR-2 — tabela nova nasce BLOCKING
  'MitExport',
  'ReinfBatch', // BE-INCR-EFD-REINF PR-1 — tabela nova nasce BLOCKING
  'SimplesHistoricoMensal',
  'SimplesSegregacaoManual',
  'SalaoParceriaContrato',
  'ReceitaFiscalLinha',
  'SimplesDeclaracaoAnual',
  'SimplesApuracao',
  // X14-CAIXA PR-1 (dono, questionário, 2026-10-16, na integração do lote: "Os dois bloqueiam o reset").
  'ReceitaFiscalRecebimento',
  // X14-CAIXA PR-3 (mesma decisão do dono, 2026-10-16).
  'SimplesCreditoIncobravel',
  // BE-INCR-DP-F0-F1 PR-1 (nó PES-4): o onboarding não escreve ativação de submódulo do DP ⇒ tabela nova nasce BLOCKING.
  'DpModuloAtivacao',
  // BE-INCR-DP-F0-F1 PR-3: cadastros de estrutura do DP, mesma regra (tabela nova nasce BLOCKING).
  'DpLotacao',
  'DpCargo',
  'DpJornada',
  'DpSindicato',
  'DpConvencaoColetiva',
  // BE-INCR-DP-CONVENCAO PR-1: convenção do estabelecimento e certificado REPIS, mesma regra.
  'DpEstabelecimentoConvencao',
  'DpRepisCertificado',
  // BE-INCR-DP-F0-F1 PR-4: trabalhador e vínculo, mesma regra (tabela nova nasce BLOCKING).
  'DpTrabalhador',
  'DpVinculo',
] as const;

/**
 * SETUP dividido por linha (EMENDA 2026-10-16; dono, chat: "Mas ela tbm deve depender de ter contador"): a parte "com
 * contador" de cada uma bloqueia como BLOCKING (entra no 409 com o próprio nome); o resto é SETUP e sai no reset. O
 * critério por linha mora no repositório (`AccountingPolicyVersion`: `proposedById` ou `assignmentId` preenchido — o
 * `propose` exige contador ativo e o PUT direto grava os dois nulos, `policyVersionApply.applyDirectInTx`).
 * `TaxObligationOccurrence`: bloqueia a parte em que alguém já mexeu; o calendário que a rotina gerou sai.
 */
export const ACCOUNTING_RESET_SPLIT = ['AccountingPolicyVersion', 'TaxObligationOccurrence'] as const satisfies readonly SetupTable[];

/** Os de SETUP sem `unitId` (da EMPRESA, chaveados só por `userId`): contados fora da quebra por unidade. ProductFiscalProfile:
 * BE-INCR-NFCE item 10 (F-NFCE-3 b, um perfil por produto do dono). DfeSignerDevice: X10a EMENDA-4 AL-PR-2 — o dispositivo
 * serve N unidades (o vínculo `DfeSignerDeviceUnit` é que tem `unitId`). TaxObligationOccurrence: a obrigação é da PJ, e o
 * `unitId` dela é só a unidade da prévia (nulo até haver). */
export const ACCOUNTING_RESET_SETUP_USER_LEVEL = ['CompanyFiscalProfile', 'ProductFiscalProfile', 'DfeSignerDevice', 'TaxObligationOccurrence'] as const satisfies readonly SetupTable[];

export type TrailTable = (typeof ACCOUNTING_RESET_TRAIL)[number];
export type SetupTable = (typeof ACCOUNTING_RESET_SETUP)[number];
export type SplitTable = (typeof ACCOUNTING_RESET_SPLIT)[number];
/** O que pode aparecer no 409: as BLOCKING e a parte que bloqueia das divididas. */
export type BlockingTable = (typeof ACCOUNTING_RESET_BLOCKING)[number] | SplitTable;

/** Valores do `details.blocking[].table` do 409. */
export const ACCOUNTING_RESET_BLOCKING_REPORT = [...ACCOUNTING_RESET_BLOCKING, ...ACCOUNTING_RESET_SPLIT] as const;

/** `details` do 409 `SYSTEM_RESET_BLOCKED_BY_ACCOUNTING` (o schema Zod é `SystemResetBlockedDetailsSchema`). */
export type SystemResetBlockedDetails = {
  blocking: Array<{ table: BlockingTable; count: number }>;
};

/** O que o reset contábil removeu, por unidade. Vazio = não havia contabilidade. */
export interface AccountingResetOutcome {
  removed: Array<{ unitId: string; counts: Partial<Record<SetupTable, number>> }>;
}
