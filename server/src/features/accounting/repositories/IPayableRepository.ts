import type { Payable, PayablePayment, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { PayableStatus } from '../models/Payable.model';
import type { CreditoPisCofinsNota, RazaoCreditoPisCofins } from '../models/pisCofinsParams';
import type { IbsCbsCreditoNota } from '../models/ibsCbsCredito';

/** A Payable with its payment children eagerly loaded (used by the cancel/remaining guards). */
export type PayableWithPayments = Payable & { payments: PayablePayment[] };

/** Data to create a Payable row. Scalars only (no relation objects). */
export interface CreatePayableData {
  userId: string;
  unitId: string;
  supplierName: string;
  supplierRef: string | null;
  // NOT NULL since SEC-A1-5: every payable carries a catalog identity. The service resolves it from a
  // body-supplied id or mints it from supplierName — it never hands a null down here.
  counterpartyId: string;
  documentNumber: string | null;
  description: string;
  issueDate: Date;
  dueDate: Date;
  amountCents: number;
  // NULLABLE (INCR-INVENTORY D3(b)): an inventory purchase debits 1.1.6 Estoques, not an expense leaf,
  // so it carries expenseAccountId=null and the inventory pair below instead (DTO XOR gate).
  expenseAccountId: string | null;
  inventoryProductRef: string | null;
  inventoryQty: number | null;
  // BE-INCR-NFE F0-1b (F-NFE7→a): true for a multi-item NF-e purchase (debit 1.1.6, SKUs live in the
  // driven StockMovements, not on the row). null/false otherwise. Discriminator that lets
  // isInventoryPurchase() route the debit without a sentinel inventoryProductRef.
  inventoryMultiItem: boolean | null;
  // X6 F-X6-8 (a): JSON [{accountId, amountCents, kind}] — persistido para o re-drive reconstruir o MESMO entry.
  recoverableTaxLines?: string | null;
  // BE-INCR-FIXED-ASSETS PR-5 (F-FA12 → a, decisão do dono 23/09): o breakdown de itens de
  // imobilizado NÃO ganha coluna própria aqui — vai no `SourceDocument.rawJson` da recognition
  // (ver `PayableService.buildRecognitionInput`). Nenhum campo `fixedAssetItems` nesta interface.
  status: string;
  createdById: string | null;
  // RETENCOES-FONTE PR-2: `paidCents` inicial = Σ retenções do reconhecimento (baixas WITHHOLDING na mesma tx1); título
  // de imposto = `origin` WITHHOLDING_TAX + `liabilityAccountId` (item 19).
  paidCents?: number;
  origin?: string | null;
  liabilityAccountId?: string | null;
}

/** Data to create a PayablePayment row. */
export interface CreatePaymentData {
  userId: string;
  unitId: string;
  payableId: string;
  amountCents: number;
  method: string;
  paidAt: Date;
  paidByUserId: string | null;
  status: string;
  kind?: string; // RETENCOES-FONTE PR-2: 'WITHHOLDING' (default da coluna: PAYMENT)
}

/**
 * Repository contract for Contas a Pagar (`payables` + `payable_payments`). Two-level tenancy via
 * AccountingScope (ownerUserId + unitId). Every method takes an optional `tx` so the service can
 * propagate the transaction (ACC-012). `claimForPayment` is the atomic sum-CAS race gate
 * (D4) — the ONLY correct place to serialize concurrent payments, since PostingService.postEntry
 * opens its own root tx and cannot enclose this transition.
 */
export interface IPayableRepository {
  create(data: CreatePayableData, tx?: Prisma.TransactionClient): Promise<Payable>;

  findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<Payable | null>;

  /** BE-INCR-NFE-PREVIEW (F-PREV-3 → b): título VIVO desta unidade com este `documentNumber` (a chave de
   *  acesso, no caso da NF-e). Título cancelado tem o número renomeado (`deleted:<id>:<doc>`), logo não casa. */
  findByDocumentNumber(
    scope: AccountingScope,
    documentNumber: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Payable | null>;

  findByIdWithPayments(
    scope: AccountingScope,
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PayableWithPayments | null>;

  /**
   * Lista paginada do subrazão. Os filtros opcionais (BE-INCR-SUBLEDGER-FILTERS §2) são AND entre si
   * e NUNCA substituem a base do `where` — escopo + `deletedAt: null` seguem aplicados sob qualquer
   * combinação (comportamento 6). `total` conta o conjunto FILTRADO (comportamento 7).
   */
  findManyByUnit(
    scope: AccountingScope,
    params: {
      status?: string;
      counterpartyId?: string;
      /** Data-only YYYY-MM-DD, faixa inclusiva nos dois extremos (F4). */
      dueFrom?: string;
      dueTo?: string;
      /** Substring em description OU documentNumber (F2). */
      q?: string;
      /** Vencido: `dueDate < hoje` E status em aberto (F1). Vencer HOJE não conta. */
      overdue?: boolean;
      skip: number;
      limit: number;
    },
  ): Promise<{ payables: PayableWithPayments[]; total: number }>;

  /** All non-deleted payables in scope (reconcile re-drive input). */
  findAllActive(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<Payable[]>;

  /**
   * All "em aberto" payables in scope for the aging report (INCR-AGING): non-deleted rows whose
   * status ∈ PAYABLE_OUTSTANDING_STATUSES (`OPEN`/`PAYING`). Read-only; excludes PAID/CANCELLED and
   * soft-deleted. Ordered by dueDate ASC for a deterministic drill.
   */
  findOutstanding(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<Payable[]>;

  /**
   * BE-INCR-PIS-COFINS (nó X8, BRIEF item 6) — só leitura: crédito de PIS/Cofins das notas da unidade com
   * `issueDate` em `[from, to]` (date-only, inclusivo), `status ≠ CANCELLED`, `deletedAt` nulo e linha `PIS_COFINS`
   * em `recoverableTaxLines`. Uma entrada por nota, ordenada por `issueDate`; nota sem as parcelas ⇒ `derivado`.
   */
  findPisCofinsCredits(scope: AccountingScope, from: string, to: string, razao: RazaoCreditoPisCofins, tx?: Prisma.TransactionClient): Promise<CreditoPisCofinsNota[]>;

  /**
   * IBS-CBS-2027 PR-3 (item 16) — só leitura: uma entrada por linha de crédito de IBS/CBS (`recoverableTaxLines`, variante
   * `tributo`) das notas da unidade com `issueDate <= ate` (date-only), `status ≠ CANCELLED`, `deletedAt` nulo. A apuração
   * filtra por mês (APROPRIADO pelo `apropriadoEm`, PENDENTE e uso/consumo pela nota).
   */
  findIbsCbsCredits(scope: AccountingScope, ate: string, tx?: Prisma.TransactionClient): Promise<IbsCbsCreditoNota[]>;

  /**
   * IBS-CBS-2027 PR-3 (item 16, F-IBS-4 a): CAS do JSON de `recoverableTaxLines` — `updateMany` onde o texto gravado é o
   * lido. Devolve o número de linhas (1 = esta chamada mudou; 0 = outra mudou antes ⇒ 409). Dentro da tx.
   */
  casRecoverableTaxLines(scope: AccountingScope, id: string, expected: string, next: string, tx?: Prisma.TransactionClient): Promise<number>;

  /**
   * Sum-CAS of BE-INCR-PARTIAL-SETTLEMENT (ADR §3, corrected form): ONE `updateMany` where
   * status ∈ {OPEN, PARTIALLY_PAID} AND `paidCents <= amountCents − newCents` → status='PAYING',
   * `paidCents += newCents`. `amountCents` is the value read BEFORE the call (immutable after create —
   * no TOCTOU on it) and enters as a LITERAL: Prisma has no column-to-column filter here. Returns the
   * row count: 1 = won the race AND the balance carries the receipt; 0 = lost the race OR the receipt
   * would overshoot the balance (both collapse into one rejection, as the binary CAS already did).
   */
  claimForPayment(
    scope: AccountingScope,
    id: string,
    amountCents: number,
    newCents: number,
    tx?: Prisma.TransactionClient,
  ): Promise<number>;

  /**
   * Atomically finalize a settlement: `PAYING → PAID` when `paidCents >= amountCents`, else
   * `PAYING → PARTIALLY_PAID` (F-PS2 → a). Two conditional writes on the same `status='PAYING'`
   * predicate, so at most one matches. Returns the row count (1 = this caller performed the transition,
   * 0 = someone already finalized it) — the exactly-once gate for the `payable.settlement_registered`
   * domain audit; both registerPayment and reconcile emit ONLY when this returns 1
   * (authoritative-gate-inside-tx). Must run inside the tx.
   */
  finalizeIfPaying(
    scope: AccountingScope,
    id: string,
    amountCents: number,
    tx?: Prisma.TransactionClient,
  ): Promise<number>;

  /**
   * Atomically give a cancelled receipt's cents back to the balance (F-PS3 → a, any receipt among N):
   * `updateMany` where status ∈ {PARTIALLY_PAID, PAID, PAYING} AND `paidCents >= cents` → `paidCents −= cents`.
   * Returns the row count: 0 = the balance could not carry the decrement (invariant breach) — the
   * caller REJECTS instead of guessing. A settlement in flight (`PAYING`) does not block (its finalize
   * reads the decremented balance). Status is recomputed by the caller from the row re-read inside
   * the SAME tx, and only when the row is not `PAYING`. Must run inside the tx.
   */
  releaseSettlement(
    scope: AccountingScope,
    id: string,
    cents: number,
    tx?: Prisma.TransactionClient,
  ): Promise<number>;

  /**
   * INV F-11.2 — desfaz o claim de uma baixa que não chegou ao razão: `updateMany` where status = PAYING AND
   * `paidCents >= cents` → `paidCents −= cents`. 0 = o título saiu de PAYING ou o saldo não comporta. Must run inside the tx.
   */
  releaseClaim(scope: AccountingScope, id: string, cents: number, tx?: Prisma.TransactionClient): Promise<number>;

  /** INV F-11.2 — status do claim desfeito, CAS sobre PAYING (0 = o título saiu de PAYING). Must run inside the tx. */
  resolveRevertedClaim(scope: AccountingScope, id: string, status: PayableStatus, tx?: Prisma.TransactionClient): Promise<number>;

  /**
   * CANCELLING PR-0 (0.3, 69c7) — CAS da INTENÇÃO de cancelar: `updateMany` where `status ∈ fromStatuses` (e `deletedAt` nulo) →
   * `status='CANCELLING'` + `cancelledById`/`cancelReason`/`cancelReversalDate` ('YYYY-MM-DD'), gravado ANTES do estorno no razão. 1 = esta
   * chamada abriu o cancelamento; 0 = o título mudou (baixa em trânsito, outro cancelamento já abriu/concluiu). Dentro da tx do chamador.
   */
  casStartCancelling(
    scope: AccountingScope,
    id: string,
    data: { fromStatuses: readonly PayableStatus[]; cancelledById: string; cancelReason: string | null; cancelReversalDate: string },
    tx: Prisma.TransactionClient,
  ): Promise<number>;

  /**
   * CANCELLING PR-0 (0.3/0.6) — conclusão: `updateMany` where `status='CANCELLING'` → `CANCELLED` + `deletedAt` + rename do `documentNumber`
   * (libera a chave de negócio). 0 = já concluído por outro caminho (idempotente: o chamador não emite 2º audit). Dentro da tx.
   */
  casCompleteCancelling(
    scope: AccountingScope,
    id: string,
    data: { deletedAt: Date; documentNumber: string | null },
    tx: Prisma.TransactionClient,
  ): Promise<number>;

  updatePayable(
    scope: AccountingScope,
    id: string,
    data: Prisma.PayableUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<Payable>;

  createPayment(data: CreatePaymentData, tx?: Prisma.TransactionClient): Promise<PayablePayment>;

  findPaymentById(
    scope: AccountingScope,
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PayablePayment | null>;

  /** The single ACTIVE payment of a payable, if any (cancel guard + reconcile). */
  findActivePayment(
    scope: AccountingScope,
    payableId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<PayablePayment | null>;

  /** All ACTIVE payments in scope (reconcile re-drive input). */
  findAllActivePayments(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<PayablePayment[]>;

  /**
   * Atomic, authoritative flip of ONE payment `ACTIVE → CANCELLED` (`updateMany` where status='ACTIVE').
   * Returns the row count: 1 = this caller cancelled it (and is the only one allowed to give its cents
   * back), 0 = already cancelled by a concurrent/previous call → idempotent return, NO release. Closes
   * the double-cancel race (review #307 F8: the out-of-tx "already CANCELLED" read let two callers
   * decrement twice). Must run inside the tx.
   */
  cancelPaymentIfActive(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<number>;

  updatePayment(
    scope: AccountingScope,
    id: string,
    data: Prisma.PayablePaymentUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<PayablePayment>;

  // ── RETENCOES-FONTE PR-2 (itens 19–21): título de imposto ──
  /** Títulos de imposto vivos do beneficiário-sistema cujo `documentNumber` começa por `prefix` (`<código>-<AAAAMM>`). */
  findTaxTitles(scope: AccountingScope, counterpartyId: string, prefix: string, tx?: Prisma.TransactionClient): Promise<Payable[]>;
  /** Títulos de imposto OPEN sem baixa do código (candidatos ao acúmulo do DARF < R$ 10, item 20). */
  findOpenTaxTitlesByCode(scope: AccountingScope, counterpartyId: string, codePrefix: string, tx?: Prisma.TransactionClient): Promise<Payable[]>;
  /** Review A5: os documentNumber de TODOS os títulos de imposto do prefixo, inclusive os cancelados (renomeados `deleted:<id>:`). */
  findTaxTitleNumbersEver(scope: AccountingScope, counterpartyId: string, prefix: string, tx?: Prisma.TransactionClient): Promise<string[]>;
  /** CAS: soma `delta` (positivo ou negativo) ao valor só enquanto OPEN sem baixa e com o valor esperado. 0 = perdeu. */
  adjustTaxTitleAmount(scope: AccountingScope, id: string, expectedCents: number, delta: number, tx: Prisma.TransactionClient): Promise<number>;
  /** As baixas ATIVAS de um título (todas as kinds). */
  findActivePayments(scope: AccountingScope, payableId: string, tx?: Prisma.TransactionClient): Promise<PayablePayment[]>;

  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
