/**
 * AccountingSync — application-level integration port (Incremento B).
 *
 * Lets a CONSUMER module (e.g. CRM) book a balanced journal entry when a domain
 * fact occurs, WITHOUT crossing the §2.1 boundary: this port lives in the
 * accounting (Prisma first-class) world, never inside the DynamicTable engine,
 * and is invoked POST-COMMIT from a controller / integration layer — never from
 * inside DynamicTableService.runInTransaction.
 *
 * Consistency model: the source event and the accounting posting are NOT a single
 * distributed transaction (postEntry opens its own root tx; SQLite can't nest).
 * The posting is eventually consistent and made safe by PostingService's built-in
 * idempotency on (sourceType, sourceId) — see ADR-B01.
 */

import { AppError } from '../../../lib/errors';

/**
 * A domain fact that should produce a journal entry. Discriminated by `sourceType`.
 * The RAW source amount (reais, float) is carried here — conversion to integer
 * cents happens in the mapper (the money boundary), never before.
 */
/**
 * Vocabulário `sale.*` dos mappers escritos à mão e do golden (BE-INCR-KIT-SETOR PR-6, item 48): segue literal para
 * quem precisa de exaustividade (`TieOutDiagnosticService`); só a porta (`AccountingEvent.sourceType`) alarga.
 *  NOTE: 'crm.opportunity.won' was RETIRED from this union (ADR-CRM-AR-SEAM) — CRM Won deals
 *  now create a Contas a Receber via CrmReceivableBridge instead of posting directly; the
 *  string survives only as CRM_LEGACY_SOURCE_TYPE (legacy-era guard + old ledger entries).
 */
export type SaleSourceType =
  | 'sale.finalized'
  | 'sale.cogs'
  | 'sale.returned'
  | 'sale.settled'
  | 'sale.package.sold'
  | 'sale.package.expired';

/**
 * Formato de um `sourceType`/`eventKey` de negócio (BE-INCR-KIT-SETOR PR-6, item 46; F-KB-4 → b): o vocabulário é
 * aberto — quem declara as chaves válidas é o kit (`operationalSchema`), não esta união.
 */
export const EVENT_KEY_PATTERN = /^[a-z][a-z0-9]*(\.[a-z0-9_]+)+$/;

/**
 * A domain fact that should produce a journal entry. Discriminated by `sourceType`.
 * The RAW source amount (reais, float) is carried here — conversion to integer
 * cents happens in the mapper (the money boundary), never before.
 */
export type AccountingEvent = {
  /** Stable event-kind key (formato `EVENT_KEY_PATTERN`). Also the JournalEntry.sourceType (idempotency axis 1).
   *  Aberto desde o PR-6 do KIT-SETOR: um kit novo declara evento novo sem editar o núcleo (item 49). */
  sourceType: string;
  /** The source record id. JournalEntry.sourceId (idempotency axis 2). */
  sourceId: string;
  /** Tenancy unit of the SOURCE record — never defaulted or inferred elsewhere. */
  unitId: string;
  /** Raw monetary amount in currency units (reais, float). Mapper → integer cents. */
  amount: number;
  /** Currency code of the source amount. */
  currency: string;
  /** When the fact occurred (ISO) — used as the accounting date. */
  occurredAt: string;
  /** Human label for the entry description. */
  label: string;
  /**
   * Settlement only (Incremento D / D1): the sale's paymentMethod, used by
   * SaleSettledMapper to pick the debit account (Caixa/Banco/A Receber Cartão/Pacotes
   * Pré-pagos). Undefined for every other event kind — the mapper that needs it validates it.
   */
  paymentMethod?: string;
  /**
   * Settlement only (RETENCOES-FONTE item 25): o INSTANTE do pagamento. Decide se a nota com ISS retido já valia quando o
   * cliente pagou (recebimento pelo líquido). Ausente ⇒ recebimento pelo bruto; `occurredAt` é só o dia e não serve.
   */
  paidAt?: string;
  /**
   * Revenue-recognition events only (ADR-INCR-REVENUE-SPLIT): raw per-nature line subtotals
   * (reais), so the mapper can split the credit across `3.1 Receita de Serviços` and
   * `3.3 Receita de Revenda`. Carried by 'sale.finalized'. When absent (or both zero),
   * the mapper falls back to a single `3.1` credit (backwards-compatible).
   */
  revenueByNature?: { serviceReais: number; productReais: number };
  /**
   * Cost-of-goods only (INCR-INVENTORY, `sale.cogs`): the sale's total CMV, ALREADY in
   * integer cents (computed by `InventoryService.recordSaleCogs` from the moving-average
   * subledger — D5/D6). Undefined for every other event kind. `SaleCogsMapper` reads THIS
   * (never `amount`); the value never crosses a float boundary.
   */
  costCents?: number;
  /**
   * Package expiry only (BE-INCR-PACOTE-VALIDADE item 10, `sale.package.expired`): the liability released
   * when a prepaid balance expires unused, ALREADY in integer cents (the `expiry` movement of the subledger,
   * `PackageBalanceService.expireDue`). Only the `performance_liability_release` archetype reads it; the
   * value never crosses a float (precedent: `costCents` of `sale.cogs`).
   */
  releasedCents?: number;
};

/** Result of a sync: the (possibly pre-existing, via idempotency) journal entry id. */
export interface SyncResult {
  entryId: string;
}

/**
 * Retired direct-posting sourceType of the CRM seam (ADR-CRM-AR-SEAM). No longer in the
 * AccountingEvent union — no code emits it — but the string survives in old ledger entries:
 * CrmReceivableBridge uses it as the legacy-era idempotency guard and TieOutDiagnosticService
 * still aggregates that CLOSED legacy population on 1.1.2.
 */
export const CRM_LEGACY_SOURCE_TYPE = 'crm.opportunity.won';

/**
 * Error codes the best-effort bridges skip+log (and the reconcile re-drive classifies as
 * BLOCKED, never retriable-failed). Project rule (`erro-especifico-para-skip-em-job`): skip
 * ONLY on a specific code, never on a base error class — anything else stays a loud failure
 * left for reconciliation.
 *   • ACCOUNTING_PERIOD_NOT_OPEN — transient by admin action (period reopens later);
 *   • MAX_CENTS_EXCEEDED — POISON: the source amount exceeds the MAX_CENTS policy ceiling and the
 *     event can NEVER succeed until the source itself is fixed; retrying it every cycle is the
 *     infinite poison-loop Council 1.5 names;
 *   • NO_MAPPER_FOR_UNIT — sem mapper para (unidade, evento): ou a unidade não tem binding `Active` (ativar o
 *     binding; depois recarga — F-I4-4 — e rescan), ou o binding não cobre o evento (bug de cobertura do
 *     `compile()`: recompilar). Pulado por decisão do dono (F-I5-3 a) — a pendência é o sinal, não o log
 *     (BE-INCR-ONBOARDING-ACTIVATION item 3);
 *   • UNKNOWN_EVENT_KEY — nenhum kit declara o evento (bug de fiação de quem o emite; KIT-SETOR PR-6 item 47). Pulado
 *     por decisão do dono, contra a recomendação (D-2026-10-14-I4-I5-LACUNAS-EXECUCAO L-2) — mesmo raciocínio do
 *     F-I5-3 a: a pendência com código próprio é o sinal.
 *   • STOCK_NOT_VALUED — a venda baixou produto sem valor no estoque contábil: falha até alguém valorar o produto
 *     (BE-INCR-ESTOQUE-COM-VALOR EV-3; `StockNotValuedError`).
 */
export const SYNC_SKIP_ERROR_CODES = [
  'ACCOUNTING_PERIOD_NOT_OPEN',
  'MAX_CENTS_EXCEEDED',
  'NO_MAPPER_FOR_UNIT',
  'UNKNOWN_EVENT_KEY',
  'STOCK_NOT_VALUED',
] as const;

/**
 * Returns the skip-listed code carried by `error`, or null when the error must NOT be skipped.
 * Reads `AppError.errorCode` — the previous inline checks in the bridges read a non-existent
 * `.code` property, so the period-closed skip NEVER fired (dead branch, fixed here for the class).
 */
export function syncSkipErrorCode(error: unknown): string | null {
  if (error instanceof AppError && (SYNC_SKIP_ERROR_CODES as readonly string[]).includes(error.errorCode)) {
    return error.errorCode;
  }
  return null;
}

/**
 * The integration port. Implementations resolve the event to a balanced
 * PostEntryInput (via a mapper) and delegate to PostingService.postEntry —
 * which owns the balance invariant, atomicity and idempotency.
 */
export interface AccountingSyncPort {
  sync(scope: import('../../platform/public/accountingScope.types').AccountingScope, event: AccountingEvent): Promise<SyncResult>;
}

/**
 * Pure builder for the "sale finalized" event (Incremento C) — shared by the
 * bridge (live trigger, post-commit) and the reconciliation job (re-drive) so both
 * emit identical events. Carries the raw float `totalAmount`; the mapper converts to
 * cents. The accounting fact is recognized on sale.status === 'Finalized' regardless
 * of paymentStatus (revenue → A Receber); settlement is a separate Incremento D.
 */
export function buildSaleFinalizedEvent(fields: {
  saleId: string;
  unitId: string;
  amount: number;
  currency: string;
  occurredAt: string;
  label: string;
  /** Raw per-nature subtotals (reais) for the revenue split (ADR-INCR-REVENUE-SPLIT). Optional:
   *  when omitted the mapper books a single `3.1` credit (backwards-compatible). */
  revenueByNature?: { serviceReais: number; productReais: number };
}): AccountingEvent {
  return {
    sourceType: 'sale.finalized',
    sourceId: fields.saleId,
    unitId: fields.unitId,
    amount: fields.amount,
    currency: fields.currency,
    occurredAt: fields.occurredAt,
    label: fields.label,
    revenueByNature: fields.revenueByNature,
  };
}

/**
 * Pure builder for the "sale cost-of-goods" event (INCR-INVENTORY, Body 2 / O-2) — shared by
 * the finalized-sale bridge (live trigger, post-commit, 2nd emission after revenue) and the
 * reconciliation job (re-drive) so both emit identical events. Carries the CMV ALREADY in integer
 * cents (`costCents`, from `InventoryService.recordSaleCogs`); the mapper does NOT reconvert — it
 * only validates the Int. `amount` is unused for this event kind (set to 0), mirroring how
 * `paymentMethod`/`revenueByNature` are event-specific and read only by their own mapper.
 *
 * Uses a DISTINCT sourceType ('sale.cogs') so the CMV entry (D 4.2 / C 1.1.6) never collides
 * with the revenue entry ('sale.finalized') on @@unique([userId,unitId,sourceType,sourceId])
 * — revenue and CMV coexist for the same saleId. occurredAt should match the sale's date (the same
 * accounting date used for the revenue entry).
 */
export function buildSaleCogsEvent(fields: {
  saleId: string;
  unitId: string;
  costCents: number;
  currency: string;
  occurredAt: string;
  label: string;
}): AccountingEvent {
  return {
    sourceType: 'sale.cogs',
    sourceId: fields.saleId,
    unitId: fields.unitId,
    // amount is unused for this event kind — the mapper reads costCents (integer cents), never a float.
    amount: 0,
    costCents: fields.costCents,
    currency: fields.currency,
    occurredAt: fields.occurredAt,
    label: fields.label,
  };
}

/**
 * Pure builder for the "sale returned" event (Incremento D, devolução) — shared by
 * the reversal bridge (live trigger, post-commit) and the reconciliation job (re-drive) so
 * both emit identical events. Carries the raw float `totalAmount`; the mapper converts to
 * cents. A return is NOT a reversal of the finalized entry: it books a SEPARATE contra-revenue
 * entry (D 3.2 Devoluções / C 1.1.2 A Receber), so the original revenue stays posted and net
 * revenue is reduced by the return (D2-Q5: distinct effect from a cancellation).
 */
export function buildSaleReturnedEvent(fields: {
  saleId: string;
  unitId: string;
  amount: number;
  currency: string;
  occurredAt: string;
  label: string;
}): AccountingEvent {
  return {
    sourceType: 'sale.returned',
    sourceId: fields.saleId,
    unitId: fields.unitId,
    amount: fields.amount,
    currency: fields.currency,
    occurredAt: fields.occurredAt,
    label: fields.label,
  };
}

/**
 * Pure builder for the "sale settled" event (Incremento D / D1, baixa de A Receber) —
 * shared by the settlement bridge (live trigger, post-commit) and the reconciliation job
 * (re-drive) so both emit identical events. Carries the raw float `totalAmount` AND the
 * `paymentMethod` (the mapper needs it to pick the debit account); the mapper converts to cents.
 *
 * The settlement is recognized on status === 'Finalized' && paymentStatus === 'Paid' (D1-Q1).
 * It uses a DISTINCT sourceType ('sale.settled') so it never collides with the revenue
 * entry ('sale.finalized') on @@unique([userId,unitId,sourceType,sourceId]) — revenue and
 * settlement coexist for the same saleId. occurredAt should be the sale's paidAt (D1-Q2).
 */
export function buildSaleSettledEvent(fields: {
  saleId: string;
  unitId: string;
  amount: number;
  currency: string;
  occurredAt: string;
  paymentMethod: string;
  paidAt?: string;
  label: string;
}): AccountingEvent {
  return {
    sourceType: 'sale.settled',
    sourceId: fields.saleId,
    unitId: fields.unitId,
    amount: fields.amount,
    currency: fields.currency,
    occurredAt: fields.occurredAt,
    paymentMethod: fields.paymentMethod,
    ...(fields.paidAt ? { paidAt: fields.paidAt } : {}),
    label: fields.label,
  };
}

/**
 * Pure builder for the "package expired" event (BE-INCR-PACOTE-VALIDADE item 10) — shared by the expiry
 * pass and the posting re-drive (item 11) so both emit identical events. `sourceId` is the expiry movement
 * key (`expiry:<balanceId>:<expiresOn>`), so `@@unique([userId,unitId,sourceType,sourceId])` makes the
 * posting idempotent per expiry. `occurredAt` = `expiresOn + 1` (F-PV-5 a). `amount` is unused (0): the
 * mapper reads `releasedCents`.
 */
export function buildSalePackageExpiredEvent(fields: {
  movementKey: string;
  unitId: string;
  releasedCents: number;
  occurredAt: string;
  label: string;
  currency: string;
}): AccountingEvent {
  return {
    sourceType: 'sale.package.expired',
    sourceId: fields.movementKey,
    unitId: fields.unitId,
    amount: 0,
    releasedCents: fields.releasedCents,
    currency: fields.currency,
    occurredAt: fields.occurredAt,
    label: fields.label,
  };
}

/**
 * Pure builder for the "package sold" event (Incremento G P4, origem) — shared by
 * the package-sold bridge (live trigger, post-commit) and the reconciliation job (re-drive)
 * so both emit identical events. Carries the raw float `totalAmount`; the mapper converts to
 * cents.
 *
 * An all-Package sale is prepaid: selling it does NOT recognize revenue (that is deferred to
 * consumption). It books the OBLIGATION instead — D 1.1.2 A Receber / C 2.1.1 Pacotes
 * Pré-pagos — under a DISTINCT sourceType ('sale.package.sold') so it never collides with the
 * (gated-out) revenue entry on @@unique([userId,unitId,sourceType,sourceId]).
 */
export function buildSalePackageSoldEvent(fields: {
  saleId: string;
  unitId: string;
  amount: number;
  currency: string;
  occurredAt: string;
  label: string;
}): AccountingEvent {
  return {
    sourceType: 'sale.package.sold',
    sourceId: fields.saleId,
    unitId: fields.unitId,
    amount: fields.amount,
    currency: fields.currency,
    occurredAt: fields.occurredAt,
    label: fields.label,
  };
}
