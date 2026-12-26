import type { Prisma, ReconcilePendingItem } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

/** Data captured by a reconcile pass when an item fails or is blocked (Fork 2-b, callback). */
export interface ReconcilePendingCapture {
  sourceType: string;
  sourceId: string;
  reasonCode: string; // ReconcilePendingReasonCodeValue (kept as `string` here — the Prisma column is untyped)
  reasonDetail: string;
}

/**
 * Repository contract for `reconcile_pending_items` (BE-INCR-RECONCILE-PENDING, nó C7).
 * Two-level tenancy via AccountingScope (ownerUserId + unitId), mirroring IPayableRepository.
 * Every method takes an optional `tx` so callers can propagate a transaction.
 */
export interface IReconcilePendingRepository {
  /**
   * Upsert-by-identity (checklist item 2): the SAME row is created on first capture, and
   * REOPENED (resolvedAt reset to null, attempts incremented, firstSeenAt preserved) if it had
   * been resolved and the same (sourceType,sourceId) fails/blocks again. Forced by
   * `@@unique([userId,unitId,sourceType,sourceId])` — a second row for the same key would P2002
   * (memória `unique-de-idempotencia-x-soft-delete`), so reopening the existing row is the only
   * representable choice, not a free one.
   */
  upsertPending(
    scope: AccountingScope,
    item: ReconcilePendingCapture,
    tx?: Prisma.TransactionClient,
  ): Promise<ReconcilePendingItem>;

  /**
   * Best-effort resolve (checklist item 5): sets `resolvedAt = now()` on the pending row for this
   * identity, ONLY if one exists and is still unresolved. Returns the row count updated (0 = no
   * matching pending row — a normal, expected outcome for an item that never had one). NEVER
   * throws NotFound.
   */
  resolvePending(
    scope: AccountingScope,
    sourceType: string,
    sourceId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<number>;

  /**
   * CANCELLING PR-0 (0.9) — CAS do "alerta já enviado": `updateMany` where a pendência está aberta E `alertedAt` é nulo →
   * `alertedAt = agora`. 1 = ESTA chamada é quem alerta (a 1ª captura); 0 = já alertado (ou resolvido). `resolvePending` zera a marca,
   * então um reaparecimento depois de resolvido alerta de novo.
   */
  markAlerted(scope: AccountingScope, sourceType: string, sourceId: string, tx?: Prisma.TransactionClient): Promise<number>;

  /**
   * Bumps `attempts` on a still-unresolved row without changing `reasonCode`/`reasonDetail`
   * (checklist item 6/7: a rescan that STILL fails — e.g. a poison `MAX_CENTS_EXCEEDED` retried
   * again — must show the attempt happened, without the retry path re-describing the failure
   * itself; `retryOneReconcilePendingItem` deliberately returns only resolved/still_pending, not
   * a reason string). No-op (count 0) if the row was resolved concurrently.
   */
  bumpAttempts(
    scope: AccountingScope,
    sourceType: string,
    sourceId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<number>;

  /**
   * CANCELLING PR-2 (2.3) — primeiro registro de um item que o job de re-drive achou preso. Diferente de `upsertPending`: pendência aberta fica
   * como está (não conta tentativa) e a já resolvida recomeça do zero (`attempts` 1, `firstSeenAt` = agora), senão a idade contaria a prisão
   * anterior. Devolve a linha aberta.
   */
  registerStuck(scope: AccountingScope, item: ReconcilePendingCapture, now: Date): Promise<ReconcilePendingItem>;

  /**
   * CANCELLING PR-2 (2.5) — CAS do alerta por IDADE: pendência aberta, sem alerta desde `alertedBefore`, e intocada desde a leitura. Regrava
   * `lastSeenAt` com o próprio valor: é `@updatedAt`, e alertar não pode adiar a próxima tentativa. 1 = esta chamada é quem alerta.
   */
  markAgedAlerted(
    scope: AccountingScope,
    item: Pick<ReconcilePendingItem, 'id' | 'lastSeenAt'>,
    marks: { now: Date; alertedBefore: Date },
  ): Promise<number>;

  /** Read a single pending item by id, scoped. */
  findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<ReconcilePendingItem | null>;

  /**
   * Keyset-paginated listing (GET /api/reconcile-pending, Fork 3-b). Ordered by `id` ASC;
   * `cursor` (when given) is the `id` of the last item of the previous page — `WHERE id > cursor`.
   * Returns one extra row internally to compute `hasMore` without a second COUNT query.
   */
  findManyByUnit(
    scope: AccountingScope,
    params: { reasonCode?: string; includeResolved: boolean; cursor?: string; limit: number },
  ): Promise<{ items: ReconcilePendingItem[]; hasMore: boolean }>;

  /**
   * All unresolved pending items in scope, optionally restricted to a subset of ids (rescan
   * command, Fork 3/checklist item 6). Empty/absent `ids` = every unresolved row of the scope.
   */
  findUnresolved(
    scope: AccountingScope,
    ids?: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<ReconcilePendingItem[]>;

  /**
   * CICLO-FISCAL PR-1 — pendências abertas da PJ, em todas as unidades, vistas desde `since`. A pendência não guarda a
   * competência: a de uma venda do mês nunca é anterior ao começo dele, então o corte não deixa nenhuma de fora.
   */
  countOpenSince(ownerUserId: string, since: Date): Promise<number>;

  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
