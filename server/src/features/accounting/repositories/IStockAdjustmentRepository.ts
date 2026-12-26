import type { Prisma, StockAdjustment } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { CoveringAdjustment } from '../domain/openingOverlapPlan';
import type { AdjustmentBlockedReason, StockAdjustmentKind, StockAdjustmentStatus } from '../models/StockAdjustment.model';

export type StockAdjustmentWithLineCount = StockAdjustment & { _count: { lines: number } };
export type StockAdjustmentWithLines = Prisma.StockAdjustmentGetPayload<{ include: { lines: true } }>;

/** Exclusive possession of the steps: who runs them and until when. */
export interface AdjustmentLease {
  owner: string;
  now: Date;
  until: Date;
}

export interface CreateStockAdjustmentLineData {
  productRef: string;
  qtyDelta: number;
  valueCents: number;
  unitCostCents: number | null;
}

export interface CreateStockAdjustmentData {
  clientKey: string;
  bodyHash: string;
  kind: StockAdjustmentKind;
  status: StockAdjustmentStatus;
  occurredOn: string;
  note: string | null;
  valueCents: number;
  postCents: number;
  leaseOwner: string | null;
  leaseUntil: Date | null;
  lines: CreateStockAdjustmentLineData[];
}

/**
 * Repository contract for the stock adjustment document (`stock_adjustments` + `stock_adjustment_lines`). The ONLY place
 * with `prisma.stockAdjustment.*` access. Tenancy is two-level via AccountingScope; the header soft-deletes, the lines are
 * append-only. `create` takes the transaction as a required argument: the intent only exists together with the subledger
 * movements of its lines (EV-5).
 */
export interface IStockAdjustmentRepository {
  /** P2002 on `(userId, unitId, clientKey)` when the key was already used in the unit. */
  create(scope: AccountingScope, data: CreateStockAdjustmentData, tx: Prisma.TransactionClient): Promise<StockAdjustmentWithLines>;

  findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<StockAdjustmentWithLines | null>;

  findByClientKey(scope: AccountingScope, clientKey: string, tx?: Prisma.TransactionClient): Promise<StockAdjustmentWithLines | null>;

  /** The documents of these keys, without the lines. A key nobody used stays out. */
  findManyByClientKeys(scope: AccountingScope, clientKeys: string[]): Promise<StockAdjustment[]>;

  /** One page, the newest first, without the lines: only how many each document has. */
  findManyByUnit(scope: AccountingScope, page: { skip: number; limit: number }): Promise<{ items: StockAdjustmentWithLineCount[]; total: number }>;

  /** Σ `coveredCents` of the adjustments that hold the imported opening balance: every one with a live intent or effect. */
  sumCoveredCents(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<number>;

  /** The adjustments `sumCoveredCents` adds up, the oldest first, with the reason that stops the opening-balance guard, if any. */
  findCovering(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<Array<CoveringAdjustment & { blockedReason: string | null }>>;

  /** Every tenant's units with an applied adjustment. For the reconcile. */
  findUnitsWithApplied(): Promise<Array<{ userId: string; unitId: string }>>;

  /** The reason the opening-balance guard of an `APPLIED` adjustment stopped; `null` clears it. `false`: it is not applied any more. */
  setBlockedReason(scope: AccountingScope, id: string, blockedReason: AdjustmentBlockedReason | null, tx?: Prisma.TransactionClient): Promise<boolean>;

  setCoverage(scope: AccountingScope, id: string, coverage: { coveredCents: number; postCents: number }, tx: Prisma.TransactionClient): Promise<StockAdjustmentWithLines>;

  /** Takes the possession of an intent (`APPLYING` or `REVERSING`) nobody holds at `now` and clears its old reason. `false`: held or finished. */
  claimLease(scope: AccountingScope, id: string, lease: AdjustmentLease, tx?: Prisma.TransactionClient): Promise<boolean>;

  /** The day of the entry still to be posted (`occurredOn`) or reversed (`reversalDate`). In the transaction that took the possession. */
  changeDate(scope: AccountingScope, id: string, date: { occurredOn: string } | { reversalDate: string }, tx: Prisma.TransactionClient): Promise<boolean>;

  /** Every tenant's intents not touched since `untouchedSince` and held by nobody at `now`, the oldest first. For the reconcile. */
  findStalled(now: Date, untouchedSince: Date): Promise<Array<{ id: string; userId: string; unitId: string }>>;

  /**
   * `from` → `REVERSING` together with the possession, when nobody holds it at `now`. In the same transaction as the subledger
   * movements of the reversal: if one of them is refused, the state does not move either. `false`: held, or in another state.
   */
  startReversal(
    scope: AccountingScope,
    id: string,
    from: Extract<StockAdjustmentStatus, 'APPLIED' | 'APPLYING'>,
    data: { reversalDate: string; reversalReason: string | null; lease: AdjustmentLease },
    tx: Prisma.TransactionClient,
  ): Promise<boolean>;

  /**
   * Extends a possession still held by `owner` and valid past `validPast`. `false`: stop, somebody else may own the steps. With the
   * `tx` of the write it protects, nobody can take over between the two.
   */
  renewLease(scope: AccountingScope, id: string, lease: { owner: string; validPast: Date; until: Date }, tx?: Prisma.TransactionClient): Promise<boolean>;

  /** Gives the possession back; `blockedReason` is written only when the steps stopped on a rule. */
  releaseLease(scope: AccountingScope, id: string, owner: string, blockedReason?: AdjustmentBlockedReason): Promise<boolean>;

  /** `APPLYING` → `APPLIED` with the entry id, only by the holder. */
  markApplied(scope: AccountingScope, id: string, owner: string, entryId: string | null, tx: Prisma.TransactionClient): Promise<boolean>;

  /** `REVERSING` → `REVERSED` with the id of the reversal entry (null when nothing had been posted), only by the holder. */
  markReversed(scope: AccountingScope, id: string, owner: string, reversalEntryId: string | null, tx: Prisma.TransactionClient): Promise<boolean>;

  /** Long enough for the subledger movements of a 500-line document. */
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
