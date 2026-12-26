import { Router } from 'express';
import {
  postEntry,
  reverseEntry,
  getTrialBalance,
  getAccountLedger,
  getBalanceSheet,
  getIncomeStatement,
  getCashFlow,
  getPeriodComparison,
  getDailyJournal,
  getAging,
  getCashForecast,
  getTieOutDiagnostic,
  getVerifyAuditChain,
  listAccounts,
  listEntries,
  getEntryReceipt,
  createAccount,
  deleteAccount,
  setAccountRequiresDimension,
  listPeriods,
  seedYear,
  openPeriod,
  softClosePeriod,
  hardClosePeriod,
  reopenPeriod,
} from '../controllers/accountingController';
import {
  documentAttachmentUpload,
  createDocumentAttachment,
  listDocumentAttachments,
  downloadDocumentAttachment,
  deleteDocumentAttachment,
} from '../controllers/documentAttachmentController';
import {
  attachSourceDocument,
  listSourceDocuments,
  sourceDocumentUpload,
  createSourceDocumentUpload,
} from '../controllers/sourceDocumentController';
import {
  bankStatementUpload,
  importBankStatement,
  listBankStatements,
  listBankStatementLines,
  deleteBankStatement,
  autoMatchBankStatement,
  getLineSuggestions,
  createManualMatch,
  unmatchReconciliation,
  setLineIgnored,
  getPendingReport,
} from '../controllers/reconciliationController';
import {
  createDataExchangeExport,
  getDataExchangeJob,
  downloadDataExchangeArtifact,
  dataExchangeImportUpload,
  createDataExchangeImport,
  listDataExchangeRows,
  commitDataExchangeImport,
  listDataExchangeJobs,
  waiveEcfRectification,
} from '../controllers/dataExchangeController';
import {
  setReferentialMapping,
  unsetReferentialMapping,
  listReferentialMappings,
  getReferentialCoverage,
  batchSetReferentialMappings,
  copyReferentialMappingVersion,
  getReferentialSkeleton,
} from '../controllers/referentialMappingController';
import {
  referentialCatalogUpload,
  importReferentialCatalog,
  listReferentialCatalog,
} from '../controllers/referentialCatalogController';
import {
  generateSpedEcd,
  generateSpedEcf,
  generateSpedEcfReal,
  spedEcdRtfUpload,
  getSpedQualifAssinante,
  getSpedEcfY600Vigencias,
} from '../controllers/spedController';
import { closeExercise } from '../controllers/closingController';

import {
  archiveAccountingContact,
  listAccountingContacts,
  registerAccountingContact,
  updateAccountingContact,
} from '../controllers/accountingContactController';
import {
  buildDeliveryPackage,
  confirmDelivery,
  getDelivery,
  listDeliveries,
  getPackageProfile,
  retryDelivery,
  setPackageProfile,
} from '../controllers/accountingDeliveryController';
import {
  addFinding,
  getReview,
  listReviews,
  openReview,
  postAdjustment,
  rejectReview,
  replaceReviewJobs,
  resolveFinding,
  signOffReview,
} from '../controllers/accountingReviewController';
import {
  acceptAccountantAssignment,
  endAccountantAssignment,
  inviteAccountant,
  listAccountantAssignments,
  listMyAccountantAssignments,
} from '../controllers/accountantAssignmentController';
import {
  approvePolicyVersion,
  getPolicyVersion,
  listPolicyVersions,
  proposePolicyVersion,
  rejectPolicyVersion,
} from '../controllers/accountingPolicyVersionController';
import rateLimit from 'express-rate-limit';
import { getUserContextFromRequest } from '../lib/authUtils';
import { getAccountingSettings, updateAccountingSettings } from '../controllers/accountingSettingsController';
import { getFiscalProfile, upsertFiscalProfile } from '../controllers/fiscalProfileController';
import {
  copyCompanyFiscalProfile,
  deleteCompanyFiscalProfile,
  getCompanyFiscalProfile,
  getCompanyObligations,
  markEcfTransmitida,
  upsertCompanyFiscalProfile,
} from '../controllers/companyFiscalProfileController';
import {
  createCompanySigner,
  deleteCompanySigner,
  getCompanySigner,
  listCompanySigners,
  updateCompanySigner,
} from '../controllers/companySignerController';
import { createPartner, deletePartner, getPartner, listPartners, updatePartner } from '../controllers/partnerController';
import {
  createWithholdingProfile,
  deleteWithholdingProfile,
  getWithholdingProfile,
  listWithholdingProfiles,
  updateWithholdingProfile,
} from '../controllers/withholdingProfileController';
import { getWithholdingSummary, listWithholdings } from '../controllers/withholdingController';
import {
  cancelProfitDistribution,
  createProfitDistribution,
  getProfitDistribution,
  getProfitDistributionIrrf,
  previewProfitDistribution,
  reconcileProfitDistribution,
} from '../controllers/profitDistributionController';
import { cancelJcp, confirmJcp, getJcp, getJcpIrrf, previewJcp, reconcileJcp } from '../controllers/interestOnEquityController';
import {
  listDepreciationRates,
  createDepreciationRate,
  hideDepreciationRate,
} from '../controllers/depreciationRateController';
import {
  listFixedAssetClasses,
  createFixedAssetClass,
  updateFixedAssetClass,
  deleteFixedAssetClass,
} from '../controllers/fixedAssetClassController';
import {
  listFixedAssets,
  getFixedAsset,
  createFixedAsset,
  updateFixedAsset,
  deleteFixedAsset,
  activateFixedAsset,
  disposeFixedAsset,
  runDepreciation,
  reconcileFixedAssets,
} from '../controllers/fixedAssetController';
import {
  deleteServiceFiscalProfile,
  getServiceFiscalProfile,
  listServiceFiscalProfiles,
  upsertServiceFiscalProfile,
} from '../controllers/serviceFiscalProfileController';
import {
  deleteProductFiscalProfile,
  getProductFiscalProfile,
  listProductFiscalProfiles,
  upsertProductFiscalProfile,
} from '../controllers/productFiscalProfileController';
import { getBrProductFiscalProfile, upsertBrProductFiscalProfile } from '../controllers/brProductFiscalProfileController';
import {
  createIssBeneficioMunicipal,
  deleteIssBeneficioMunicipal,
  getIssBeneficioMunicipal,
  listIssBeneficiosMunicipais,
  updateIssBeneficioMunicipal,
} from '../controllers/issBeneficioMunicipalController';
import {
  acceptTaxSuggestion,
  createServiceCost,
  deleteServiceCost,
  getTaxOptimizationPolicy,
  listServiceCosts,
  listTaxSuggestions,
  rejectTaxSuggestion,
  getTaxOptimizationReport,
  updateTaxOptimizationPolicy,
} from '../controllers/taxOptimizationController';
import { avaliarServicosFiscais } from '../controllers/servicoFiscalAvaliacaoController';
import {
  proporFatorR,
  proporRegime,
  proporRemuneracaoSocio,
  simularFatorR,
  simularRegime,
  simularRemuneracaoSocio,
} from '../controllers/taxSimulationController';
import {
  deleteProductDestination,
  listProductDestinations,
  upsertProductDestination,
} from '../controllers/productDestinationController';
import { createInsumoStockCount } from '../controllers/insumoStockCountController';
import {
  abortStockAdjustment,
  createStockAdjustment,
  getStockAdjustment,
  listInventory,
  listStockAdjustments,
  listUnvaluedInventory,
  retryStockAdjustment,
  reverseStockAdjustment,
} from '../controllers/inventoryController';
import {
  deleteFiscalCertificate,
  fiscalCertificateUpload,
  getFiscalCertificate,
  putFiscalCertificate,
} from '../controllers/fiscalCertificateController';
import {
  authorizePscCredential,
  createPscProvider,
  deletePscCredential,
  deletePscProvider,
  getPscCredential,
  listPscProviders,
  pscCredentialCallback,
  updatePscProvider,
} from '../controllers/pscCredentialController';
import { gerarCodigoDfeSigner, getDfeSigner, revogarDfeSigner } from '../controllers/dfeSignerController';
import { deleteNfceCsc, listNfceCscs, putNfceCsc } from '../controllers/nfceCscController';
import { getNfceContingencia, putNfceContingencia } from '../controllers/nfceContingenciaController';
import { confirmIbsCbsAssessment, getIbsCbsResumo, listIbsCbsAssessments, previewIbsCbsAssessment, reconcileIbsCbsProvisao } from '../controllers/ibsCbsAssessmentController';
import { apropriarCreditoIbsCbs } from '../controllers/payableController';

const router = Router();

// Accounting posting engine — double-entry journal entries (first-class Prisma).
router.post('/post', postEntry);
router.post('/reverse', reverseEntry);

// Read-only ledger reporting (trial balance + per-account ledger + financial statements).
router.get('/trial-balance', getTrialBalance);
router.get('/ledger', getAccountLedger);
router.get('/balance-sheet', getBalanceSheet);
router.get('/income-statement', getIncomeStatement);
router.get('/reports/cash-flow', getCashFlow);
router.get('/reports/period-comparison', getPeriodComparison);
router.get('/reports/daily-journal', getDailyJournal);
router.get('/reports/aging', getAging);
router.get('/reports/cash-forecast', getCashForecast);
router.get('/reports/tie-out', getTieOutDiagnostic);
router.get('/audit/verify-chain', getVerifyAuditChain);

// Chart of accounts management.
router.get('/accounts', listAccounts);
router.post('/accounts', createAccount);
router.delete('/accounts/:id', deleteAccount);
router.patch('/accounts/:id/requires-dimension', setAccountRequiresDimension);

// Journal entry listing.
router.get('/entries', listEntries);
router.get('/journal-entries/:entryId/receipt', getEntryReceipt);

// Documentary evidence / attachments on journal entries (BE-INCR-5).
router.post('/attachments', documentAttachmentUpload, createDocumentAttachment);
router.get('/attachments/:id', downloadDocumentAttachment);
router.delete('/attachments/:id', deleteDocumentAttachment);
router.get('/journal-entries/:journalEntryId/attachments', listDocumentAttachments);

// Certificado fiscal da unidade para o emissor `adn` (BE-INCR-DFE-ADN-EMISSOR PR-1, itens 5–6).
router.put('/fiscal-certificates/:unitId', fiscalCertificateUpload, putFiscalCertificate);
router.get('/fiscal-certificates/:unitId', getFiscalCertificate);
router.delete('/fiscal-certificates/:unitId', deleteFiscalCertificate);

// Credencial do PSC por unidade + cadastro dos PSCs (X10a PR-7; EMENDA-PSC E-2..E-5). `callback` é estático e vem
// ANTES de '/:unitId'; é público (publicApiRoutes) — a prova é o `state` assinado.
router.get('/psc-credentials/callback', pscCredentialCallback);
router.post('/psc-credentials/:unitId/authorize', authorizePscCredential);
router.get('/psc-credentials/:unitId', getPscCredential);
router.delete('/psc-credentials/:unitId', deletePscCredential);
// X10a EMENDA-4 AL-PR-2 (AL-3, AL-4, AL-12): pareamento, estado e revogação do assinador local da unidade.
router.post('/dfe-assinador/:unitId/codigos', gerarCodigoDfeSigner);
router.get('/dfe-assinador/:unitId', getDfeSigner);
router.delete('/dfe-assinador/:unitId', revogarDfeSigner);
// X10a PR-8 (D-2026-10-29-X10A-PR7-9-FORKS decisão 3): CSC da NFC-e por unidade e ambiente.
router.put('/nfce-cscs/:unitId', putNfceCsc);
router.get('/nfce-cscs/:unitId', listNfceCscs);
router.delete('/nfce-cscs/:unitId', deleteNfceCsc);
// X10a PR-9 (E-9; decisões 4 e 8): contingência off-line da NFC-e por unidade e ambiente.
router.put('/nfce-contingencia/:unitId', putNfceContingencia);
router.get('/nfce-contingencia/:unitId', getNfceContingencia);
router.get('/psc-providers', listPscProviders);
router.post('/psc-providers', createPscProvider);
router.patch('/psc-providers/:id', updatePscProvider);
router.delete('/psc-providers/:id', deletePscProvider);

// Formal provenance on an already-posted entry (BE-INCR-PROVENANCE-ATTACH / NFE-X).
// Distinct from /attachments above: that one stores a FILE; this one records the FISCAL
// DOCUMENT identity (SourceDocument + JournalEntrySource + audit), writing no ledger value.
router.post('/journal-entries/:entryId/source-documents', attachSourceDocument);
router.get('/journal-entries/:entryId/source-documents', listSourceDocuments);
// BE-INCR-SOURCE-DOCUMENT-UPLOAD (F-SD-1 a): SourceDocument a partir de arquivo, sem lançamento (PDF do DAS, histórico).
router.post('/source-documents', sourceDocumentUpload, createSourceDocumentUpload);

// Data Exchange — CSV/XLSX import + report export (BE-INCR-6).
router.post('/data-exchange/exports', createDataExchangeExport);
router.post('/data-exchange/imports', dataExchangeImportUpload, createDataExchangeImport);
// BE-INCR-FIXED-ASSETS PR-4 (item 23, F-FA15 a): lista — segmento ESTÁTICO antes de
// '/data-exchange/jobs/:jobId' (mesma disciplina de ordenação de rota do resto do módulo).
router.get('/data-exchange/jobs', listDataExchangeJobs);
router.get('/data-exchange/jobs/:jobId', getDataExchangeJob);
router.get('/data-exchange/jobs/:jobId/rows', listDataExchangeRows);
router.get('/data-exchange/jobs/:jobId/download', downloadDataExchangeArtifact);
router.post('/data-exchange/jobs/:jobId/commit', commitDataExchangeImport);
// Item 22 — dispensa da exigência de ECF retificadora que uma ECD substituta gravou no job.
router.post('/data-exchange/jobs/:jobId/waive-ecf-rectification', waiveEcfRectification);

// Tabela de Qualificação do Assinante (J930/0930) para o combobox da tela (FE-INCR-SPED-SIGNERS).
router.get('/sped/qualif-assinante', getSpedQualifAssinante);

// SPED Contábil (ECD) — generate the `.txt` file (download reuses the job route above).
// `spedEcdRtfUpload` (multer) é NO-OP num corpo JSON puro (ECD original) — só ativa quando o
// cliente sobe o .rtf do Termo de Verificação (ECD substituta, Passo 19-20).
router.post('/sped/ecd/generate', spedEcdRtfUpload, generateSpedEcd);

// Y600: vigências do cadastro de sócios que a ECF do ano exige (FE-INCR-ECF-Y600 PR-0) — leitura para a tela.
router.get('/sped/ecf/y600/vigencias', getSpedEcfY600Vigencias);

// SPED Fiscal (ECF) — Lucro Presumido; generate the `.txt` (download reuses the job route).
router.post('/sped/ecf/generate', generateSpedEcf);

// SPED Fiscal (ECF) — Lucro Real (esqueleto, rota dedicada — Fork 1→(b)); download reuses the job route.
router.post('/sped/ecf/real/generate', generateSpedEcfReal);

// Year-end result closing (encerramento/apuração do resultado, BE-INCR-SPED-APURACAO).
// Reopening = reverse the returned entry via POST /reverse (frees the idempotency key).
router.post('/closing/exercise', closeExercise);

// Bank reconciliation — statement import, match/unmatch, pending report (BE-INCR-7).
router.post('/reconciliation/statements', bankStatementUpload, importBankStatement);
router.get('/reconciliation/statements', listBankStatements);
router.get('/reconciliation/statements/:id/lines', listBankStatementLines);
router.delete('/reconciliation/statements/:id', deleteBankStatement);
router.post('/reconciliation/statements/:id/auto-match', autoMatchBankStatement);
router.get('/reconciliation/lines/:id/suggestions', getLineSuggestions);
router.post('/reconciliation/lines/:id/ignore', setLineIgnored);
router.post('/reconciliation/matches', createManualMatch);
router.post('/reconciliation/matches/:id/unmatch', unmatchReconciliation);
router.get('/reconciliation/pending', getPendingReport);

// Referential chart mapping — versioned Account→RFB code + coverage diagnostic (BE-INCR-9).
// Batch/copy authoring + chart-driven skeleton (BE-INCR-9B Track A).
router.put('/referential/mappings', setReferentialMapping);
router.post('/referential/mappings/batch', batchSetReferentialMappings);
router.post('/referential/mappings/copy', copyReferentialMappingVersion);
router.delete('/referential/mappings', unsetReferentialMapping);
router.get('/referential/mappings', listReferentialMappings);
router.get('/referential/coverage', getReferentialCoverage);
router.get('/referential/skeleton', getReferentialSkeleton);
// Referential CATALOG (RFB official layout) — import + lookup (BE-INCR-9B Track B).
router.post('/referential/catalog/import', referentialCatalogUpload, importReferentialCatalog);
router.get('/referential/catalog', listReferentialCatalog);

// BE-INCR-CONTADOR-DELIVERY item 20 — rate limit POR ESCOPO no comando `confirmDelivery` (review
// F1). O limiter global de `app.ts` é por IP e frouxo de propósito (5000/15min); este é o freio do
// único comando desta família que escreve no log de entrega e roda 12 leituras de período por
// chamada. Chave = ator + unidade (não IP: dois operadores do mesmo escritório não dividem cota, e
// um operador em loop não esconde atrás do NAT). O teto é lido do ambiente A CADA REQUISIÇÃO para
// o teste de contrato apertá-lo sem reconstruir o app; padrão defensivo, não regra de negócio.
const deliveryConfirmLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  // Review-delta obs. 1: `Number('abc')` = NaN e `totalHits > NaN` nunca é verdade — o limiter
  // desligava EM SILÊNCIO com env inválido (classe "config aceita-e-ignorada"). Inválido ou ≤ 0
  // cai no padrão, nunca em "sem limite".
  limit: () => {
    const n = Number(process.env.DELIVERY_CONFIRM_RATE_LIMIT);
    return Number.isFinite(n) && n > 0 ? n : 60;
  },
  keyGenerator: (req) => {
    const user = getUserContextFromRequest(req);
    const unitId = typeof req.body?.unitId === 'string' ? req.body.unitId : '';
    return `${user?.userId ?? 'anon'}:${unitId}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Muitas confirmações de entrega para este escopo. Aguarde 15 minutos.' },
});

// Cadastro do contador destinatário + entrega do pacote ECD/ECF (BE-INCR-CONTADOR-DELIVERY).
// Nenhuma destas rotas ENVIA nada: sob F-CD1-a o servidor não tem canal nem credencial —
// `build` valida e monta o manifesto, `confirm` registra que o OPERADOR despachou.
router.get('/contacts', listAccountingContacts);
router.post('/contacts', registerAccountingContact);
router.patch('/contacts/:id', updateAccountingContact);
router.delete('/contacts/:id', archiveAccountingContact);
router.post('/delivery/build', buildDeliveryPackage);
router.post('/delivery/confirm', deliveryConfirmLimiter, confirmDelivery);
// C6b PR-3 (F-C6b-2 a) — segmento estático `/delivery/profile`, ANTES de `/delivery/:id/retry` e
// `/delivery/:id`: senão "profile" casaria como o parâmetro `:id` (mesma disciplina das rotas de
// revisão, comentário abaixo).
router.get('/delivery', listDeliveries); // FE-INCR-DELIVERY PR-D1 — histórico (lista), segmento vazio
router.get('/delivery/profile', getPackageProfile);
router.put('/delivery/profile', setPackageProfile);
router.post('/delivery/:id/retry', retryDelivery);
router.get('/delivery/:id', getDelivery);

// Revisão profissional editável (BE-INCR-REVIEW-LAYER, nó C11) — segmento estático, antes de /:unitId/periods.
// O arquivo gerado nunca é editado: achado → ponteiro/acerto → regeração (fluxo SPED) → PATCH /jobs → sign-off.
router.post('/reviews', openReview);
router.get('/reviews', listReviews);
router.get('/reviews/:id', getReview);
router.post('/reviews/:id/findings', addFinding);
router.post('/reviews/:id/findings/:findingId/resolve', resolveFinding);
router.post('/reviews/:id/findings/:findingId/adjustment', postAdjustment);
router.patch('/reviews/:id/jobs', replaceReviewJobs);
router.post('/reviews/:id/sign-off', signOffReview);
router.post('/reviews/:id/reject', rejectReview);

// Contador responsável por escopo (BE-INCR-ACCOUNTANT-GOVERNANCE, nó GOV-CONTADOR). `/mine` é segmento
// estático ANTES de qualquer `/:id` (BRIEF item 9).
router.post('/accountant-assignments', inviteAccountant);
router.get('/accountant-assignments', listAccountantAssignments);
router.get('/accountant-assignments/mine', listMyAccountantAssignments);
router.post('/accountant-assignments/:id/accept', acceptAccountantAssignment);
router.post('/accountant-assignments/:id/end', endAccountantAssignment);

// Política versionada com aprovação do contador (BE-INCR-ACCOUNTING-POLICY-VERSION, GOV-CONTADOR) — segmento estático,
// antes de /:unitId/periods.
router.post('/policy-versions', proposePolicyVersion);
router.get('/policy-versions', listPolicyVersions);
router.get('/policy-versions/:id', getPolicyVersion);
router.post('/policy-versions/:id/approve', approvePolicyVersion);
router.post('/policy-versions/:id/reject', rejectPolicyVersion);

// Configuração por escopo (AccountingScopeSettings, 2026-09-15) — segmento estático, antes de /:unitId/periods.
router.get('/settings', getAccountingSettings);
router.put('/settings', updateAccountingSettings);

// BE-INCR-NFE-COST-REGIME (nó X6, item 4) — perfil fiscal por escopo; segmento estático, antes de /:unitId/periods.
router.get('/fiscal-profile', getFiscalProfile);
router.put('/fiscal-profile', upsertFiscalProfile);
// BE-INCR-DFE (nó X10b, BRIEF item 8) — perfil fiscal do serviço (F-DFE-6 a)
router.get('/service-fiscal-profiles', listServiceFiscalProfiles);
router.get('/service-fiscal-profiles/:serviceRef', getServiceFiscalProfile);
router.put('/service-fiscal-profiles/:serviceRef', upsertServiceFiscalProfile);
router.delete('/service-fiscal-profiles/:serviceRef', deleteServiceFiscalProfile);
// BE-INCR-NFCE (nó X10a, item 30): perfil fiscal do produto (F-NFCE-3 b)
router.get('/product-fiscal-profiles', listProductFiscalProfiles);
router.get('/product-fiscal-profiles/:productRef', getProductFiscalProfile);
router.put('/product-fiscal-profiles/:productRef', upsertProductFiscalProfile);
router.delete('/product-fiscal-profiles/:productRef', deleteProductFiscalProfile);
// EMISSAO-NATIVA EN-21 (F-PBA-4 a): dados brasileiros do perfil do produto, no satélite
router.get('/product-fiscal-profiles/:productRef/br', getBrProductFiscalProfile);
router.put('/product-fiscal-profiles/:productRef/br', upsertBrProductFiscalProfile);
// SIMPLES-PISO-ANEXO-XI bloco 1 (BRIEF item 1): benefício municipal de ISS (Res. CGSN 140 arts. 31-32)
router.get('/iss-beneficios-municipais', listIssBeneficiosMunicipais);
router.post('/iss-beneficios-municipais', createIssBeneficioMunicipal);
router.get('/iss-beneficios-municipais/:id', getIssBeneficioMunicipal);
router.put('/iss-beneficios-municipais/:id', updateIssBeneficioMunicipal);
router.delete('/iss-beneficios-municipais/:id', deleteIssBeneficioMunicipal);
// EFICIENCIA-FISCAL PR-1 (BRIEF itens 5 e 7, §4.3): política de eficiência fiscal, custo de serviço (piso) e sugestões.
router.get('/tax-optimization/policy', getTaxOptimizationPolicy);
router.put('/tax-optimization/policy', updateTaxOptimizationPolicy);
router.get('/tax-optimization/service-costs', listServiceCosts);
router.post('/tax-optimization/service-costs', createServiceCost);
router.delete('/tax-optimization/service-costs/:id', deleteServiceCost);
router.get('/tax-optimization/suggestions', listTaxSuggestions);
router.post('/tax-optimization/suggestions/:id/accept', acceptTaxSuggestion);
router.post('/tax-optimization/suggestions/:id/reject', rejectTaxSuggestion);
// EFICIENCIA-FISCAL PR-3 (BRIEF itens 15–18, §4.3): simuladores (GET não grava) e o POST gêmeo que grava a sugestão do SYSTEM.
// O fator r fica sob /simples: o router de /accounting/simples (montado antes) não tem a rota e passa adiante.
router.get('/simples/simulacoes/fator-r', simularFatorR);
router.post('/simples/simulacoes/fator-r/sugestao', proporFatorR);
router.get('/simulacoes/regime', simularRegime);
router.post('/simulacoes/regime/sugestao', proporRegime);
router.get('/simulacoes/remuneracao-socio', simularRemuneracaoSocio);
router.post('/simulacoes/remuneracao-socio/sugestao', proporRemuneracaoSocio);
router.get('/tax-optimization/report', getTaxOptimizationReport); // EFICIENCIA-FISCAL PR-4 item 23
// EFICIENCIA-FISCAL PR-5 (BRIEF itens 27, 30–32; lacuna 4 do dono, 28/10): avaliação dos serviços do ano.
router.post('/tax-optimization/servicos/avaliar', avaliarServicosFiscais);
// ITEM-DESTINATION PR-2 (BRIEF item 18, F-ID-2 a) — destinação padrão por produto
router.get('/product-destinations', listProductDestinations);
router.put('/product-destinations', upsertProductDestination);
router.delete('/product-destinations/:productRef', deleteProductDestination);
// BE-INCR-INSUMO-INVENTARIO-PERIODICO (BRIEF item 4): contagem do estoque de insumo do serviço no fechamento.
router.post('/insumo-stock-counts', createInsumoStockCount);
// BE-INCR-ESTOQUE-COM-VALOR EV-2: estoque com valor, custo médio e diferença para o razão.
router.get('/inventory', listInventory);
// EV-15: documento de ajuste (carga inicial e valor ao que já existe), com tentar de novo, desistir e estornar.
router.get('/inventory/unvalued', listUnvaluedInventory);
router.get('/inventory/adjustments', listStockAdjustments);
router.post('/inventory/adjustments', createStockAdjustment);
router.get('/inventory/adjustments/:id', getStockAdjustment);
router.post('/inventory/adjustments/:id/retry', retryStockAdjustment);
router.post('/inventory/adjustments/:id/abort', abortStockAdjustment);
router.post('/inventory/adjustments/:id/reverse', reverseStockAdjustment);
// BE-INCR-FISCAL-OBLIGATION-PROFILE (nó X13, PR-1, BRIEF itens 6/8/9; F-XP-2/3 a) — perfil da EMPRESA por ano +
// signatários não-contador; segmentos estáticos, antes de /:unitId/periods.
router.get('/company-fiscal-profile/:ano/obligations', getCompanyObligations);
router.post('/company-fiscal-profile/:ano/copiar-de/:anoAnterior', copyCompanyFiscalProfile);
router.post('/company-fiscal-profile/:ano/ecf-transmitida', markEcfTransmitida); // PR-2 item 16
router.get('/company-fiscal-profile/:ano', getCompanyFiscalProfile);
router.put('/company-fiscal-profile/:ano', upsertCompanyFiscalProfile);
router.delete('/company-fiscal-profile/:ano', deleteCompanyFiscalProfile);
router.get('/company-signers', listCompanySigners);
router.post('/company-signers', createCompanySigner);
router.get('/company-signers/:id', getCompanySigner);
router.put('/company-signers/:id', updateCompanySigner);
router.delete('/company-signers/:id', deleteCompanySigner);
// BE-INCR-IRRF-DISTRIBUICAO PR-1 (itens 1–4): sócios da empresa.
router.get('/partners', listPartners);
router.post('/partners', createPartner);
router.get('/partners/:id', getPartner);
router.put('/partners/:id', updatePartner);
router.delete('/partners/:id', deletePartner);
// BE-INCR-RETENCOES-FONTE PR-1 (item 6): perfil de retenção por contraparte × natureza.
router.get('/withholding-profiles', listWithholdingProfiles);
router.post('/withholding-profiles', createWithholdingProfile);
router.get('/withholding-profiles/:id', getWithholdingProfile);
router.patch('/withholding-profiles/:id', updateWithholdingProfile);
router.delete('/withholding-profiles/:id', deleteWithholdingProfile);
// BE-INCR-RETENCOES-FONTE PR-2 (item 23; F-RET-18 a): leitura das retenções feitas (contrato da EFD-REINF). `summary` antes.
router.get('/withholdings/summary', getWithholdingSummary);
router.get('/withholdings', listWithholdings);
// BE-INCR-IRRF-DISTRIBUICAO PR-2 (itens 10–21): distribuição de lucros com IRRF. `preview` e `irrf` antes de `:id`.
router.post('/profit-distributions/preview', previewProfitDistribution);
router.get('/profit-distributions/irrf', getProfitDistributionIrrf);
router.post('/profit-distributions', createProfitDistribution);
router.get('/profit-distributions/:id', getProfitDistribution);
router.post('/profit-distributions/:id/lancamento', reconcileProfitDistribution);
router.post('/profit-distributions/:id/cancel', cancelProfitDistribution);
// BE-INCR-IRRF-DISTRIBUICAO PR-3 (itens 22–26): juros sobre o capital próprio — prévia (nada grava).
router.post('/jcp/preview', previewJcp);
// BE-INCR-IRRF-DISTRIBUICAO PR-4 (itens 27–31): confirmação, lançamento + e-Lalur, cancelamento e DARF 5706. `irrf` antes de `:id`.
router.post('/jcp', confirmJcp);
router.get('/jcp/irrf', getJcpIrrf);
router.get('/jcp/:id', getJcp);
router.post('/jcp/:id/lancamento', reconcileJcp);
router.post('/jcp/:id/cancel', cancelJcp);

// BE-INCR-FIXED-ASSETS (nó C8, Bloco A) — tabela de taxas de depreciação; segmento estático, antes
// de /:unitId/periods. /:id/hide antes de qualquer /:id genérico futuro (nenhum hoje neste recurso).
router.get('/depreciation-rates', listDepreciationRates);
router.post('/depreciation-rates', createDepreciationRate);
router.post('/depreciation-rates/:id/hide', hideDepreciationRate);

// BE-INCR-FIXED-ASSETS (nó C8, Bloco B) — classes de bem.
router.get('/fixed-asset-classes', listFixedAssetClasses);
router.post('/fixed-asset-classes', createFixedAssetClass);
router.patch('/fixed-asset-classes/:id', updateFixedAssetClass);
router.delete('/fixed-asset-classes/:id', deleteFixedAssetClass);

// BE-INCR-FIXED-ASSETS (nó C8, Blocos B+D) — ativos + comandos (ACC-016: activate/dispose, nunca PATCH status).
// Segmentos estáticos (item 12) ANTES de /fixed-assets/:id.
router.post('/fixed-assets/depreciation/run', runDepreciation);
router.post('/fixed-assets/reconcile', reconcileFixedAssets);
router.get('/fixed-assets', listFixedAssets);
router.get('/fixed-assets/:id', getFixedAsset);
router.post('/fixed-assets', createFixedAsset);
router.put('/fixed-assets/:id', updateFixedAsset);
router.delete('/fixed-assets/:id', deleteFixedAsset);
router.post('/fixed-assets/:id/activate', activateFixedAsset);
router.post('/fixed-assets/:id/dispose', disposeFixedAsset);

// IBS-CBS-2027 PR-2 (BRIEF item 13): apuração mensal de IBS/CBS. `/preview` estático antes de `/`.
router.post('/ibs-cbs-assessments/preview', previewIbsCbsAssessment);
router.post('/ibs-cbs-assessments', confirmIbsCbsAssessment);
router.get('/ibs-cbs-assessments', listIbsCbsAssessments);
router.post('/ibs-cbs-assessments/:id/provisao', reconcileIbsCbsProvisao); // item 12: reconcile (dono 21/10)
router.get('/ibs-cbs-assessments/:id/resumo', getIbsCbsResumo); // PR-5 item 22: saldo a recolher + vencimento
// IBS-CBS-2027 PR-3 (item 16; F-IBS-12 a — caminho ratificado): apropriação do crédito de IBS/CBS de uma nota (serviço de AP).
router.post('/payables/:id/ibs-cbs-credits/apropriar', apropriarCreditoIbsCbs);

// Accounting period management (INCR-1).
// NOTE: /:unitId/periods must come before /periods/:id routes to avoid param clash.
router.get('/:unitId/periods', listPeriods);
router.post('/:unitId/periods/seed-year', seedYear);
router.post('/periods/:id/open', openPeriod);
router.post('/periods/:id/soft-close', softClosePeriod);
router.post('/periods/:id/hard-close', hardClosePeriod);
router.post('/periods/:id/reopen', reopenPeriod);

export default router;
