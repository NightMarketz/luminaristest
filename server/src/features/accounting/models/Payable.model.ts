/**
 * Payable domain constants (Contas a Pagar — INCR-AP). Small const/helper file in the style of
 * `ledgerStatus.ts` / `closing.ts`: the Prisma row types (`Payable`, `PayablePayment`) come from
 * `generated/prisma`; this file owns the enum-like unions, the dual source-type keys, the closed
 * payment-method → credit-account map, and the rename-on-delete helper.
 */
import { ValidationError } from '../../../lib/errors';
import type { TransitionTable } from '../../../lib/lifecycle';
import { BANCO_CODE, CAIXA_CODE } from '../fixtures/ChartOfAccountsFixture';

/**
 * Payable lifecycle. `PAYING` is the TRANSIENT DB race-gate of the settlement (D4, kept by F-PS8 → a):
 * `registerPayment` flips `OPEN|PARTIALLY_PAID → PAYING` atomically (the sum-CAS of
 * BE-INCR-PARTIAL-SETTLEMENT, ADR §3) before posting, so concurrent settlements race on this
 * single-row write and exactly one wins; finalize resolves `PAYING → PAID | PARTIALLY_PAID` by the
 * balance. `PARTIALLY_PAID` (F-PS2 → a) = `0 < paidCents < amountCents`. `CANCELLED` is terminal; `PAID` is
 * NOT (a settlement reversal reopens it) — the full graph is `PAYABLE_TRANSITIONS` below.
 */
// RETENCOES-FONTE PR-2 (item 20): `DEFERRED` = título de imposto < R$ 10 somado ao da competência seguinte (Lei 9.430
// art. 68 § 1º) — não vence, não aceita baixa e fica fora do "em aberto".
// BE-INCR-CANCELAMENTO-CANCELLING PR-0 (69c7): `CANCELLING` = a INTENÇÃO de cancelar, gravada ANTES do estorno no razão (commit 1);
// só avança para `CANCELLED` (F-CX-2 a, dono 25/11). Para a leitura fiscal/de razão o título segue vivo; para toda escrita nova, morto (F-CX-3 a).
export const PAYABLE_STATUSES = ['OPEN', 'PARTIALLY_PAID', 'PAYING', 'PAID', 'CANCELLING', 'CANCELLED', 'DEFERRED'] as const;
export type PayableStatus = (typeof PAYABLE_STATUSES)[number];

/**
 * Grafo do ciclo de vida do título (PRE-ADR-LIFECYCLE-TRANSITIONS, piloto). DECLARA o que os sítios de escrita
 * já fazem; não executa nada — a corrida segue no CAS do `PayableRepository`. Sítios lidos em 2026-11-09:
 *   OPEN|PARTIALLY_PAID → PAYING           claimForPayment (sum-CAS)
 *   PAYING → PAID|PARTIALLY_PAID           finalizeIfPaying
 *   PAYING → OPEN|PARTIALLY_PAID           revertClaim (recalcula por payableStatusForBalance)
 *   PAID|PARTIALLY_PAID → OPEN|PARTIALLY_PAID   estorno de baixa (recálculo; PAID recusado no estorno de baixa, não no de retenção)
 *   PARTIALLY_PAID → PARTIALLY_PAID         estorno de uma de duas baixas (grava o mesmo status; NÃO listado, ver lifecycle.ts)
 *   OPEN → DEFERRED, DEFERRED → OPEN       WithholdingService (título de imposto < R$ 10, Lei 9.430 art. 68 §1º)
 *   OPEN|PARTIALLY_PAID|PAID → CANCELLING  cancelPayable, CAS de intenção ANTES do estorno (PARTIALLY_PAID|PAID só quando toda baixa ativa é retenção do reconhecimento — F-CX-1 a)
 *   CANCELLING → CANCELLED                 completePayableCancellation (cancelPayable ou reconcile passo 1b); NADA mais sai de CANCELLING (F-CX-2 a)
 *   OPEN → CANCELLED                       WithholdingService (cancelamento de título de imposto) e compensateFailedRecognition; cancelPayable passa por CANCELLING
 *   PARTIALLY_PAID|PAID → CANCELLED        compensateFailedRecognition (título nascido com retenção cujo razão falhou)
 *   OPEN → CANCELLED (também)              WithholdingService (cancelamento de título de imposto, exige OPEN)
 * Na criação o título nasce por `payableStatusForBalance` (OPEN | PARTIALLY_PAID | PAID). `CANCELLED` é terminal.
 * Mudou um sítio de escrita? Mude esta tabela no mesmo PR — `Payable.transitions.test.ts` amarra as constantes a ela.
 */
export const PAYABLE_TRANSITIONS = {
  OPEN: ['PAYING', 'DEFERRED', 'CANCELLING', 'CANCELLED'],
  PARTIALLY_PAID: ['PAYING', 'OPEN', 'CANCELLING', 'CANCELLED'],
  PAYING: ['PAID', 'PARTIALLY_PAID', 'OPEN'],
  PAID: ['PARTIALLY_PAID', 'OPEN', 'CANCELLING', 'CANCELLED'],
  CANCELLING: ['CANCELLED'],
  DEFERRED: ['OPEN'],
  CANCELLED: [],
} as const satisfies TransitionTable<PayableStatus>;

/** Statuses a NEW settlement may be registered against (guard pré-CAS, ADR F-PS2 site 2). */
export const PAYABLE_SETTLEABLE_STATUSES = ['OPEN', 'PARTIALLY_PAID'] as const;

/**
 * "Em aberto" statuses for aging / posição (INCR-AGING, F-AG3→a; F-PS4→a): a payable still owes
 * `amountCents − paidCents` while `OPEN`, `PARTIALLY_PAID`, in-flight `PAYING` or `CANCELLING` (F-CX-3 a). EXCLUDES the
 * terminal `PAID`/`CANCELLED`. Outstanding per line is the REMAINING balance, never the raw total.
 */
// CANCELLING PR-0 (F-CX-3 a, dono 25/11): em cancelamento o título ainda está no razão (2.1.2) até o estorno — fica na posição/aging/tie-out com o saldo, sem ações.
export const PAYABLE_OUTSTANDING_STATUSES = ['OPEN', 'PARTIALLY_PAID', 'PAYING', 'CANCELLING'] as const;

/**
 * Status a title settles to for a given balance (BE-INCR-PARTIAL-SETTLEMENT, F-PS2/F-PS3): used by
 * finalize, by the reversal of one receipt among N, and by the claim revert. `paidCents > amountCents`
 * is an invariant breach (the sum-CAS forbids it) — REJECTS instead of guessing (guarda defensiva,
 * BRIEF item 9).
 */
export function payableStatusForBalance(paidCents: number, amountCents: number): PayableStatus {
  if (paidCents < 0 || paidCents > amountCents) {
    throw new ValidationError(
      `Saldo liquidado inconsistente (${paidCents} de ${amountCents} centavos) — invariante paidCents ≤ amountCents violado.`,
    );
  }
  if (paidCents === 0) return 'OPEN';
  if (paidCents === amountCents) return 'PAID';
  return 'PARTIALLY_PAID';
}

/** Payment lifecycle. Cancel is a status flip (+ settlement reversal), never a hard delete. */
export const PAYMENT_STATUSES = ['ACTIVE', 'CANCELLED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/**
 * Inventory-purchase predicate (INCR-INVENTORY D3(b) + BE-INCR-NFE F0-1b). A Payable debits `1.1.6
 * Estoques` (instead of an expense leaf) when it is EITHER:
 *   - a SINGLE-SKU inventory purchase — carries BOTH `inventoryProductRef` and `inventoryQty` (the
 *     original INCR-INVENTORY shape; one StockMovement INBOUND at `amountCents`), OR
 *   - a MULTI-ITEM NF-e purchase (F-NFE7→a) — carries `inventoryMultiItem = true`; the total liability
 *     lives on the row while the per-SKU breakdown lives OUTSIDE it (N StockMovement INBOUND driven by
 *     the create path, sourceId=payableId). In this mode `inventoryProductRef`/`inventoryQty` are null
 *     (there is no single SKU), so the flag — not a sentinel productRef — is what routes the debit.
 * Either way the recognition debit is 1.1.6 and `expenseAccountId` is null. The service branches every
 * posting path (create, reconcile re-drive, cancel) on this predicate so an `expenseAccountId=null`
 * inventory row is never treated as a dangling expense payable. Use `hasSingleInventorySku` to tell the
 * two inventory shapes apart where the single-SKU columns are actually consumed.
 */
export function isInventoryPurchase(payable: {
  inventoryProductRef?: string | null;
  inventoryQty?: number | null;
  inventoryMultiItem?: boolean | null;
}): boolean {
  return hasSingleInventorySku(payable) || payable.inventoryMultiItem === true;
}

/**
 * SINGLE-SKU inventory shape (INCR-INVENTORY D3(b)): the row itself carries the one product+qty that
 * the create/reconcile paths receive as a single StockMovement. FALSE for a multi-item NF-e purchase
 * (whose SKUs live in the driven movements, not on the row) — so a multi-item row is never fed to
 * `receiveStock` with a null `inventoryProductRef`.
 */
export function hasSingleInventorySku(payable: {
  inventoryProductRef?: string | null;
  inventoryQty?: number | null;
}): boolean {
  return payable.inventoryProductRef != null && payable.inventoryQty != null;
}

/**
 * Onda 2.1 — código do erro "o razão JÁ está estornado, mas o subrazão não comporta o estorno" (invariante
 * `paidCents ≥ pagamento` violado). Não há o que retentar: o reconcile conta como BLOCKED (lista local, NÃO a
 * `SYNC_SKIP_ERROR_CODES` das pontes) e deixa o título para intervenção humana.
 */
export const PAYMENT_REVERSAL_INVARIANT_CODE = 'PAYMENT_REVERSAL_INVARIANT_VIOLATED';

/** CANCELLING PR-0 (0.8): escrita nova (baixa, recebimento de estoque, apropriação, edição) sobre título em cancelamento ⇒ 409. */
export const TITULO_EM_CANCELAMENTO_CODE = 'TITULO_EM_CANCELAMENTO';
/** CANCELLING PR-0 (0.4 ii): o CAS de intenção perdeu a corrida (o título mudou entre a leitura e a tx) ⇒ 409. */
export const TITULO_MUDOU_DURANTE_O_CANCELAMENTO_CODE = 'TITULO_MUDOU_DURANTE_O_CANCELAMENTO';
/** `sourceType` das pendências do cancelamento do AP (bandeja de reconcile). */
export const PAYABLE_CANCEL_PENDING_SOURCE_TYPE = 'payable.cancel';
export const PAYMENT_CANCEL_PENDING_SOURCE_TYPE = 'payment.cancel';
/** CANCELLING PR-2 (§4.4) — o título em trânsito (`PAYING` no AP, `RECEIVING` no AR); `sourceId` = id do título. */
export const SUBLEDGER_SETTLEMENT_PENDING_SOURCE_TYPE = 'subledger.settlement';

/**
 * Dual fato gerador — two distinct ledger events keyed on DISTINCT source ids (D3):
 *   - recognition posts under `sourceId = payableId`,
 *   - settlement posts under `sourceId = paymentId` (NEVER payableId — else a re-payment after a
 *     reversal would hit the idempotent-return of the reverted entry, T7).
 */
export const AP_PAYABLE_SOURCE_TYPE = 'ap.payable';
export const AP_PAYMENT_SOURCE_TYPE = 'ap.payment';

/**
 * BE-INCR-RETENCOES-FONTE PR-2 (item 15; F-RET-10 a): a baixa SEM caixa da retenção feita — `PayablePayment` de kind
 * `WITHHOLDING`, posta sob `sourceId = paymentId` como D 2.1.2 / C conta a recolher do tributo (papel do perfil fiscal).
 * `method = 'NONE'` só com esse kind (item 14): o mapa fechado de método segue valendo para o PAYMENT.
 */
export const AP_WITHHOLDING_SOURCE_TYPE = 'ap.withholding';
export const WITHHOLDING_KIND = 'WITHHOLDING' as const;
export const WITHHOLDING_METHOD = 'NONE' as const;
/** Item 19 (F-RET-11 a): o título de imposto da retenção feita (sem reconhecimento próprio; baixa debita `liabilityAccountId`). */
export const PAYABLE_ORIGIN_WITHHOLDING_TAX = 'WITHHOLDING_TAX' as const;

/**
 * Closed payment-method → CREDIT (Asset) account map for the settlement leg (D2):
 * D `2.1.2 Fornecedores a Pagar` / C the account the cash left from. `Cash` credits Caixa
 * (`1.1.3`), the bank rails credit Banco (`1.1.1`) — so a Pix/TED/Boleto settlement becomes a
 * bank-reconciliation candidate automatically (D9). The map is CLOSED: an unknown method
 * REJECTS (`resolvePaymentMethodAccount`), never defaults silently (param-aceito-e-ignorado-e-bug).
 * The codes are the stable canonical Asset leaves in ChartOfAccountsFixture.
 */
export const PAYMENT_METHOD_ACCOUNTS: Readonly<Record<string, string>> = {
  Cash: CAIXA_CODE,
  Pix: BANCO_CODE,
  TED: BANCO_CODE,
  Boleto: BANCO_CODE,
};

/** Accepted payment methods (DTO enum source of truth). */
export const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_ACCOUNTS) as [string, ...string[]];

/** Resolve the credit account code for a method, or REJECT (closed map, D2). */
export function resolvePaymentMethodAccount(method: string): string {
  const code = PAYMENT_METHOD_ACCOUNTS[method];
  if (!code) {
    throw new ValidationError(
      `Método de pagamento '${method}' não é suportado (use um de: ${PAYMENT_METHODS.join(', ')}).`,
    );
  }
  return code;
}

/**
 * Rename-on-delete transform for the business key (D3): on cancel/soft-delete, the
 * `documentNumber` is rewritten to `deleted:<id>:<documentNumber>` in the SAME tx so the
 * @@unique([userId,unitId,supplierName,documentNumber]) frees the original key and a re-create
 * of the same supplier×document does not trip P2002 (unique-de-idempotencia-x-soft-delete).
 * A null documentNumber stays null (SQLite already treats NULL as distinct).
 */
export function deletedDocumentNumber(id: string, documentNumber: string | null): string | null {
  if (documentNumber === null) return null;
  return `deleted:${id}:${documentNumber}`;
}
