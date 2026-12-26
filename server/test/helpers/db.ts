/**
 * Database helpers for integration tests.
 *
 * All integration tests share one isolated SQLite file (test-integration.db, pointed at by
 * test/jest.setupEnv.ts). The integration Jest project runs --runInBand, so files never race on it.
 *  - pushTestSchema(): create the file fresh from schema.prisma via a cached template (call once, in beforeAll).
 *  - resetDb():        wipe all rows between tests (call in afterEach) — FK-safe order.
 *  - disconnectDb():   close the Prisma connection (call in afterAll).
 */
import path from 'path';
import fs from 'fs';
import prisma from '@/lib/prisma';
import { invalidateLegalParameterCache, storePublished } from '@/features/legalParameters/services/legalParameterCache';
import { LEGAL_PARAMS_SEEDS, SERVER_DIR, templateDb } from './templateDb';

const DB_FILE = path.join(SERVER_DIR, 'prisma', 'test-integration.db');

/** Empties any existing test DB and recreates the schema (copied from the template, see templateDb()). */
export function pushTestSchema(): void {
  const template = templateDb();
  for (const f of [DB_FILE, `${DB_FILE}-journal`, `${DB_FILE}-wal`, `${DB_FILE}-shm`]) {
    // Truncar, não apagar: no Windows o SQLite abre sem FILE_SHARE_DELETE e o engine do Prisma de uma suíte anterior
    // (mesmo processo jest, já desconectado) ainda segura o handle → unlink = EBUSY. Truncar é permitido e um arquivo
    // vazio é um SQLite vazio. -wal/-shm também: o app liga WAL (lib/prisma), e um WAL velho ao lado do arquivo novo
    // não pode sobrar.
    if (fs.existsSync(f)) fs.truncateSync(f, 0);
  }
  fs.copyFileSync(template, DB_FILE);
}

/**
 * Deletes every row, children before parents, so tests start from a clean slate.
 *
 * Covers the accounting module (AccountingPeriod … AccountingBinding in schema.prisma) in
 * addition to the original 11 tables — F-Q3 (pipeline S3): resetDb() used to leave all ~31
 * accounting tables untouched, so accounting state leaked between test files under
 * --runInBand. LIVE guard: resetDb.accounting.integration.test.ts (derived from schema.prisma).
 * The historical symptom was the local cleanup block ProvenanceAttachIdempotency.integration.test.ts
 * carried; it was REMOVED once this function covered those tables, so it is cited WITHOUT a line
 * range on purpose — a pointer at code that no longer exists is the dead-pointer class (8c30f7c8).
 * Order below is a hardcoded FK-safe topological sort (children before parents) derived from
 * schema.prisma; the two self-relations
 * (JournalEntry.reversedById, DimensionValue.parentId) are nulled out just before their table's
 * deleteMany() so a single-table self-referencing pair never trips SQLite's FK check mid-delete.
 */
export async function resetDb(): Promise<void> {
  // BE-INCR-RECUPERAR-SENHA — sem FK para users (email_messages, auth_throttles): o deleteMany do usuário não os alcança.
  await prisma.emailMessage.deleteMany();
  await prisma.authThrottle.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.llmCredential.deleteMany(); // BE-INCR-TEAMMATES PR-1 — folha, sem FK
  await prisma.documentAiUsage.deleteMany(); // BE-INCR-RAG-DOCUMENTOS RAG-PR-C
  await prisma.teammate.deleteMany(); // BE-INCR-TEAMMATES PR-2 — folha, sem FK
  await prisma.mcpServer.deleteMany(); // BE-INCR-TEAMMATES PR-2 (item 12 lê) — folha, sem FK
  // USUARIOS-DO-TENANT UT-1.1 — FK Restrict para users e entre si: filhos (papel do membro) antes dos pais.
  await prisma.tenantMemberRole.deleteMany();
  await prisma.tenantMembership.deleteMany();
  await prisma.tenantRole.deleteMany();
  await prisma.tenantInvite.deleteMany();
  // Accounting — leaf tables first (nothing else references them).
  await prisma.postingDimension.deleteMany();
  await prisma.reconciliationMatch.deleteMany();
  await prisma.documentAttachment.deleteMany();
  await prisma.journalEntrySource.deleteMany();
  await prisma.accountingDataExchangeRow.deleteMany();
  await prisma.accountingPeriodTransition.deleteMany();
  await prisma.payablePayment.deleteMany();
  // BE-INCR-PAYMENT-PROVIDER (nó F5) PR-2: collection_charges tem FK Restrict para receivables e payment_accounts — cai antes dos dois.
  await prisma.collectionCharge.deleteMany();
  await prisma.receivableReceipt.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.stockAdjustmentLine.deleteMany();
  await prisma.stockAdjustment.deleteMany();
  await prisma.referentialMapping.deleteMany();
  await prisma.auditEvent.deleteMany();
  await prisma.auditChainHead.deleteMany();
  await prisma.referentialAccount.deleteMany();
  await prisma.ptaxRate.deleteMany(); // BE-INCR-CRM-REPORT-BUILDER PR-1 — global, sem FK (folha)
  await prisma.crmReportDefinition.deleteMany(); // BE-INCR-CRM-REPORT-BUILDER PR-2 — folha (FK Cascade para User)
  await prisma.journalEntrySequence.deleteMany();
  await prisma.customerPackageBalance.deleteMany();
  await prisma.packageBalanceMovement.deleteMany();
  await prisma.packageValidityAcceptance.deleteMany(); // FE-INCR-PACOTE-VALIDADE: prova append-only, sem FK — folha pura
  await prisma.accountingBinding.deleteMany();
  await prisma.kitInstallation.deleteMany(); // BE-INCR-KIT-SETOR PR-2 — folha (nada a referencia)
  await prisma.roleAccountOverride.deleteMany(); // BE-INCR-KIT-SETOR PR-3 — FK RESTRICT para Account: cai antes de accounts
  await prisma.kitUpgradePending.deleteMany(); // BE-INCR-KIT-SETOR PR-4 — folha (nada a referencia)
  await prisma.kitUpgradeRun.deleteMany(); // BE-INCR-KIT-SETOR PR-4 — folha (as pendências guardam só o runId)
  await prisma.reconcilePendingItem.deleteMany();
  // BE-INCR-FIXED-ASSETS (nó C8): nada referencia FixedAsset por FK — folha pura; cai antes de
  // fixedAssetClass/depreciationRate (que ele referencia) e de journalEntry/sourceDocument/payable.
  await prisma.fixedAsset.deleteMany();
  // BE-INCR-BANK-SETTLEMENT (nó F7): item cascade da linha do extrato; settings tem FK RESTRICT para
  // `accounts` — os dois caem ANTES de accounts/statements ou o deleteMany deles falha por violação.
  await prisma.bankSettlementChargePart.deleteMany(); // emenda 3.3 (E5): FK RESTRICT para o item — cai antes dele
  await prisma.bankSettlementWithholdingPart.deleteMany(); // RETENCOES-FONTE item 26: idem
  await prisma.bankSettlementItem.deleteMany();
  await prisma.accountingScopeSettings.deleteMany();
  // BE-INCR-NFE-COST-REGIME (nó X6): perfil fiscal tem FK RESTRICT para as duas contas 'a recuperar' — antes de accounts.
  await prisma.fiscalProfile.deleteMany();
  // BE-INCR-DFE (nó X10b, PR-1): attempt tem FK Cascade ao documento — cai antes; sequence e perfil de serviço são folhas.
  await prisma.fiscalDocumentPendingAttachment.deleteMany(); // BE-INCR-DFE-ANEXO-PENDENTE (BRIEF item 12)
  await prisma.fiscalDocumentAttempt.deleteMany();
  await prisma.fiscalDocument.deleteMany();
  await prisma.fiscalDocumentSequence.deleteMany();
  await prisma.fiscalNumberVoid.deleteMany(); // BE-INCR-NFCE PR-4
  await prisma.nfceContingenciaOrfa.deleteMany(); // X10a PR-9 — sem FK
  await prisma.nfceContingencia.deleteMany(); // X10a PR-9 — sem FK
  await prisma.serviceFiscalProfile.deleteMany();
  await prisma.brProductFiscalProfile.deleteMany(); // EN-21 — filho do perfil do produto
  await prisma.productFiscalProfile.deleteMany(); // BE-INCR-NFCE item 10
  await prisma.issBeneficioMunicipal.deleteMany(); // SIMPLES-PISO-ANEXO-XI bloco 1
  // EFICIENCIA-FISCAL PR-1: folhas sem FK.
  await prisma.taxOptimizationSuggestion.deleteMany();
  await prisma.serviceCostEvidence.deleteMany();
  await prisma.taxOptimizationPolicy.deleteMany();
  // ITEM-DESTINATION PR-2: default de destinação por produto — folha (só FK Cascade para User).
  await prisma.productDestinationDefault.deleteMany();
  // C6b PR-3: o item do pacote tem FK RESTRICT para o log de entrega E para o job de
  // data-exchange — cai ANTES dos dois (e antes do accountingDeliveryLog.deleteMany() abaixo).
  await prisma.accountingDeliveryItem.deleteMany();
  // BE-INCR-CONTADOR-DELIVERY: o log de entrega tem FK RESTRICT para o job de data-exchange E
  // para o contato — tem de cair ANTES dos dois, ou o deleteMany deles falha por violação.
  await prisma.accountingDeliveryLog.deleteMany();
  // BE-INCR-REVIEW-LAYER (C11): achado antes da revisão (FK Restrict), revisão antes do job e do User.
  await prisma.accountingReviewFinding.deleteMany();
  await prisma.accountingReview.deleteMany();

  // ECF Fase 3C (EMENDA 3ª): filhos value-object e saldos caem antes dos pais — processos (FK Restrict para
  // ajuste E movimento), links M312 (Restrict para ajuste e JournalEntry), saldos (Cascade do fechamento, mas
  // Restrict para a conta), depois movimentos (Restrict para a conta) e fechamentos.
  await prisma.lalurProcess.deleteMany();
  await prisma.lalurEntryJournalEntry.deleteMany();
  // C8 emenda 3.2 (F-EM-14 → a): links M305 1:N — Restrict para o ajuste e para a conta da Parte B.
  await prisma.lalurEntryParteBLink.deleteMany();
  await prisma.lalurParteBBalance.deleteMany();
  await prisma.lalurParteBClosing.deleteMany();
  await prisma.lalurParteBMovement.deleteMany();
  // BE-INCR-SPED-ECF-FASE3B: ajuste (FK Restrict para a conta da Parte B + FK para Account) cai antes de ambos.
  await prisma.lalurEntry.deleteMany();
  await prisma.lalurParteBAccount.deleteMany();

  // Accounting — now safe: their own children are gone.
  await prisma.posting.deleteMany();
  await prisma.bankStatementLine.deleteMany();
  await prisma.dimensionValue.updateMany({ data: { parentId: null } }); // break self-relation
  await prisma.dimensionValue.deleteMany();
  await prisma.accountingDataExchangeJob.deleteMany();
  await prisma.sourceDocument.deleteMany();
  await prisma.accountingPeriod.deleteMany();
  await prisma.payable.deleteMany();
  await prisma.receivable.deleteMany();
  await prisma.inventoryItem.deleteMany();

  // Accounting — one more layer up.
  await prisma.journalEntry.updateMany({ data: { reversedById: null } }); // break self-relation
  await prisma.journalEntry.deleteMany();
  await prisma.bankStatement.deleteMany();
  await prisma.dimensionDefinition.deleteMany();
  await prisma.taxWithholding.deleteMany(); // RETENCOES-FONTE PR-2
  await prisma.withholdingProfile.deleteMany(); // RETENCOES-FONTE PR-1 (antes das contrapartes: FK Restrict)
  await prisma.counterparty.deleteMany();
  await prisma.accountingPolicyVersion.deleteMany(); // GOV-CONTADOR política versionada — antes do accountantAssignment (FK Restrict)
  await prisma.accountantAssignment.deleteMany(); // GOV-CONTADOR — antes do accountingContact e do user (FK Restrict)
  // BE-INCR-FISCAL-OBLIGATION-PROFILE (nó X13): o perfil da empresa tem FK RESTRICT para o contador e para o
  // signatário — cai ANTES dos dois; o signatário cai antes do User.
  await prisma.companyFiscalProfile.deleteMany();
  await prisma.companySigner.deleteMany();
  await prisma.profitDistributionEvent.deleteMany(); // IRRF-DISTRIBUICAO PR-2 (antes de partners: FK Restrict)
  await prisma.interestOnEquityAllocation.deleteMany(); // IRRF-DISTRIBUICAO PR-4 (antes do cálculo e dos partners: FK Restrict)
  await prisma.interestOnEquityCalculation.deleteMany(); // IRRF-DISTRIBUICAO PR-4
  // BE-INCR-DP-F0-F1 PR-4 — antes de partners (o trabalhador aponta para o sócio com Restrict) e dos cadastros do PR-3
  // (a versão aponta para lotação, cargo, jornada e sindicato com Restrict): versão → vínculo → trabalhador.
  // BE-INCR-DP-F0-F1 PR-6 — afastamento e implantação de férias apontam para o vínculo com Restrict: antes dele.
  await prisma.dpAfastamento.deleteMany();
  await prisma.dpFeriasImplantacao.deleteMany();
  // BE-INCR-DP-F2 PR-1 (item 22) — lançamento e outra remuneração apontam para o vínculo, o dependente para o
  // trabalhador, todos com Restrict: antes deles.
  await prisma.dpLancamento.deleteMany();
  await prisma.dpOutraRemuneracao.deleteMany();
  await prisma.dpDependente.deleteMany();
  await prisma.dpVinculoVersao.deleteMany();
  await prisma.dpVinculo.deleteMany();
  await prisma.dpTrabalhador.deleteMany();
  await prisma.partner.deleteMany(); // IRRF-DISTRIBUICAO PR-1
  await prisma.dpModuloAtivacao.deleteMany(); // BE-INCR-DP-F0-F1 PR-1 — folha (só FK para User)
  // BE-INCR-DP-F0-F1 PR-3 — filhos antes dos pais (FK Restrict: parâmetro → convenção → sindicato).
  await prisma.dpRepisCertificado.deleteMany(); // BE-INCR-DP-CONVENCAO PR-1 (→ convenção, Restrict)
  await prisma.dpEstabelecimentoConvencao.deleteMany();
  await prisma.dpConvencaoParametro.deleteMany();
  await prisma.dpConvencaoColetiva.deleteMany();
  await prisma.dpSindicato.deleteMany();
  await prisma.dpJornada.deleteMany();
  await prisma.dpCargo.deleteMany();
  await prisma.dpLotacao.deleteMany();
  await prisma.accountingContact.deleteMany(); // depois do accountingDeliveryLog (FK Restrict)

  // BE-INCR-FIXED-ASSETS (nó C8): fixedAssetClass tem FK Restrict para account — cai antes dele;
  // depreciationRate não referencia account, mas cai junto por proximidade temática.
  await prisma.fixedAssetClass.deleteMany();
  await prisma.depreciationRate.deleteMany();
  // BE-INCR-PAYMENT-PROVIDER (nó F5) PR-1: payment_accounts tem FK Restrict para account — cai antes dele.
  await prisma.paymentAccount.deleteMany();
  // BE-INCR-DFE-ADN-EMISSOR PR-1 (nó X10i): fiscal_certificates não tem FK — sem ordem.
  await prisma.fiscalCertificate.deleteMany();
  // X10a PR-7 (EMENDA-PSC): credencial do PSC por unidade, autorização pendente e cadastro dos PSCs.
  await prisma.pscAuthorization.deleteMany();
  await prisma.pscCredential.deleteMany();
  await prisma.pscProvider.deleteMany();
  // X10a EMENDA-4 AL-PR-2: o vínculo referencia o dispositivo (FK Restrict) — cai antes dele.
  await prisma.dfeSignerDeviceUnit.deleteMany();
  await prisma.dfeSignerDevice.deleteMany();
  await prisma.dfeSignerPairingCode.deleteMany();
  await prisma.nfceCsc.deleteMany(); // X10a PR-8: CSC da NFC-e por unidade
  // BE-INCR-MIT-EXPORT PR-2 (nó X9): mit_exports só referencia User (Cascade) — sem ordem de FK.
  await prisma.mitExport.deleteMany();
  // BE-INCR-EFD-REINF PR-1: reinf_batches só referencia User (Cascade) — sem ordem de FK.
  await prisma.reinfBatch.deleteMany();
  // BE-INCR-SIMPLES-NACIONAL PR-2 (nó X14): só referenciam User (Cascade) — sem ordem de FK.
  await prisma.simplesHistoricoMensal.deleteMany();
  await prisma.simplesSegregacaoManual.deleteMany();
  await prisma.salaoParceriaContrato.deleteMany();
  await prisma.receitaFiscalLinha.deleteMany();
  await prisma.receitaFiscalRecebimento.deleteMany(); // X14-CAIXA PR-1
  await prisma.simplesCreditoIncobravel.deleteMany(); // X14-CAIXA PR-3
  await prisma.simplesApuracao.deleteMany(); // X14 PR-3
  await prisma.taxObligationOccurrence.deleteMany(); // CICLO-FISCAL PR-0 — folha (FK Cascade para User)
  await prisma.simplesDeclaracaoAnual.deleteMany(); // X14 PR-4
  // BE-INCR-TAX-ASSESSMENT Fase A PR-2 (nó X7): tax_assessments só referencia User (Cascade) — sem ordem de FK.
  await prisma.taxAssessment.deleteMany();
  await prisma.consumptionTaxAssessment.deleteMany(); // IBS-CBS-2027 PR-2 (item 8)
  await prisma.legalParameterRecalcJob.deleteMany(); // BE-INCR-LEGAL-PARAMS PR-4 (item 14): a fila do recálculo
  // BE-INCR-LEGAL-PARAMS PR-1: sem FK — volta ao estado da migração (linhas criadas/revogadas pelo teste somem).
  // PR-2: 529 INSERTs um a um por teste estouravam o hook de 5 s. Linha semeada só muda de STATUS (emenda §9 L-6),
  // então basta apagar as que o teste criou e devolver as semeadas a PUBLISHED; ids fixos = a semente.
  await prisma.legalParameter.deleteMany({ where: { id: { notIn: legalParamsSeedIds() } } });
  // IBS-CBS-2027 PR-2: a semente também tem linha DRAFT (CBS 2027 sem valor) — volta ao status semeado, não a PUBLISHED.
  await prisma.legalParameter.updateMany({ where: { status: { not: 'PUBLISHED' }, id: { notIn: legalParamsDraftSeedIds() } }, data: { status: 'PUBLISHED', revokedById: null, revokedAt: null } });
  await prisma.legalParameter.updateMany({ where: { id: { in: legalParamsDraftSeedIds() } }, data: { status: 'DRAFT', revokedById: null, revokedAt: null } });
  if ((await prisma.legalParameter.count()) !== legalParamsSeedIds().length) {
    for (const stmt of legalParamsSeedStatements()) await prisma.$executeRawUnsafe(stmt); // banco sem a semente: reaplica
  }
  // PR-2 (L-8): reaquece o cache com o banco recém-semeado — o DTO estático o lê de forma síncrona.
  invalidateLegalParameterCache();
  const publicadas = await prisma.legalParameter.findMany({ where: { status: 'PUBLISHED' } });
  for (const t of new Set(publicadas.map((l) => l.tabela))) storePublished(t, publicadas.filter((l) => l.tabela === t));

  // Accounting — root of the module's FK tree (only User still references it).
  await prisma.account.deleteMany();

  await prisma.jobWatermark.deleteMany();
  // BE-INCR-DT-VERSION-LEDGER item 9: ledger antes das linhas/tabelas (o cascade faria, mas a ordem fica explícita).
  await prisma.dynamicTableRowVersion.deleteMany();
  await prisma.dynamicTableSchemaVersion.deleteMany();
  await prisma.dynamicTableData.deleteMany();
  await prisma.dynamicTable.deleteMany();
  await prisma.dashboardLayout.deleteMany();
  await prisma.chatMessage.deleteMany();
  await prisma.chatInstance.deleteMany();
  await prisma.chunk.deleteMany();
  await prisma.document.deleteMany();
  await prisma.actionProposal.deleteMany();
  await prisma.knowledgeGraph.deleteMany();
  // BE-INCR-SEGUNDO-FATOR-LOGIN PR-1b: folhas do User (cairiam em cascata), citadas para a guarda derivada do schema.
  await prisma.userRecoveryPhoneHistory.deleteMany();
  await prisma.userRecoveryContact.deleteMany();
  await prisma.userTrustedDevice.deleteMany(); // PR-6 — folha do User
  await prisma.emailMessage.deleteMany(); // BE-INCR-RECUPERAR-SENHA PR-1 — sem FK para users
  await prisma.userSecondFactor.deleteMany(); // BE-INCR-SEGUNDO-FATOR-LOGIN PR-2 — folha do User
  await prisma.secondFactorResetRequest.deleteMany(); // PR-8 — folha do User
  await prisma.passwordReleaseRequest.deleteMany(); // BE-INCR-RECUPERAR-SENHA PR-6 — folha do User
  await prisma.user.deleteMany();
}

let seedIds: string[] | undefined;
function legalParamsSeedIds(): string[] {
  return (seedIds ??= legalParamsSeedStatements().map((l) => /VALUES \('([^']+)'/.exec(l)![1]));
}

let draftSeedIds: string[] | undefined;
function legalParamsDraftSeedIds(): string[] {
  return (draftSeedIds ??= legalParamsSeedStatements()
    .filter((l) => l.includes(", 'DRAFT', "))
    .map((l) => /VALUES \('([^']+)'/.exec(l)![1]));
}

function legalParamsSeedStatements(): string[] {
  return LEGAL_PARAMS_SEEDS.flatMap((f) => fs.readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => l.startsWith('INSERT')));
}

export async function disconnectDb(): Promise<void> {
  await prisma.$disconnect();
}
