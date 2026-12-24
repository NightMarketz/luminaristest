/**
 * BankSettlementService — baixa bancária (F7). FIRST-CLASS PRISMA.
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: baixa via PayableService.registerPayment / ReceivableService.registerReceipt (2 commits deles) + recibos de split IBS/CBS pelo mesmo ReceivableService.registerReceipt (IBS-CBS-2027 PR-4, item 19c: D IBS|CBS a recolher / C cliente, um por tributo) + baixas da retenção sofrida no mesmo ReceivableService.registerReceipt (RETENCOES-FONTE item 26: D retenções a conciliar / C cliente, uma por tributo) + postEntry(sourceType='bank.charge', sourceId=itemId) do encargo + postEntry(sourceType='provider.fee', sourceId=itemId) da tarifa do provedor (F5 PR-3, P3-8); gate de período dentro da tx
 *              teste: controllers/__tests__/bankSettlementController.integration.test.ts — "confirm exato (item 6/7)", "confirm com encargo (L3 …)", "linha em período FECHADO…" (integração, via HTTP; sem teste unitário de serviço — predicado puro em models/__tests__/bankSettlementCandidacy.test.ts)
 *              teste: controllers/__tests__/bankSettlementSplit.integration.test.ts — "item 19c: split quita o título — D IBS a recolher / D CBS a recolher / C cliente, nunca tarifa"
 *              teste: controllers/__tests__/bankSettlementWithholding.integration.test.ts — "item 26: a falta da linha é o imposto retido e o título fecha"
 *   commit 2 — subrazão: settlementId/chargeEntryId gravados no item a cada etapa + CONFIRMING → CONFIRMED com auditoria, runTransaction próprio
 *              teste: controllers/__tests__/bankSettlementController.integration.test.ts — "confirm exato (item 6/7)" (CONFIRMED + settlementId + evento na trilha)
 *   reconcile — retry(): FAILED (ou CONFIRMING preso além da janela) → CONFIRMING; etapas já feitas são puladas pelos ids gravados
 *              teste: controllers/__tests__/bankSettlementController.integration.test.ts — "retry (item 9)", "review F5" (CONFIRMING preso), "review F6" (settlement_orphan_suspected)
 *   fora da tx — conciliação ReconciliationService.manualMatch (etapa MATCH); falha grava FAILED + failedStep
 *              teste: controllers/__tests__/bankSettlementController.integration.test.ts — "confirm exato (item 6/7)" (linha MATCHED); FAILED+failedStep por falha injetada em "retry (item 9)"
 */
import type { Prisma } from 'generated/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import { logger } from '../../../lib/logger';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IBankSettlementRepository, BankSettlementItemWithLine } from '../repositories/IBankSettlementRepository';
import type { IReconciliationRepository } from '../repositories/IReconciliationRepository';
import type { IPostingRepository } from '../repositories/IPostingRepository';
import type { IPayableRepository } from '../repositories/IPayableRepository';
import type { IReceivableRepository } from '../repositories/IReceivableRepository';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IAccountingPeriodRepository } from '../repositories/IAccountingPeriodRepository';
import type { AuditService } from '../../platform/public/audit';
import type { ReconciliationService } from './ReconciliationService';
import type { PayableService } from './PayableService';
import type { ReceivableService } from './ReceivableService';
import type { PostingService } from './PostingService';
import { centsFromDb } from '../../platform/public/money';
import { dateOnlyFromDayNumber, toUtcDayNumber } from '../../platform/public/dates';
import { resolvePaymentMethodAccount, TITULO_EM_CANCELAMENTO_CODE, WITHHOLDING_KIND } from '../models/Payable.model';
import { PROVIDER_BALANCE_METHOD } from '../models/Receivable.model';
import { TERMINAL_CHARGE_STATUSES, type CollectionChargeStatus } from '../models/CollectionCharge.model';
import { mpReleaseFeeCents } from '../../../lib/mpReleaseReport';
import type { BankStatementLine } from 'generated/prisma';
import type { IPaymentAccountRepository } from '../repositories/IPaymentAccountRepository';
import type { ICollectionChargeRepository } from '../repositories/ICollectionChargeRepository';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import { IBS_CBS_ANTES_DE_2027 } from '../dtos/IbsCbsAssessmentDto';
import { antesDoInicioDaApuracaoIbsCbs } from '../models/ibsCbsParams';
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import { IBS_CBS_SIMPLES_MEI } from './IbsCbsAssessmentService';
import {
  BANK_CHARGE_SOURCE_TYPE,
  MP_RELEASE_PAYMENT_DESCRIPTION,
  PROVIDER_FEE_SOURCE_TYPE,
  TERMINAL_CHARGE_WARNING,
  type CandidacyResult,
  type CandidateTitle,
  BANK_SETTLEMENT_CONFIRMED,
  BANK_SETTLEMENT_FAILED,
  BANK_SETTLEMENT_REJECTED,
  BANK_SETTLEMENT_SCANNED,
  BANK_SETTLEMENT_CONFIRMING_STALE_MS,
  pickCandidate,
  competenciaPadraoDoSplit,
  diferencaDoSplit,
  SPLIT_ACCOUNT_NOT_CONFIGURED,
  SPLIT_IBS_CBS_KIND,
  SPLIT_IBS_CBS_METHOD,
  SPLIT_MISMATCH,
  SPLIT_NOT_ALLOWED_PAYABLE,
  diferencaDaRetencao,
  WITHHOLDING_MISMATCH,
  WITHHOLDING_NOT_ALLOWED_PAYABLE,
  WITHHOLDING_WITH_SPLIT,
  type BankSettlementStep,
  type BankSettlementTitleType,
} from '../models/BankSettlement.model';
import type {
  BankSettlementSplitInput,
  ConfirmBankSettlementInput,
  ListBankSettlementsQueryInput,
  RejectBankSettlementInput,
  ScanBankSettlementsInput,
} from '../dtos/BankSettlementDto';
import type { SufferedWithholdingInput } from '../dtos/ReceivableDto';

export interface ScanSummary {
  created: number;
  skippedExisting: number;
  ambiguous: number;
  none: number;
  stale: number;
}

/** Resultado do passo novo (P3-6/P3-7): o genérico + tarifa e aviso G7. */
type ProviderCandidacy = CandidacyResult & { feeCents?: number; reason?: string | null };

export interface BankSettlementItemView {
  id: string;
  origin: string;
  status: string;
  titleType: string;
  titleId: string;
  proposedCents: number;
  chargeCents: number;
  /** F-TAR-1 (D-2026-10-10-FE-F7-TARIFA-FORKS): tarifa do provedor (GROSS − NET); 0 = item bancário. */
  feeCents: number;
  line: { id: string; date: string; amountCents: number; description: string; externalRef: string | null };
  title: { openCents: number; dueDate: string; counterpartyName: string; status: string } | null;
  settlementId: string | null;
  chargeEntryId: string | null;
  /** F-TAR-1: journal_entries.id do `provider.fee` (etapa FEE); null até a etapa rodar. */
  feeEntryId: string | null;
  reason: string | null;
  failedStep: string | null;
  confirmedAt: string | null;
  /** IBS-CBS-2027 PR-4 (item 19d): split informado no confirm; null = item sem split. */
  split: { ibsCents: number; cbsCents: number; competencia: string | null; ibsReceiptId: string | null; cbsReceiptId: string | null } | null;
  /** RETENCOES-FONTE item 26: o que o cliente reteve, por tributo, informado no confirm; vazio = baixa sem retenção. */
  withholdings: SufferedWithholdingInput[];
}

/** Split resolvido no pré-cheque (item 19a): valores, competência e contas a recolher do perfil fiscal. */
interface SplitCtx {
  ibsCents: number;
  cbsCents: number;
  competencia: string;
  ibsAccountId: string | null;
  cbsAccountId: string | null;
}

/** O que o humano informa no 1º confirm sobre a falta da linha; o retry relê do item. */
type FaltaInformada = Pick<ConfirmBankSettlementInput, 'split' | 'withholdings'>;

const partesDoItem = (item: BankSettlementItemWithLine): SufferedWithholdingInput[] =>
  item.withholdingParts.map((p) => ({ tributo: p.tributo as SufferedWithholdingInput['tributo'], amountCents: centsFromDb(p.cents), documento: p.documento }));

const toDateOnly = (d: Date): string => dateOnlyFromDayNumber(toUtcDayNumber(d));

/**
 * BE-INCR-BANK-SETTLEMENT (nó F7). O item PROPÕE; só `confirm` humano produz efeito (resposta 20).
 * Encargo = |linha| − saldo, lançado à parte como `bank.charge` (resposta 22, F-F7-2 a). Tabela irmã de
 * `reconcile_pending_items` (R9): nenhum uso de `ReconcilePendingService`/`canManageReconcilePending`.
 *
 * `confirm` (F-F7-4 a): CAS `PENDING → CONFIRMING` fecha a corrida; pré-cheque autoritativo em leitura
 * transacional ANTES de qualquer efeito (classe `efeito-irreversivel-antes-do-gate-autoritativo`); depois
 * etapas idempotentes com estado gravado no item — (i) baixa pelo AP/AR (protocolo claim→book→finalize
 * deles, NÃO reaberto), (ii) encargo, (iii) `manualMatch` dos legs de banco, (iv) `CONFIRMED`. Falha em
 * (ii)/(iii) → `FAILED` com os ids das etapas feitas preservados; `retry` retoma do primeiro passo sem id.
 */
export class BankSettlementService {
  constructor(
    private readonly repo: IBankSettlementRepository,
    private readonly reconciliationRepo: IReconciliationRepository,
    private readonly postingRepo: IPostingRepository,
    private readonly payableRepo: IPayableRepository,
    private readonly receivableRepo: IReceivableRepository,
    private readonly accountRepo: IAccountRepository,
    private readonly periodRepo: IAccountingPeriodRepository,
    private readonly policy: IAccountingPolicy,
    private readonly reconciliation: ReconciliationService,
    private readonly payables: PayableService,
    private readonly receivables: ReceivableService,
    private readonly posting: PostingService,
    private readonly auditService: AuditService,
    // F5 PR-3 (P3-6/P3-9): leituras da conta de provedor e da cobrança — o F5 continua dono da escrita.
    private readonly paymentAccountRepo: Pick<IPaymentAccountRepository, 'findById'>,
    private readonly collectionChargeRepo: Pick<ICollectionChargeRepository, 'findForReleaseLine'>,
    // IBS-CBS-2027 PR-4 (item 19a): regime da competência do split e contas de IBS/CBS a recolher (as mesmas do item 12).
    private readonly companyProfileRepo: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findByScope'>,
    // Onda 3.2 (fatia 3): o início da apuração de IBS/CBS é linha (`OBRIGACAO_REGIME/IBS_CBS_APURACAO`), não `2027-01` no DTO.
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
  ) {}

  // ── Scan (itens 2, 3, 10) ─────────────────────────────────────────────────────────────────────

  async scan(scope: AccountingScope, input: ScanBankSettlementsInput): Promise<ScanSummary> {
    if (!this.policy.canReadBankSettlement(scope)) {
      throw new ForbiddenError('Você não tem permissão para varrer baixas bancárias.');
    }
    const statement = await this.reconciliationRepo.findStatementById(scope, input.statementId);
    if (!statement || statement.deletedAt) throw new NotFoundError('Extrato não encontrado.');

    const summary: ScanSummary = { created: 0, skippedExisting: 0, ambiguous: 0, none: 0, stale: 0 };
    const [payables, receivables] = await Promise.all([
      this.repo.findSettleableTitles(scope, 'PAYABLE'),
      this.repo.findSettleableTitles(scope, 'RECEIVABLE'),
    ]);
    const settleableIds = new Set([...payables, ...receivables].map((t) => `${t.titleType}:${t.id}`));

    // Item 10 — stale: PENDING cuja linha saiu de UNMATCHED ou cujo título deixou de ser liquidável.
    const pending = await this.repo.findPendingByStatement(scope, input.statementId);
    const openById = new Map([...payables, ...receivables].map((t) => [`${t.titleType}:${t.id}`, t.openCents]));
    for (const item of pending) {
      const line = await this.reconciliationRepo.findLineById(scope, item.statementLineId);
      const lineGone = !line || line.status !== 'UNMATCHED';
      const titleGone = !settleableIds.has(`${item.titleType}:${item.titleId}`);
      // Review #326 F2/F7: saldo que MUDOU (parcial cancelada/nova) invalida proposto/encargo — o item
      // vira STALE e o loop abaixo o renasce com os valores re-avaliados (mesmo scan).
      const open = openById.get(`${item.titleType}:${item.titleId}`) ?? 0;
      // P3-7: item com tarifa usa o BRUTO (|linha líquida| + tarifa) no shortfall e no stale.
      const abs = line ? Math.abs(centsFromDb(line.amountCents)) + centsFromDb(item.feeCents) : 0;
      const balanceDrift = !lineGone && !titleGone && (Math.min(abs, open) !== centsFromDb(item.proposedCents) || Math.max(0, abs - open) !== centsFromDb(item.chargeCents));
      if (lineGone || titleGone || balanceDrift) {
        await this.repo.update(scope, item.id, {
          status: 'STALE',
          reason: lineGone ? 'line_not_unmatched' : titleGone ? 'title_not_open' : 'title_balance_changed',
        });
        summary.stale += 1;
      }
    }

    const lines = await this.reconciliationRepo.findLinesByStatement(scope, input.statementId, 'UNMATCHED');
    for (const line of lines) {
      const amountCents = centsFromDb(line.amountCents);
      const titleType: BankSettlementTitleType = amountCents < 0 ? 'PAYABLE' : 'RECEIVABLE';
      // P3-6 / F-PPB-5 (a): extrato de PaymentAccount (G1) — só o passo novo propõe; o pickCandidate genérico NÃO roda.
      const result: ProviderCandidacy = statement.paymentAccountId
        ? await this.pickProviderCandidate(scope, statement.paymentAccountId, line, receivables)
        : pickCandidate({ amountCents, date: line.date, externalRef: line.externalRef }, titleType === 'PAYABLE' ? payables : receivables);
      if (result.outcome === 'none') {
        summary.none += 1;
        continue;
      }
      if (result.outcome === 'ambiguous') {
        summary.ambiguous += 1;
        continue;
      }
      const title = result.title!;
      // Idempotência (item 2): item vivo (PENDING/CONFIRMING/CONFIRMED/FAILED) na linha → não gera outro;
      // REJECTED só bloqueia o MESMO título.
      const existing = await this.repo.findByLine(scope, line.id);
      const blocking = existing.find(
        (e) => (e.status !== 'REJECTED' && e.status !== 'STALE') || (e.status === 'REJECTED' && e.titleType === title.titleType && e.titleId === title.id),
      );
      if (blocking) {
        summary.skippedExisting += 1;
        continue;
      }
      const stale = existing.find((e) => e.status === 'STALE' && e.titleType === title.titleType && e.titleId === title.id);
      if (stale) {
        // Mesmo (linha, título) já existe como STALE — a @@unique impede 2ª linha; volta a PENDING com os valores re-avaliados.
        await this.repo.update(scope, stale.id, {
          status: 'PENDING',
          reason: result.reason ?? null,
          proposedCents: result.proposedCents!,
          chargeCents: result.chargeCents!,
          feeCents: result.feeCents ?? 0,
        });
        summary.created += 1;
        continue;
      }
      await this.repo.create(scope, {
        origin: 'STATEMENT_LINE',
        statementLineId: line.id,
        titleType: title.titleType,
        titleId: title.id,
        proposedCents: result.proposedCents!,
        chargeCents: result.chargeCents!,
        feeCents: result.feeCents ?? 0,
        reason: result.reason ?? null,
      });
      summary.created += 1;
    }

    await this.repo.runTransaction(async (tx) => {
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: BANK_SETTLEMENT_SCANNED,
        targetType: 'bank_statement',
        targetId: input.statementId,
        payload: {
          statementId: input.statementId,
          created: String(summary.created),
          skippedExisting: String(summary.skippedExisting),
          ambiguous: String(summary.ambiguous),
          none: String(summary.none),
          stale: String(summary.stale),
        },
      });
    });
    return summary;
  }

  /**
   * P3-6 (F-PPB-1 c / F-PPB-5 a) + P3-7 (F-PP-6 b) — passo novo do scan em extrato de PaymentAccount. Linha
   * `DESCRIPTION = payment` cujo `externalRef` (EXTERNAL_REFERENCE) é o `id` de uma CollectionCharge do escopo com
   * `paymentAccountId` = conta do extrato; senão `SOURCE_ID = providerPaymentRef`. Título EXATO da cobrança, sem janela
   * e sem valor aproximado (F-PP-5 a). Valores sobre o BRUTO: `proposed = min(gross, saldo)`, `charge = max(0, gross −
   * saldo)`, `fee = GROSS − NET`; linha cujo `NET ≠ GROSS + Σ deduções` (G3) não vira candidata (`ambiguous`).
   * A ordem das duas chaves é reconferida contra o CSV da sonda (§6.2) antes do merge.
   * G7 (dono 2026-10-10): cobrança terminal casa e vira proposta COM aviso; a confirmação é sempre humana.
   */
  private async pickProviderCandidate(
    scope: AccountingScope,
    paymentAccountId: string,
    line: BankStatementLine,
    receivables: CandidateTitle[],
  ): Promise<ProviderCandidacy> {
    if (line.description !== MP_RELEASE_PAYMENT_DESCRIPTION || centsFromDb(line.amountCents) <= 0) return { outcome: 'none' };
    let raw: Record<string, string>;
    try {
      raw = JSON.parse(line.rawJson) as Record<string, string>;
    } catch {
      return { outcome: 'none' };
    }
    let charge = line.externalRef
      ? await this.collectionChargeRepo.findForReleaseLine(scope, paymentAccountId, { id: line.externalRef })
      : null;
    const sourceId = (raw.SOURCE_ID ?? '').trim();
    if (!charge && sourceId) {
      charge = await this.collectionChargeRepo.findForReleaseLine(scope, paymentAccountId, { providerPaymentRef: sourceId });
    }
    if (!charge) return { outcome: 'none' };
    let fee: ReturnType<typeof mpReleaseFeeCents>;
    try {
      fee = mpReleaseFeeCents(raw);
    } catch {
      fee = null;
    }
    if (!fee || centsFromDb(line.amountCents) !== fee.grossCents - fee.feeCents) return { outcome: 'ambiguous' };
    const receivableId = charge.receivableId;
    const title = receivables.find((t) => t.id === receivableId);
    if (!title || title.openCents <= 0) return { outcome: 'none' };
    const terminal = (TERMINAL_CHARGE_STATUSES as readonly string[]).includes(charge.status as CollectionChargeStatus);
    return {
      outcome: 'one',
      title,
      proposedCents: Math.min(fee.grossCents, title.openCents),
      chargeCents: Math.max(0, fee.grossCents - title.openCents),
      feeCents: fee.feeCents,
      reason: terminal ? `${TERMINAL_CHARGE_WARNING} (${charge.status}).` : null,
    };
  }

  // ── List (item 4) ─────────────────────────────────────────────────────────────────────────────

  async list(
    scope: AccountingScope,
    query: ListBankSettlementsQueryInput,
  ): Promise<{ items: BankSettlementItemView[]; total: number; page: number; limit: number }> {
    if (!this.policy.canReadBankSettlement(scope)) {
      throw new ForbiddenError('Você não tem permissão para ler baixas bancárias.');
    }
    const { items, total } = await this.repo.findMany(scope, query);
    const views: BankSettlementItemView[] = [];
    for (const item of items) views.push(await this.toView(scope, item));
    return { items: views, total, page: query.page, limit: query.limit };
  }

  private async toView(scope: AccountingScope, item: BankSettlementItemWithLine): Promise<BankSettlementItemView> {
    // Saldo aberto RECALCULADO na leitura, nunca persistido (item 4).
    const title = await this.repo.findTitle(scope, item.titleType as BankSettlementTitleType, item.titleId);
    return {
      id: item.id,
      origin: item.origin,
      status: item.status,
      titleType: item.titleType,
      titleId: item.titleId,
      proposedCents: centsFromDb(item.proposedCents),
      chargeCents: centsFromDb(item.chargeCents),
      feeCents: centsFromDb(item.feeCents),
      line: {
        id: item.statementLine.id,
        date: toDateOnly(item.statementLine.date),
        amountCents: centsFromDb(item.statementLine.amountCents),
        description: item.statementLine.description,
        externalRef: item.statementLine.externalRef,
      },
      title: title
        ? { openCents: title.openCents, dueDate: toDateOnly(title.dueDate), counterpartyName: title.counterpartyName, status: title.status }
        : null,
      settlementId: item.settlementId,
      chargeEntryId: item.chargeEntryId,
      feeEntryId: item.feeEntryId,
      reason: item.reason,
      failedStep: item.failedStep,
      confirmedAt: item.confirmedAt ? item.confirmedAt.toISOString() : null,
      split:
        item.shortfallTreatment === SPLIT_IBS_CBS_KIND
          ? {
              ibsCents: centsFromDb(item.splitIbsCents),
              cbsCents: centsFromDb(item.splitCbsCents),
              competencia: item.splitCompetencia,
              ibsReceiptId: item.splitIbsReceiptId,
              cbsReceiptId: item.splitCbsReceiptId,
            }
          : null,
      withholdings: partesDoItem(item),
    };
  }

  // ── Reject (item 5) ───────────────────────────────────────────────────────────────────────────

  async reject(scope: AccountingScope, id: string, input: RejectBankSettlementInput): Promise<BankSettlementItemView> {
    const item = await this.requireItem(scope, id);
    this.assertCanManage(scope, item.titleType as BankSettlementTitleType);
    return this.repo.runTransaction(async (tx) => {
      const won = await this.repo.compareAndSetStatus(scope, id, 'PENDING', 'REJECTED', tx);
      if (won === 0) throw new ValidationError(`Item não está PENDING (status atual: ${item.status}).`);
      await this.repo.update(scope, id, { reason: input.reason }, tx);
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: BANK_SETTLEMENT_REJECTED,
        targetType: 'bank_settlement_item',
        targetId: id,
        payload: { itemId: id, reason: input.reason },
      });
      const fresh = await this.repo.findById(scope, id, tx);
      return this.toView(scope, fresh!);
    });
  }

  // ── Confirm (itens 6, 7, 8) e retry (item 9) ──────────────────────────────────────────────────

  async confirm(scope: AccountingScope, id: string, input: ConfirmBankSettlementInput): Promise<BankSettlementItemView> {
    const item = await this.requireItem(scope, id);
    this.assertCanManage(scope, item.titleType as BankSettlementTitleType);
    if (input.withholdings?.length) {
      // RETENCOES-FONTE item 26: tributo repetido, sem parâmetro vigente ou sem conta a conciliar ⇒ 400 com o item intacto.
      if (item.titleType !== 'RECEIVABLE') {
        throw new ValidationError(`${WITHHOLDING_NOT_ALLOWED_PAYABLE}: retenção sofrida só na baixa de título a receber.`);
      }
      if (input.split) {
        throw new ValidationError(`${WITHHOLDING_WITH_SPLIT}: informe a retenção do cliente ou o split de IBS/CBS, não os dois na mesma baixa.`);
      }
      const recebido = { amountCents: centsFromDb(item.proposedCents), receivedAt: toDateOnly(item.statementLine.date) };
      await this.receivables.conferirRetencoes(scope, item.titleId, recebido, input.withholdings);
    }
    // CAS primeiro (item 15: 2 confirms concorrentes → 1 efeito). Perdedor = 400, sem efeito.
    const won = await this.repo.compareAndSetStatus(scope, id, 'PENDING', 'CONFIRMING');
    if (won === 0) throw new ValidationError(`Item não está PENDING (status atual: ${item.status}).`);
    return this.runConfirm(scope, id, input.method, 'PENDING', input);
  }

  async retry(scope: AccountingScope, id: string, method: string): Promise<BankSettlementItemView> {
    const item = await this.requireItem(scope, id);
    this.assertCanManage(scope, item.titleType as BankSettlementTitleType);
    let won = await this.repo.compareAndSetStatus(scope, id, 'FAILED', 'CONFIRMING');
    // Review #326 F5: CONFIRMING preso (crash entre o CAS e o efeito) é retomável só depois da janela de
    // staleness — um CONFIRMING recente é outro chamador vivo, e aí o retry perde (400).
    if (won === 0 && item.status === 'CONFIRMING') {
      won = await this.repo.claimStaleConfirming(scope, id, new Date(Date.now() - BANK_SETTLEMENT_CONFIRMING_STALE_MS));
    }
    if (won === 0) throw new ValidationError(`retry só de FAILED ou de CONFIRMING preso há mais de ${BANK_SETTLEMENT_CONFIRMING_STALE_MS / 60000} min (status atual: ${item.status}).`);
    return this.runConfirm(scope, id, method, 'FAILED');
  }

  /**
   * Pré-cheque autoritativo (item 6) em leitura transacional; qualquer falha devolve o item ao estado
   * anterior (`releaseTo`) e responde 400 SEM efeito. Depois, as etapas (item 7) fora de tx — o AP/AR
   * tem protocolo próprio que não aceita `tx` externa (F-F7-4 a, verificado no BRIEF).
   */
  private async runConfirm(
    scope: AccountingScope,
    id: string,
    method: string,
    releaseTo: 'PENDING' | 'FAILED',
    falta: FaltaInformada = {},
  ): Promise<BankSettlementItemView> {
    let ctx: Awaited<ReturnType<BankSettlementService['precheck']>>;
    try {
      ctx = await this.repo.runTransaction((tx) => this.precheck(scope, id, method, tx, falta));
    } catch (error) {
      // Review-delta #326 nit: no retry, a causa REAL do precheck vai para `reason` (não o texto do claim).
      await this.repo.runTransaction(async (tx) => {
        const released = await this.repo.compareAndSetStatus(scope, id, 'CONFIRMING', releaseTo, tx);
        if (released === 1 && releaseTo === 'FAILED') {
          await this.repo.update(scope, id, { reason: error instanceof Error ? error.message : String(error) }, tx);
        }
      });
      throw error;
    }

    const item = ctx.item;
    const titleType = item.titleType as BankSettlementTitleType;
    const proposedCents = centsFromDb(item.proposedCents);
    const chargeCents = centsFromDb(item.chargeCents);
    const feeCents = centsFromDb(item.feeCents);
    const lineDate = toDateOnly(item.statementLine.date);
    let settlementId = item.settlementId;
    let chargeEntryId = item.chargeEntryId;
    let feeEntryId = item.feeEntryId;
    let splitIbsReceiptId = item.splitIbsReceiptId;
    let splitCbsReceiptId = item.splitCbsReceiptId;
    let step: BankSettlementStep = 'SETTLE';

    try {
      // (i) baixa pelo AP/AR — idempotente por id gravado.
      if (!settlementId) {
        const settlement =
          titleType === 'PAYABLE'
            ? await this.payables.registerPayment(scope, item.titleId, { unitId: scope.unitId, method, paidAt: lineDate, amountCents: proposedCents })
            : await this.receivables.registerReceipt(
                scope,
                item.titleId,
                {
                  unitId: scope.unitId,
                  method,
                  receivedAt: lineDate,
                  amountCents: proposedCents,
                  // RETENCOES-FONTE item 26: as baixas sem caixa por tributo nascem com o recibo, na tx do AR.
                  ...(ctx.withholdings.length > 0 ? { withholdings: ctx.withholdings } : {}),
                },
                // P3-9 (F-PPB-3 a): ProviderBalance debita a conta da PaymentAccount, gravada no recibo.
                ctx.providerDebitAccountId ? { debitAccountId: ctx.providerDebitAccountId } : {},
              );
        settlementId = settlement.id;
        await this.repo.update(scope, id, { settlementId });
      }

      // (i-b) IBS-CBS-2027 PR-4 (item 19c): split — um recibo SEM caixa por tributo (D IBS|CBS a recolher / C cliente),
      // pelo protocolo do AR; idempotente pelo id gravado e, se o crash veio antes do id, pelo recibo órfão de mesma assinatura.
      step = 'SPLIT';
      if (ctx.split) {
        if (ctx.split.ibsCents > 0 && !splitIbsReceiptId) {
          splitIbsReceiptId = await this.splitReceipt(scope, item.titleId, lineDate, ctx.split.ibsCents, ctx.split.ibsAccountId!);
          await this.repo.update(scope, id, { splitIbsReceiptId });
        }
        if (ctx.split.cbsCents > 0 && !splitCbsReceiptId) {
          splitCbsReceiptId = await this.splitReceipt(scope, item.titleId, lineDate, ctx.split.cbsCents, ctx.split.cbsAccountId!);
          await this.repo.update(scope, id, { splitCbsReceiptId });
        }
      }

      // (ii) encargo `bank.charge` (item 8) — idempotente por (sourceType, sourceId = item.id) no PostingService.
      step = 'CHARGE';
      if (chargeCents > 0 && !chargeEntryId) {
        const entry = await this.posting.postEntry(scope, {
          unitId: scope.unitId,
          date: lineDate,
          description: `Encargo bancário — ${titleType} ${item.titleId}`,
          sourceType: BANK_CHARGE_SOURCE_TYPE,
          automaticWriter: true,
          sourceId: item.id,
          lines:
            titleType === 'PAYABLE'
              ? [
                  { accountCode: ctx.chargeAccountCode!, debitCents: chargeCents, creditCents: 0 },
                  { accountCode: ctx.bankAccountCode, debitCents: 0, creditCents: chargeCents },
                ]
              : [
                  { accountCode: ctx.bankAccountCode, debitCents: chargeCents, creditCents: 0 },
                  { accountCode: ctx.chargeAccountCode!, debitCents: 0, creditCents: chargeCents },
                ],
        });
        chargeEntryId = entry.id;
        await this.repo.update(scope, id, { chargeEntryId });
      }

      // (ii-b) P3-8 (F-PP-6 b): tarifa do provedor `provider.fee` — D despesa de tarifa / C conta da PaymentAccount;
      // idempotente por (sourceType, sourceId = item.id) no PostingService; retry pula pelo id gravado.
      step = 'FEE';
      if (feeCents > 0 && !feeEntryId) {
        const entry = await this.posting.postEntry(scope, {
          unitId: scope.unitId,
          date: lineDate,
          description: `Tarifa do provedor — ${titleType} ${item.titleId}`,
          sourceType: PROVIDER_FEE_SOURCE_TYPE,
          automaticWriter: true,
          sourceId: item.id,
          lines: [
            { accountCode: ctx.feeAccountCode!, debitCents: feeCents, creditCents: 0 },
            { accountCode: ctx.bankAccountCode, debitCents: 0, creditCents: feeCents },
          ],
        });
        feeEntryId = entry.id;
        await this.repo.update(scope, id, { feeEntryId });
      }

      // (iii) conciliação: legs da conta do extrato (baixa e encargo a débito, tarifa a CRÉDITO — P3-10) fecham a
      // linha pela soma com sinal do manualMatch (correção #608).
      step = 'MATCH';
      const bankPostingIds = await this.bankLegPostingIds(scope, ctx.bankAccountId, settlementId, titleType, chargeEntryId, feeEntryId);
      const freshLine = await this.reconciliationRepo.findLineById(scope, item.statementLineId);
      const alreadyMatched =
        freshLine?.status === 'MATCHED' &&
        (await this.reconciliationRepo.findActiveMatchesByLine(scope, item.statementLineId)).every((m) => bankPostingIds.includes(m.postingId));
      if (!alreadyMatched) {
        await this.reconciliation.manualMatch(scope, { statementLineId: item.statementLineId, postingIds: bankPostingIds });
      }

      // (iv)
      const confirmedAt = new Date();
      await this.repo.runTransaction(async (tx) => {
        await this.repo.update(scope, id, { status: 'CONFIRMED', confirmedById: scope.actorUserId, confirmedAt, reason: null, failedStep: null }, tx);
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: BANK_SETTLEMENT_CONFIRMED,
          targetType: 'bank_settlement_item',
          targetId: id,
          payload: {
            itemId: id,
            titleType,
            titleId: item.titleId,
            proposedCents: String(proposedCents),
            chargeCents: String(chargeCents),
            settlementId,
            chargeEntryId: chargeEntryId ?? '',
            feeCents: String(feeCents),
            feeEntryId: feeEntryId ?? '',
            // IBS-CBS-2027 PR-4 (item 19d): valores e ids, sem PII.
            splitIbsCents: String(ctx.split?.ibsCents ?? 0),
            splitCbsCents: String(ctx.split?.cbsCents ?? 0),
            splitCompetencia: ctx.split?.competencia ?? '',
            splitIbsReceiptId: splitIbsReceiptId ?? '',
            splitCbsReceiptId: splitCbsReceiptId ?? '',
            withheldCents: String(ctx.withholdings.reduce((s, p) => s + p.amountCents, 0)),
          },
        });
      });
    } catch (error) {
      const failReason = error instanceof Error ? error.message : String(error);
      logger.warn('bank settlement confirm failed — ids preserved, retry available', { itemId: id, step, failReason });
      await this.repo.runTransaction(async (tx) => {
        await this.repo.update(scope, id, { status: 'FAILED', failedStep: step, reason: failReason, settlementId, chargeEntryId, feeEntryId, splitIbsReceiptId, splitCbsReceiptId }, tx);
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: BANK_SETTLEMENT_FAILED,
          targetType: 'bank_settlement_item',
          targetId: id,
          payload: { itemId: id, step, failReason },
        });
      });
      throw error;
    }
    const fresh = await this.repo.findById(scope, id);
    return this.toView(scope, fresh!);
  }

  private async precheck(scope: AccountingScope, id: string, method: string, tx: Prisma.TransactionClient, falta: FaltaInformada) {
    const splitInput: BankSettlementSplitInput | undefined = falta.split;
    const item = await this.repo.findById(scope, id, tx);
    if (!item) throw new NotFoundError('Item de baixa não encontrado.');
    if (item.status !== 'CONFIRMING') throw new ValidationError(`Item não está em confirmação (status atual: ${item.status}).`);
    // IBS-CBS-2027 PR-4 (item 19b): o split vem do 1º confirm; o retry relê o gravado no item.
    const persisted = item.shortfallTreatment === SPLIT_IBS_CBS_KIND;
    const splitValues = splitInput
      ? { ibsCents: splitInput.ibsCents, cbsCents: splitInput.cbsCents, competencia: splitInput.competencia ?? null }
      : persisted
        ? { ibsCents: centsFromDb(item.splitIbsCents), cbsCents: centsFromDb(item.splitCbsCents), competencia: item.splitCompetencia }
        : null;
    if (splitValues && item.titleType !== 'RECEIVABLE') {
      throw new ValidationError(`${SPLIT_NOT_ALLOWED_PAYABLE}: split payment só na baixa de título a receber (o IBS/CBS retido é o desta venda).`);
    }
    // RETENCOES-FONTE item 26: as partes também vêm do 1º confirm; o retry relê as gravadas.
    const withholdings = falta.withholdings ?? partesDoItem(item);

    const line = await this.reconciliationRepo.findLineById(scope, item.statementLineId, tx);
    if (!line) throw new NotFoundError('Linha de extrato não encontrada.');
    const activeMatches = await this.reconciliationRepo.findActiveMatchesByLine(scope, line.id, tx);
    // Retry após (iii) bem-sucedido: a linha já está MATCHED com os NOSSOS postings — não é stale.
    const resumingAfterMatch = item.settlementId !== null && line.status === 'MATCHED';
    if (!resumingAfterMatch && (line.status !== 'UNMATCHED' || activeMatches.length > 0)) {
      throw new ValidationError('line_not_unmatched: a linha já foi conciliada por outro caminho.');
    }
    const statement = await this.reconciliationRepo.findStatementById(scope, line.statementId, tx);
    if (!statement || statement.deletedAt) throw new ValidationError('statement_inactive: o extrato não está ativo.');

    const titleType = item.titleType as BankSettlementTitleType;
    const title = await this.repo.findTitle(scope, titleType, item.titleId, tx);
    const proposedCents = centsFromDb(item.proposedCents);
    // Saldo RE-LIDO (item 6): na retomada após (i), a baixa já foi debitada do saldo — não exigir de novo.
    if (!item.settlementId) {
      // Review #326 F6: pagamento ÓRFÃO — o AP postou e o crash impediu gravar o id (ou o reconcile do AP
      // finalizou depois). Um recibo ACTIVE igual em (data, valor, método) sem vínculo é sinal forte;
      // nunca se cria o 2º: o humano decide (manualMatch) — 400 nomeado.
      const orphan = await this.findOrphanSettlement(scope, titleType, item.titleId, toDateOnly(line.date), proposedCents, method, tx);
      if (orphan) {
        throw new ValidationError(`settlement_orphan_suspected: o título já tem ${titleType === 'PAYABLE' ? 'pagamento' : 'recebimento'} ACTIVE '${orphan}' igual a este item (mesma data, valor e método) sem vínculo — concilie à mão antes de repetir.`);
      }
      // CANCELLING PR-0 (0.8): título em cancelamento é morto para baixa nova — 409 nomeado (não o genérico `title_not_open`).
      if (titleType === 'PAYABLE' && title?.status === 'CANCELLING') {
        throw new ConflictError('TITULO_EM_CANCELAMENTO: a conta a pagar está em cancelamento — não aceita baixa.', TITULO_EM_CANCELAMENTO_CODE);
      }
      const settleable = titleType === 'PAYABLE' ? ['OPEN', 'PARTIALLY_PAID'] : ['OPEN', 'PARTIALLY_RECEIVED'];
      if (!title || !settleable.includes(title.status)) throw new ValidationError('title_not_open: o título não está aberto para baixa.');
      // Review #326 F2: proposto/encargo foram derivados do saldo NO SCAN. Se o saldo mudou (parcial
      // cancelada ou nova), a mesma linha significa outra coisa — principal viraria "encargo" ou vice-versa.
      // Re-deriva do saldo atual e exige igualdade exata; o scan seguinte re-avalia (STALE → PENDING).
      // P3-7: com tarifa, o pré-cheque re-deriva sobre o BRUTO (gross = |linha| + feeCents).
      const abs = Math.abs(centsFromDb(line.amountCents)) + centsFromDb(item.feeCents);
      // Item 19a (EMENDA PR-4): com split, |linha| + tarifa + IBS + CBS quita o saldo inteiro.
      if (splitValues) {
        const sobra = diferencaDoSplit(abs, title.openCents, splitValues);
        if (sobra !== 0) {
          throw new ValidationError(
            `${SPLIT_MISMATCH}: linha + tarifa (${abs}) + IBS (${splitValues.ibsCents}) + CBS (${splitValues.cbsCents}) não fecha o saldo aberto (${title.openCents}) — diferença ${sobra}.`,
          );
        }
      }
      // Item 26: a soma das partes é a falta inteira da linha, sobre o saldo relido; resto em aberto não cabe nesta baixa.
      if (withholdings.length > 0) {
        const sobra = diferencaDaRetencao(abs, title.openCents, withholdings);
        if (sobra !== 0) {
          throw new ValidationError(
            `${WITHHOLDING_MISMATCH}: as retenções têm de somar a falta da linha (${Math.max(0, title.openCents - abs)} centavos); diferença ${sobra}.`,
          );
        }
      }
      const expectedProposed = Math.min(abs, title.openCents);
      const expectedCharge = Math.max(0, abs - title.openCents);
      if (expectedProposed !== proposedCents || expectedCharge !== centsFromDb(item.chargeCents)) {
        throw new ValidationError(
          `title_balance_changed: saldo aberto agora é ${title.openCents} (proposta ${proposedCents} + encargo ${centsFromDb(item.chargeCents)} foi calculada sobre outro saldo) — rode o scan de novo.`,
        );
      }
    }

    // Review #326 F3: a etapa (i) posta na data da LINHA — período aberto é pré-cheque SEMPRE, não só com encargo.
    const day = toDateOnly(line.date);
    const period = await this.periodRepo.findByYearMonth(scope, Number(day.slice(0, 4)), Number(day.slice(5, 7)), tx);
    if (!period || period.status !== 'OPEN') throw new ValidationError(`period_not_open: período ${day.slice(0, 7)} não está aberto para a baixa.`);

    // F-F7-3 (a): a conta do método TEM de ser a conta do extrato.
    let bankAccountCode: string;
    let providerDebitAccountId: string | undefined;
    if (method === PROVIDER_BALANCE_METHOD) {
      // P3-9 (F-PP-7 a): ProviderBalance não resolve por código fixo — exige a PaymentAccount ACTIVE do extrato (G1)
      // com a mesma folha; fora disso (título a pagar, extrato de banco) ⇒ 400 nomeado.
      const account = statement.paymentAccountId ? await this.paymentAccountRepo.findById(scope, statement.paymentAccountId, tx) : null;
      if (titleType !== 'RECEIVABLE' || !account || account.status !== 'ACTIVE' || account.glAccountId !== statement.glAccountId) {
        throw new ValidationError(
          'provider_balance_requires_payment_account: ProviderBalance só confirma recebimento em extrato de conta de provedor ACTIVE com a mesma conta contábil.',
        );
      }
      const gl = await this.accountRepo.findById(scope, account.glAccountId, tx);
      if (!gl || gl.deletedAt) throw new ValidationError('provider_balance_requires_payment_account: a conta contábil da conta de provedor não existe mais.');
      bankAccountCode = gl.code;
      providerDebitAccountId = gl.id;
    } else {
      bankAccountCode = resolvePaymentMethodAccount(method);
      const bankAccount = await this.accountRepo.findByCode(scope, bankAccountCode, tx);
      if (!bankAccount || bankAccount.id !== statement.glAccountId) {
        throw new ValidationError(`method_account_mismatch: '${method}' resolve para ${bankAccountCode}, que não é a conta deste extrato.`);
      }
    }

    // P3-8: tarifa > 0 exige a conta configurada — senão 400 nomeado, sem efeito (molde do charge_account_not_configured).
    let feeAccountCode: string | undefined;
    if (centsFromDb(item.feeCents) > 0) {
      const settings = await this.repo.getSettings(scope, tx);
      if (!settings?.providerFeeExpenseAccountId) {
        throw new ValidationError(
          'fee_account_not_configured: conta de tarifa do provedor não configurada (PUT /api/accounting/settings, providerFeeExpenseAccountId — código é pendência do contador).',
        );
      }
      const feeAccount = await this.accountRepo.findById(scope, settings.providerFeeExpenseAccountId, tx);
      if (!feeAccount || feeAccount.deletedAt) throw new ValidationError('fee_account_not_configured: a conta de tarifa configurada não existe mais.');
      feeAccountCode = feeAccount.code;
    }

    // Encargo (item 8): conta configurada + período da linha aberto — senão 400 nomeado, sem efeito.
    let chargeAccountCode: string | undefined;
    if (centsFromDb(item.chargeCents) > 0) {
      const settings = await this.repo.getSettings(scope, tx);
      const chargeAccountId = titleType === 'PAYABLE' ? settings?.bankChargeExpenseAccountId : settings?.bankChargeIncomeAccountId;
      if (!chargeAccountId) {
        throw new ValidationError(
          `charge_account_not_configured: conta de encargo ${titleType === 'PAYABLE' ? 'pago' : 'recebido'} não configurada (PUT /api/accounting/settings — códigos são pendência do contador).`,
        );
      }
      const chargeAccount = await this.accountRepo.findById(scope, chargeAccountId, tx);
      if (!chargeAccount || chargeAccount.deletedAt) throw new ValidationError('charge_account_not_configured: a conta de encargo configurada não existe mais.');
      chargeAccountCode = chargeAccount.code;
    }

    // Item 19a: competência ≥ 2027-01 (F-IBS-7 b), regime regular na competência (LC 214 art. 41 § 1º) e as contas a
    // recolher do perfil fiscal — tudo antes de qualquer efeito; o 1º confirm grava o split na MESMA tx (19b).
    let split: SplitCtx | null = null;
    if (splitValues) {
      const competencia = splitValues.competencia ?? competenciaPadraoDoSplit(day);
      if (antesDoInicioDaApuracaoIbsCbs(await this.legalParams.fotografia(['OBRIGACAO_REGIME']), competencia)) {
        throw new ValidationError(IBS_CBS_ANTES_DE_2027, null, 'IBS_CBS_ANTES_DE_2027');
      }
      const ano = Number(competencia.slice(0, 4));
      const perfil = await this.companyProfileRepo.findByYear(scope, ano, tx);
      if (!perfil) throw new ValidationError(`perfil fiscal da empresa de ${ano} ausente — cadastre-o antes de informar o split.`);
      if (perfil.regime === 'SIMPLES' || perfil.regime === 'MEI') throw new ValidationError(IBS_CBS_SIMPLES_MEI, null, 'IBS_CBS_SIMPLES_MEI');
      const fp = await this.fiscalProfileRepo.findByScope(scope, tx);
      const conta = async (cents: number, accountId: string | null | undefined, rotulo: string): Promise<string | null> => {
        if (cents === 0) return null;
        const account = accountId ? await this.accountRepo.findById(scope, accountId, tx) : null;
        if (!account || account.deletedAt) {
          throw new ValidationError(`${SPLIT_ACCOUNT_NOT_CONFIGURED}: conta de ${rotulo} a recolher não configurada no perfil fiscal da unidade (F-TA-7).`);
        }
        return account.id;
      };
      split = {
        ...splitValues,
        competencia,
        ibsAccountId: await conta(splitValues.ibsCents, fp?.ibsRecolherAccountId, 'IBS'),
        cbsAccountId: await conta(splitValues.cbsCents, fp?.cbsRecolherAccountId, 'CBS'),
      };
      if (splitInput) {
        await this.repo.update(
          scope,
          id,
          { shortfallTreatment: SPLIT_IBS_CBS_KIND, splitIbsCents: split.ibsCents, splitCbsCents: split.cbsCents, splitCompetencia: competencia },
          tx,
        );
      }
    }

    if (falta.withholdings?.length) {
      await this.repo.update(scope, id, { shortfallTreatment: WITHHOLDING_KIND }, tx);
      await this.repo.replaceWithholdingParts(scope, id, falta.withholdings, tx);
    }

    return { item, line, statement, bankAccountId: statement.glAccountId, bankAccountCode, chargeAccountCode, feeAccountCode, providerDebitAccountId, split, withholdings };
  }

  /** Review #326 F6 — recibo ACTIVE do título igual a (data, valor, método) que NÃO está ligado a nenhum item. */
  private async findOrphanSettlement(
    scope: AccountingScope,
    titleType: BankSettlementTitleType,
    titleId: string,
    dateOnly: string,
    amountCents: number,
    method: string,
    tx: Prisma.TransactionClient,
  ): Promise<string | null> {
    // Review-delta #326 ADV-9: recibo já vinculado a outro item vivo NÃO é órfão (2 linhas iguais no mesmo dia).
    const linked = await this.repo.findLinkedSettlementIds(scope, tx);
    if (titleType === 'PAYABLE') {
      const row = await this.payableRepo.findByIdWithPayments(scope, titleId, tx);
      const hit = row?.payments.find((p) => p.status === 'ACTIVE' && !linked.has(p.id) && p.method === method && centsFromDb(p.amountCents) === amountCents && toDateOnly(p.paidAt) === dateOnly);
      return hit?.id ?? null;
    }
    const row = await this.receivableRepo.findByIdWithReceipts(scope, titleId, tx);
    const hit = row?.receipts.find((r) => r.status === 'ACTIVE' && !linked.has(r.id) && r.method === method && centsFromDb(r.amountCents) === amountCents && toDateOnly(r.receivedAt) === dateOnly);
    return hit?.id ?? null;
  }

  /**
   * Item 19c: recibo de split de UM tributo. Crash entre o recibo e a gravação do id ⇒ o retry adota o recibo ATIVO de
   * mesma assinatura (kind SPLIT, conta a recolher, valor) em vez de tentar um 2º (o saldo do título já não comportaria).
   */
  private async splitReceipt(scope: AccountingScope, titleId: string, receivedAt: string, amountCents: number, debitAccountId: string): Promise<string> {
    const row = await this.receivableRepo.findByIdWithReceipts(scope, titleId);
    const orphan = row?.receipts.find(
      (r) => r.status === 'ACTIVE' && r.kind === SPLIT_IBS_CBS_KIND && r.debitAccountId === debitAccountId && centsFromDb(r.amountCents) === amountCents,
    );
    if (orphan) return orphan.id;
    const receipt = await this.receivables.registerReceipt(
      scope,
      titleId,
      { unitId: scope.unitId, method: SPLIT_IBS_CBS_METHOD, receivedAt, amountCents },
      { kind: SPLIT_IBS_CBS_KIND, debitAccountId },
    );
    return receipt.id;
  }

  /** Postings do lado do banco: o da baixa (entry do pagamento/recebimento) e, se houver, o do encargo. */
  private async bankLegPostingIds(
    scope: AccountingScope,
    bankAccountId: string,
    settlementId: string,
    titleType: BankSettlementTitleType,
    chargeEntryId: string | null,
    feeEntryId: string | null = null,
  ): Promise<string[]> {
    const settlementEntryId =
      titleType === 'PAYABLE'
        ? (await this.payableRepo.findPaymentById(scope, settlementId))?.entryId
        : (await this.receivableRepo.findReceiptById(scope, settlementId))?.entryId;
    if (!settlementEntryId) throw new ValidationError('settlement_entry_missing: a baixa ainda não tem lançamento (reconcile do AP/AR pendente).');
    const ids: string[] = [];
    for (const entryId of [settlementEntryId, chargeEntryId, feeEntryId].filter((e): e is string => !!e)) {
      const postings = await this.postingRepo.findByEntryId(scope, entryId);
      const leg = postings.find((p) => p.accountId === bankAccountId);
      if (!leg) throw new ValidationError(`bank_leg_missing: lançamento ${entryId} não tem posting na conta do extrato.`);
      ids.push(leg.id);
    }
    return ids;
  }

  private async requireItem(scope: AccountingScope, id: string): Promise<BankSettlementItemWithLine> {
    const item = await this.repo.findById(scope, id);
    if (!item) throw new NotFoundError('Item de baixa não encontrado.');
    return item;
  }

  private assertCanManage(scope: AccountingScope, titleType: BankSettlementTitleType): void {
    if (!this.policy.canManageBankSettlement(scope, titleType)) {
      throw new ForbiddenError('Você não tem permissão para confirmar/rejeitar baixas bancárias deste tipo.');
    }
  }
}
