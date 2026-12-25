import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { PolicyTarget } from '../models/AccountingPolicyVersion.model';
import type { ActiveAccountant } from '../models/AccountantAssignment.model';

/**
 * Authorization contract for the accounting posting engine. Gates the three
 * sensitive operations: managing the chart, posting/reversing entries, and reading
 * the ledger. The actor is identified by scope.actorUserId (the security boundary);
 * unitId is a user-owned sub-partition, never validated cross-tenant (Contract §2).
 */
export interface IAccountingPolicy {
  /** Can manage the chart of accounts (create/soft-delete accounts). */
  canManage(scope: AccountingScope): boolean;

  /** Can post or reverse journal entries. */
  canPost(scope: AccountingScope): boolean;

  /** Can read the ledger / trial balance. */
  canRead(scope: AccountingScope): boolean;

  /** Can open, close, or reopen accounting periods. */
  canClosePeriod(scope: AccountingScope): boolean;

  /** Can import statements and match/unmatch bank reconciliation (BE-INCR-7). */
  canReconcile(scope: AccountingScope): boolean;

  /** Can read the referential chart mapping + coverage diagnostic (BE-INCR-9). */
  canReadReferential(scope: AccountingScope): boolean;

  /** Can set/unset referential mappings (BE-INCR-9). */
  canManageReferential(scope: AccountingScope): boolean;

  /** Can create/pay/cancel Contas a Pagar (INCR-AP). */
  canManagePayable(scope: AccountingScope): boolean;

  /** Can list/read Contas a Pagar (INCR-AP). */
  canReadPayable(scope: AccountingScope): boolean;

  /** RETENCOES-FONTE PR-1 (item 6): cria/altera/apaga perfil de retenção — a mesma régua do `canManagePayable`. */
  canManageWithholdingProfile(scope: AccountingScope): boolean;

  /** RETENCOES-FONTE PR-1 (item 6): lista/lê perfil de retenção — a mesma régua do `canReadPayable`. */
  canReadWithholdingProfile(scope: AccountingScope): boolean;

  /** Can create/receive/cancel Contas a Receber (INCR-AR). */
  canManageReceivable(scope: AccountingScope): boolean;

  /** Can list/read Contas a Receber (INCR-AR). */
  canReadReceivable(scope: AccountingScope): boolean;

  /** Can create/archive dimension definitions and values (catalog management, INCR-DIM). */
  canManageDimension(scope: AccountingScope): boolean;

  /** Can read the dimension catalog and dimension-sliced reports (INCR-DIM). */
  canReadDimension(scope: AccountingScope): boolean;

  /** Can create/archive counterparties (supplier/customer catalog, INCR-COUNTERPARTY). */
  canManageCounterparty(scope: AccountingScope): boolean;

  /** Can list/read the counterparty catalog (INCR-COUNTERPARTY). */
  canReadCounterparty(scope: AccountingScope): boolean;

  /** Can register/update/archive the accountant contact catalog (BE-INCR-CONTADOR-DELIVERY). */
  canManageAccountingContact(scope: AccountingScope): boolean;

  /** Can list/read accountant contacts and delivery logs (BE-INCR-CONTADOR-DELIVERY). */
  canReadAccountingContact(scope: AccountingScope): boolean;

  /** Can receive/adjust/reverse perpetual inventory stock (INCR-INVENTORY). */
  canManageInventory(scope: AccountingScope): boolean;

  /** Can list/read the inventory subledger (INCR-INVENTORY). */
  canReadInventory(scope: AccountingScope): boolean;

  /**
   * Can author/submit/reject draft journal entries in the approval tower (maker actions,
   * ADR-INCR-APPROVAL). The dynamic SoD gate (approver ≠ creator) is enforced in the service,
   * not here — this is the coarse "is an authenticated actor" check until RBAC lands (F6, ⚫).
   */
  canManageEntryApproval(scope: AccountingScope): boolean;

  /** Can approve a submitted journal entry (checker action, ADR-INCR-APPROVAL). */
  canApproveEntry(scope: AccountingScope): boolean;

  /** Can create/update/archive e-Lalur/e-Lacs adjustments and Parte B accounts (BE-INCR-SPED-ECF-FASE3B item 11). */
  canManageLalur(scope: AccountingScope): boolean;

  /** Can list/read the e-Lalur/e-Lacs store; the ECF Real generator keeps `canRead` (BE-INCR-SPED-ECF-FASE3B). */
  canReadLalur(scope: AccountingScope): boolean;

  /**
   * BE-INCR-TAX-ASSESSMENT Fase A (nó X7, item 19) — confirmar/substituir/reconciliar a apuração de IRPJ/CSLL.
   * Mesmo predicado de `canManageLalur` até o GOV-CONTADOR trocá-lo.
   */
  canManageTaxAssessment(scope: AccountingScope): boolean;

  /** X7 item 19 — prévia e leitura da apuração; mesmo predicado de `canReadLalur`. */
  canReadTaxAssessment(scope: AccountingScope): boolean;

  /** Can trigger a re-scan of the reconcile pending-items table (BE-INCR-RECONCILE-PENDING, nó C7). */
  canManageReconcilePending(scope: AccountingScope): boolean;

  /** Can list/read the reconcile pending-items table (BE-INCR-RECONCILE-PENDING, nó C7). */
  canReadReconcilePending(scope: AccountingScope): boolean;

  /** BE-INCR-BANK-SETTLEMENT (nó F7, item 11): list/read = canRead ∧ canReconcile. NÃO reusa canManageReconcilePending (R9). */
  canReadBankSettlement(scope: AccountingScope): boolean;

  /** F7 item 11: confirm/reject/retry = canReconcile ∧ (canManagePayable | canManageReceivable) pelo tipo do título. */
  canManageBankSettlement(scope: AccountingScope, titleType: 'PAYABLE' | 'RECEIVABLE'): boolean;

  /** Configuração por escopo (AccountingScopeSettings, 2026-09-15) — quem fecha período configura contas. */
  canManageAccountingSettings(scope: AccountingScope): boolean;
  canReadAccountingSettings(scope: AccountingScope): boolean;

  /** BE-INCR-PAYMENT-PROVIDER PR-1 (P1-9): conta de pagamento — escrita = quem configura settings contábeis;
   *  leitura = quem lê settings (lacuna ratificada pelo dono, 03/10). */
  canManagePaymentAccounts(scope: AccountingScope): boolean;
  canReadPaymentAccounts(scope: AccountingScope): boolean;

  /** BE-INCR-NFE-COST-REGIME (nó X6, item 2): perfil fiscal — escrita = mesma régua de fechar período. */
  canReadFiscalProfile(scope: AccountingScope): boolean;
  canManageFiscalProfile(scope: AccountingScope): boolean;
  /** BE-INCR-DFE-ADN-EMISSOR PR-1 (item 6): upload/leitura/remoção do certificado fiscal — delega a canManageFiscalProfile. */
  canManageFiscalCertificate(scope: AccountingScope): boolean;
  /** X10a PR-7 (EMENDA-PSC E-5): delega a canManageFiscalProfile. */
  canManagePscCredential(scope: AccountingScope): boolean;
  /** X10a EMENDA-4 (AL-3, AL-4): código de pareamento e revogação do assinador local — delega a canManageFiscalProfile. */
  canManageDfeSigner(scope: AccountingScope): boolean;

  /**
   * BE-INCR-DFE (nó X10b, BRIEF item 5): perfil fiscal do serviço = régua do perfil fiscal; emissão/cancelamento
   * de documento fiscal = quem gerencia dados contábeis (efeito legal externo); leitura = canRead.
   */
  canManageServiceFiscalProfile(scope: AccountingScope): boolean;
  /** BE-INCR-NFCE (nó X10a, item 10): perfil fiscal do produto = régua do perfil fiscal. */
  canManageProductFiscalProfile(scope: AccountingScope): boolean;
  /** SIMPLES-PISO-ANEXO-XI bloco 1 (BRIEF item 1): benefício municipal de ISS = régua do perfil fiscal. */
  canManageIssBeneficioMunicipal(scope: AccountingScope): boolean;
  /** EFICIENCIA-FISCAL PR-1 (item 5): política de eficiência fiscal e custo de serviço — delega a canManageFiscalProfile. */
  canManageTaxOptimization(scope: AccountingScope): boolean;
  /** EFICIENCIA-FISCAL PR-1 (item 7; F-EF-3 a): contador ACTIVE decide; sem ele o dono; CRITERIO_CARGA só o contador. */
  canDecideTaxSuggestion(scope: AccountingScope, active: ActiveAccountant | null, practice: string): boolean;
  canReadFiscalDocument(scope: AccountingScope): boolean;
  /** EMENDA-1 BAL-58: numeração pendente e relatório de ISS — exige fiscal.read; emitir não basta. */
  canReadFiscalOperation(scope: AccountingScope): boolean;

  /** BE-INCR-FIXED-ASSETS (nó C8, item 11) — mesma régua de quem fecha período (padrão canManageFiscalProfile). */
  canManageFixedAssets(scope: AccountingScope): boolean;
  canEmitFiscalDocument(scope: AccountingScope): boolean;
  canCancelFiscalDocument(scope: AccountingScope): boolean;
  /** EMENDA-1 BAL-54: inutilizar numeração — nenhuma capacidade abre para funcionário. */
  canVoidFiscalNumber(scope: AccountingScope): boolean;

  /**
   * BE-INCR-REVIEW-LAYER (nó C11, F-C11-1 → a): o profissional é qualquer User do escopo que já
   * gerencia dado (`canManage`); identidade do atestado (nome + CRC) é DADO do sign-off, não de sessão.
   */
  canReviewAccounting(scope: AccountingScope): boolean;
  /**
   * BE-INCR-ACCOUNTANT-GOVERNANCE (F-GOV-3 a): com contador responsável ACTIVE, só ele (no livro do dono da
   * atribuição) assina/rejeita; sem ACTIVE, `owner === actor && canManage(scope)` — como antes (F-GOV-4 a).
   */
  canSignOffReview(scope: AccountingScope, active: ActiveAccountant | null): boolean;

  /**
   * BE-INCR-ACCOUNTANT-GOVERNANCE (nó GOV-CONTADOR, BRIEF item 4). Puros — nenhum lê o banco; a
   * atribuição ACTIVE é lida pelo service (preflight + releitura com `tx`) e passada aqui.
   */
  canManageAccountantAssignment(scope: AccountingScope): boolean;
  canRespondToAssignment(actorUserId: string, a: { accountantUserId: string }): boolean;
  /** F-GOV-10 (a): qualquer das duas partes encerra sozinha. */
  canEndAssignment(actorUserId: string, a: { userId: string; accountantUserId: string }): boolean;
  /**
   * F-GOV-3 a / F-GOV-4 a / F-GOV-11 a: com ACTIVE, só o contador ativo no livro do dono reabre; sem ACTIVE,
   * `owner === actor && canClosePeriod(scope)`. O `owner === actor` do fallback barra o ex-contador com escopo
   * delegado cuja atribuição foi encerrada entre o resolver e a tx.
   */
  canReopenPeriod(scope: AccountingScope, active: ActiveAccountant | null): boolean;

  /**
   * BE-INCR-ACCOUNTING-POLICY-VERSION (nó GOV-CONTADOR, BRIEF item 4). Puros; o corpo dos `canManage…` não muda (P-14).
   * Propor: o dono no próprio livro, com o `canManage…` do alvo. Decidir: só o contador ACTIVE do par (F-GOV-7 a+:
   * aprova ou rejeita, não propõe). Ler: o dono ou esse contador.
   */
  canProposePolicyVersion(scope: AccountingScope, target: PolicyTarget): boolean;
  canDecidePolicyVersion(scope: AccountingScope, active: ActiveAccountant | null): boolean;
  canReadPolicyVersions(scope: AccountingScope, active: ActiveAccountant | null): boolean;

  /**
   * Whether dynamic segregation of duties (approver ≠ creator/submitter) is ENFORCED for this
   * scope (ADR-INCR-APPROVAL F3, re-ratified fork-a-fork 2026-07-14). Today it is OFF while
   * `ownerUserId === actorUserId` (single-user reality): a lone operator gets a usable
   * Draft→submit→approve STAGING flow instead of a maker-checker that would block them from ever
   * approving their own draft. It hardens to real SoD automatically the moment membership makes a
   * delegate act on the owner's books (`ownerUserId !== actorUserId`). The staging machine stays
   * built; only this gate flips.
   */
  enforcesSegregationOfDuties(scope: AccountingScope): boolean;
}
