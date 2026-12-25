import type { Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { StockAdjustmentKind, StockAdjustmentStatus } from '../models/StockAdjustment.model';

export type StockAdjustmentWithLines = Prisma.StockAdjustmentGetPayload<{ include: { lines: true } }>;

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

  /** Σ `coveredCents` of the adjustments that hold the imported opening balance: every one with a live intent or effect. */
  sumCoveredCents(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<number>;

  setCoverage(scope: AccountingScope, id: string, coverage: { coveredCents: number; postCents: number }, tx: Prisma.TransactionClient): Promise<StockAdjustmentWithLines>;

  /** Long enough for the subledger movements of a 500-line document. */
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
