import {
  reconcileCrmReceivables,
  reconcileSaleSales,
  reconcileSaleCancellations,
  reconcileSaleReturns,
  withReturnedSalesPendingRevenue,
  reconcileSaleSettlements,
  reconcileSalePackageOrigin,
  reconcileSalePackageConsumption,
  reconcilePackageBalanceVsLiability,
  type CrmReceivableReconcileDeps,
  type SaleReconcileDeps,
  type SaleCancellationReconcileDeps,
  type SaleReturnReconcileDeps,
  type SaleSettlementReconcileDeps,
  type SalePackageOriginReconcileDeps,
  type SalePackageConsumptionReconcileDeps,
  type PackageBalanceVsLiabilityDeps,
  type WonOpportunity,
  type FinalizedSale,
  type CancelledSale,
  type ReturnedSale,
  type SettledSale,
  type PackageOriginSale,
  type PackageConsumptionSale,
  withReconcileWatermark,
  RECONCILE_WATERMARK_EPOCH,
  OVERLAP_MS,
  RECONCILE_WATERMARK_JOB,
  type ReconcileWatermarkDeps,
} from '../accountingSyncReconcile.job';
import type { AccountingScope } from '../../features/platform/public/accountingScope.types';
import type { AccountingEvent } from '../../features/accounting/ports/AccountingSyncPort';
import type { WonOpportunityFact } from '../../features/accounting/services/bridges/CrmReceivableBridge';
import { AccountingPeriodNotOpenError, MaxCentsExceededError, NoMapperForUnitError, UnknownEventKeyError } from '../../lib/errors';

// Mock heavy/IO module-level imports — the CORE function under test uses none of them
// (it operates purely over injected deps), but importing the job module loads them.
jest.mock('../../lib/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('../../lib/factory', () => ({ __esModule: true, getFactory: jest.fn() }));
import { logger } from '../../lib/logger';

jest.mock('../../lib/logger', () => ({
  __esModule: true,
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn(), event: jest.fn() },
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn(), event: jest.fn() },
}));

function opp(over: Partial<WonOpportunity> = {}): WonOpportunity {
  return {
    ownerUserId: 'owner-1',
    opportunityId: 'opp-1',
    unitId: 'unit-1',
    amount: 1000,
    occurredAt: '2026-06-25T00:00:00.000Z',
    label: 'Deal',
    accountRef: 'acc-row-1',
    ...over,
  };
}

function buildDeps(over: Partial<CrmReceivableReconcileDeps> = {}): CrmReceivableReconcileDeps {
  return {
    listWonOpportunities: jest.fn(async () => [opp()]),
    book: jest.fn(async () => ({ outcome: 'created' as const, receivableId: 'recv-1' })),
    ...over,
  };
}

describe('reconcileCrmReceivables', () => {
  beforeEach(() => jest.clearAllMocks());

  it('creates the Contas a Receber for a Won opportunity not yet booked', async () => {
    const deps = buildDeps();
    const summary = await reconcileCrmReceivables(deps);

    expect(deps.book).toHaveBeenCalledTimes(1);
    expect(summary).toEqual({ total: 1, synced: 1, idempotentHits: 0, failed: 0 });
  });

  it('classifies already_booked (incl. user-cancelled tombstone) as an idempotent hit', async () => {
    const deps = buildDeps({ book: jest.fn(async () => ({ outcome: 'already_booked' as const })) });
    const summary = await reconcileCrmReceivables(deps);

    expect(summary).toEqual({ total: 1, synced: 0, idempotentHits: 1, failed: 0 });
  });

  it('classifies a legacy direct entry (retired crm.opportunity.won posting) as an idempotent hit', async () => {
    const deps = buildDeps({ book: jest.fn(async () => ({ outcome: 'legacy_entry' as const })) });
    const summary = await reconcileCrmReceivables(deps);

    expect(summary).toEqual({ total: 1, synced: 0, idempotentHits: 1, failed: 0 });
  });

  it('derives owner=actor from the source record, never crosses unit/tenant, and passes the fact through', async () => {
    const book = jest.fn((_s: AccountingScope, _f: WonOpportunityFact) =>
      Promise.resolve({ outcome: 'created' as const, receivableId: 'recv-A' }),
    );
    const deps = buildDeps({
      listWonOpportunities: jest.fn(async () => [
        opp({ ownerUserId: 'owner-A', unitId: 'unit-A', opportunityId: 'opp-A', amount: 250 }),
      ]),
      book,
    });

    await reconcileCrmReceivables(deps);

    const [scope, fact] = book.mock.calls[0]!;
    expect(scope.ownerUserId).toBe('owner-A');
    expect(scope.actorUserId).toBe('owner-A'); // owner-as-actor in the system re-drive
    expect(scope.unitId).toBe('unit-A'); // unit of the SOURCE record, not crossed
    expect(fact.opportunityId).toBe('opp-A');
    expect(fact.amount).toBe(250);
    expect(fact.accountRef).toBe('acc-row-1');
  });

  it('continues processing after an isolated failure', async () => {
    const book = jest
      .fn()
      .mockResolvedValueOnce({ outcome: 'created', receivableId: 'r1' })
      .mockRejectedValueOnce(new Error('boom')) // middle item fails
      .mockResolvedValueOnce({ outcome: 'created', receivableId: 'r3' });
    const deps = buildDeps({
      listWonOpportunities: jest.fn(async () => [
        opp({ opportunityId: 'opp-1' }),
        opp({ opportunityId: 'opp-2' }),
        opp({ opportunityId: 'opp-3' }),
      ]),
      book: book as jest.Mock,
    });

    const summary = await reconcileCrmReceivables(deps);

    expect(book).toHaveBeenCalledTimes(3); // did not stop at the failure
    expect(summary).toEqual({ total: 3, synced: 2, idempotentHits: 0, failed: 1 });
    // ADR-OBSERVABILIDADE item 4: the per-item failure is the P4 catalog event.
    expect(logger.event).toHaveBeenCalledWith('error', 'job.reconcile_item_failed', expect.any(String), expect.objectContaining({ sourceId: 'opp-2' }));
  });

  it('classifies a MAX_CENTS_EXCEEDED poison from the bridge as BLOCKED (not failed) and continues', async () => {
    const book = jest
      .fn()
      .mockRejectedValueOnce(new MaxCentsExceededError('1.1.5', 2_147_483_648, 2_147_483_647))
      .mockResolvedValueOnce({ outcome: 'created', receivableId: 'r2' });
    const deps = buildDeps({
      listWonOpportunities: jest.fn(async () => [
        opp({ opportunityId: 'poison' }),
        opp({ opportunityId: 'healthy' }),
      ]),
      book: book as jest.Mock,
    });

    const summary = await reconcileCrmReceivables(deps);

    // Poison is DEFERRED, not spun as a retriable failure — and the batch continued.
    expect(summary).toEqual({ total: 2, synced: 1, idempotentHits: 0, failed: 0, blocked: 1 });
    expect(book).toHaveBeenCalledTimes(2);
  });

  it('classifies ACCOUNTING_PERIOD_NOT_OPEN (bridge R2 preflight) as BLOCKED — defers row-free', async () => {
    const deps = buildDeps({
      book: jest.fn().mockRejectedValueOnce(new AccountingPeriodNotOpenError(2026, 6)) as jest.Mock,
    });

    const summary = await reconcileCrmReceivables(deps);

    expect(summary).toEqual({ total: 1, synced: 0, idempotentHits: 0, failed: 0, blocked: 1 });
  });

  it('fails an opportunity with no unitId without calling book, and continues', async () => {
    const book = jest.fn(async () => ({ outcome: 'created' as const, receivableId: 'r' }));
    const deps = buildDeps({
      listWonOpportunities: jest.fn(async () => [
        opp({ opportunityId: 'bad', unitId: '' }),
        opp({ opportunityId: 'good', unitId: 'unit-1' }),
      ]),
      book,
    });

    const summary = await reconcileCrmReceivables(deps);

    expect(summary).toEqual({ total: 2, synced: 1, idempotentHits: 0, failed: 1 });
    // the bad (unitless) opp never reached the bridge
    expect(book).toHaveBeenCalledTimes(1);
  });
});

function sale(over: Partial<FinalizedSale> = {}): FinalizedSale {
  return {
    ownerUserId: 'owner-1',
    saleId: 'sale-1',
    unitId: 'unit-1',
    amount: 250,
    currency: 'BRL',
    occurredAt: '2026-06-25T00:00:00.000Z',
    ...over,
  };
}

function buildSaleDeps(over: Partial<SaleReconcileDeps> = {}): SaleReconcileDeps {
  return {
    listFinalizedSales: jest.fn(async () => [sale()]),
    hasExistingEntry: jest.fn(async () => false),
    sync: jest.fn(async () => ({ entryId: 'entry-1' })),
    ...over,
  };
}

describe('reconcileSaleSales', () => {
  beforeEach(() => jest.clearAllMocks());

  it('books a Finalized sale that has no journal entry yet', async () => {
    const deps = buildSaleDeps();
    const summary = await reconcileSaleSales(deps);

    expect(deps.sync).toHaveBeenCalledTimes(1);
    expect(summary).toEqual({ total: 1, synced: 1, idempotentHits: 0, failed: 0 });
  });

  it('treats an already-booked sale as an idempotent hit (does NOT call sync)', async () => {
    const deps = buildSaleDeps({ hasExistingEntry: jest.fn(async () => true) });
    const summary = await reconcileSaleSales(deps);

    expect(deps.sync).not.toHaveBeenCalled();
    expect(summary).toEqual({ total: 1, synced: 0, idempotentHits: 1, failed: 0 });
  });

  it('derives owner=actor from the source sale and never crosses unit/tenant', async () => {
    const sync = jest.fn((_s: AccountingScope, _e: AccountingEvent) => Promise.resolve({ entryId: 'e' }));
    const deps = buildSaleDeps({
      listFinalizedSales: jest.fn(async () => [
        sale({ ownerUserId: 'owner-A', unitId: 'unit-A', saleId: 'sale-A', amount: 99.99 }),
      ]),
      sync,
    });

    await reconcileSaleSales(deps);

    const [scope, event] = sync.mock.calls[0]!;
    expect(scope.ownerUserId).toBe('owner-A');
    expect(scope.actorUserId).toBe('owner-A'); // owner-as-actor in the system re-drive
    expect(scope.unitId).toBe('unit-A'); // unit of the SOURCE record, not crossed
    expect(event.sourceType).toBe('sale.finalized');
    expect(event.sourceId).toBe('sale-A');
    expect(event.amount).toBe(99.99); // raw float; mapper converts to cents
  });

  it('continues processing after an isolated failure', async () => {
    const sync = jest
      .fn()
      .mockResolvedValueOnce({ entryId: 'e1' })
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ entryId: 'e3' });
    const deps = buildSaleDeps({
      listFinalizedSales: jest.fn(async () => [
        sale({ saleId: 'sale-1' }),
        sale({ saleId: 'sale-2' }),
        sale({ saleId: 'sale-3' }),
      ]),
      sync: sync as jest.Mock,
    });

    const summary = await reconcileSaleSales(deps);

    expect(sync).toHaveBeenCalledTimes(3); // did not stop at the failure
    expect(summary).toEqual({ total: 3, synced: 2, idempotentHits: 0, failed: 1 });
    expect(logger.event).toHaveBeenCalledWith('error', 'job.reconcile_item_failed', expect.any(String), expect.objectContaining({ sourceId: 'sale-2' }));
  });

  // BE-INCR-ONBOARDING-ACTIVATION item 6 (o teste-guarda do plano): venda sem mapper é BLOCKED com código próprio,
  // gravada na tabela de pendências — nunca FAILED.
  it('classifies NO_MAPPER_FOR_UNIT as BLOCKED (not failed) and reports it with its own reasonCode', async () => {
    const reportPending = jest.fn(async () => undefined);
    const err = new NoMapperForUnitError('unit-1', 'sale.finalized');
    const deps = buildSaleDeps({
      listFinalizedSales: jest.fn(async () => [sale({ saleId: 'sale-nm', unitId: 'unit-1' })]),
      sync: jest.fn(async () => {
        throw err;
      }) as jest.Mock,
      reportPending,
    });

    const summary = await reconcileSaleSales(deps);

    expect(summary.blocked).toBe(1);
    expect(summary.failed).toBe(0);
    expect(summary.pendingWriteFailed).toBeUndefined();
    expect(reportPending).toHaveBeenCalledTimes(1);
    expect(reportPending).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: 'sale.finalized',
        sourceId: 'sale-nm',
        unitId: 'unit-1',
        reasonCode: 'NO_MAPPER_FOR_UNIT',
        reasonDetail: expect.stringContaining(err.message),
      }),
    );
  });

  // D-2026-10-14-I4-I5-LACUNAS-EXECUCAO L-2: UNKNOWN_EVENT_KEY também é BLOCKED com o próprio código (não FAILED).
  it('classifies UNKNOWN_EVENT_KEY as BLOCKED and reports it with its own reasonCode', async () => {
    const reportPending = jest.fn(async () => undefined);
    const deps = buildSaleDeps({
      listFinalizedSales: jest.fn(async () => [sale({ saleId: 'sale-uk', unitId: 'unit-1' })]),
      sync: jest.fn(async () => {
        throw new UnknownEventKeyError('sale.finalized');
      }) as jest.Mock,
      reportPending,
    });

    const summary = await reconcileSaleSales(deps);

    expect(summary.blocked).toBe(1);
    expect(summary.failed).toBe(0);
    expect(reportPending).toHaveBeenCalledWith(
      expect.objectContaining({ sourceId: 'sale-uk', reasonCode: 'UNKNOWN_EVENT_KEY' }),
    );
  });

  it('fails a sale with no unitId without calling hasExistingEntry/sync, and continues', async () => {
    const hasExistingEntry = jest.fn(async () => false);
    const sync = jest.fn(async () => ({ entryId: 'e' }));
    const deps = buildSaleDeps({
      listFinalizedSales: jest.fn(async () => [
        sale({ saleId: 'bad', unitId: '' }),
        sale({ saleId: 'good', unitId: 'unit-1' }),
      ]),
      hasExistingEntry,
      sync,
    });

    const summary = await reconcileSaleSales(deps);

    expect(summary).toEqual({ total: 2, synced: 1, idempotentHits: 0, failed: 1 });
    expect(hasExistingEntry).toHaveBeenCalledTimes(1);
    expect(sync).toHaveBeenCalledTimes(1);
  });
});

// ───────────────────────────────────────────────────────────────────────────
// Incremento D — reversal reconcile passes
// ───────────────────────────────────────────────────────────────────────────

function cancelled(over: Partial<CancelledSale> = {}): CancelledSale {
  return { ownerUserId: 'owner-1', saleId: 'sale-1', unitId: 'unit-1', ...over };
}

function buildCancelDeps(over: Partial<SaleCancellationReconcileDeps> = {}): SaleCancellationReconcileDeps {
  return {
    listCancelledSales: jest.fn(async () => [cancelled()]),
    // default: the finalized entry is still Posted (reversible); settlement absent.
    findEntry: jest.fn(async (_s: AccountingScope, type: string) =>
      type === 'sale.finalized' ? { id: 'entry-1', status: 'Posted' } : null,
    ),
    reverse: jest.fn(async () => undefined),
    reversePackageCredit: jest.fn(async () => 'no_credit' as const),
    ...over,
  };
}

describe('reconcileSaleCancellations', () => {
  beforeEach(() => jest.clearAllMocks());

  it('re-fires reverse for a cancelled sale whose finalized entry is still Posted', async () => {
    const deps = buildCancelDeps();
    const summary = await reconcileSaleCancellations(deps);

    expect(deps.reverse).toHaveBeenCalledTimes(1);
    expect(deps.reverse).toHaveBeenCalledWith(
      expect.objectContaining({ ownerUserId: 'owner-1', unitId: 'unit-1' }),
      'unit-1',
      'entry-1',
    );
    expect(summary).toEqual({ total: 1, synced: 1, idempotentHits: 0, failed: 0 });
  });

  it('treats an already-reversed entry as an idempotent hit (does NOT reverse)', async () => {
    const deps = buildCancelDeps({
      findEntry: jest.fn(async (_s: AccountingScope, type: string) =>
        type === 'sale.finalized' ? { id: 'entry-1', status: 'Reversed' } : null,
      ),
    });
    const summary = await reconcileSaleCancellations(deps);

    expect(deps.reverse).not.toHaveBeenCalled();
    expect(summary).toEqual({ total: 1, synced: 0, idempotentHits: 1, failed: 0 });
  });

  it('INCR4-B: a RECONCILED entry blocks the reversal as a FAILURE, never an idempotent hit', async () => {
    const deps = buildCancelDeps({
      findEntry: jest.fn(async (_s: AccountingScope, type: string) =>
        type === 'sale.finalized' ? { id: 'entry-1', status: 'Reconciled' } : null,
      ),
    });
    const summary = await reconcileSaleCancellations(deps);

    expect(deps.reverse).not.toHaveBeenCalled();
    // The pending estorno must be SURFACED (failed), not masked as idempotent.
    expect(summary).toEqual({ total: 1, synced: 0, idempotentHits: 0, failed: 1 });
  });

  it('adaptive (D2-Q4): also reverses a Posted settlement entry', async () => {
    const deps = buildCancelDeps({
      findEntry: jest.fn(async (_s: AccountingScope, type: string) =>
        type === 'sale.finalized'
          ? { id: 'entry-1', status: 'Posted' }
          : type === 'sale.settled'
            ? { id: 'settle-1', status: 'Posted' }
            : null,
      ),
    });
    await reconcileSaleCancellations(deps);
    expect(deps.reverse).toHaveBeenCalledTimes(2);
  });

  it('continues after an isolated failure', async () => {
    const reverse = jest
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(undefined);
    const deps = buildCancelDeps({
      listCancelledSales: jest.fn(async () => [
        cancelled({ saleId: 's1' }),
        cancelled({ saleId: 's2' }),
        cancelled({ saleId: 's3' }),
      ]),
      reverse,
    });
    const summary = await reconcileSaleCancellations(deps);
    expect(summary).toEqual({ total: 3, synced: 2, idempotentHits: 0, failed: 1 });
  });

  it('fails a sale with no unitId without reversing, and continues', async () => {
    const deps = buildCancelDeps({
      listCancelledSales: jest.fn(async () => [cancelled({ saleId: 'bad', unitId: '' }), cancelled({ saleId: 'good' })]),
    });
    const summary = await reconcileSaleCancellations(deps);
    expect(summary).toEqual({ total: 2, synced: 1, idempotentHits: 0, failed: 1 });
  });
});

function returned(over: Partial<ReturnedSale> = {}): ReturnedSale {
  return {
    ownerUserId: 'owner-1',
    saleId: 'sale-1',
    unitId: 'unit-1',
    amount: 250,
    currency: 'BRL',
    occurredAt: '2026-06-25T00:00:00.000Z',
    ...over,
  };
}

function buildReturnDeps(over: Partial<SaleReturnReconcileDeps> = {}): SaleReturnReconcileDeps {
  return {
    listReturnedSales: jest.fn(async () => [returned()]),
    // INV F-42.1: a receita (sale.finalized) já lançada; a devolução ainda não.
    hasExistingEntry: jest.fn(async (_s: AccountingScope, sourceType: string) => sourceType === 'sale.finalized'),
    sync: jest.fn(async () => ({ entryId: 'ret-1' })),
    ...over,
  };
}

describe('reconcileSaleReturns', () => {
  beforeEach(() => jest.clearAllMocks());

  it('re-fires sync for a returned sale that has no contra-revenue entry yet', async () => {
    const deps = buildReturnDeps();
    const summary = await reconcileSaleReturns(deps);

    expect(deps.sync).toHaveBeenCalledTimes(1);
    const [, event] = (deps.sync as jest.Mock).mock.calls[0] as [AccountingScope, AccountingEvent];
    expect(event.sourceType).toBe('sale.returned');
    expect(event.sourceId).toBe('sale-1');
    expect(summary).toEqual({ total: 1, synced: 1, idempotentHits: 0, failed: 0 });
  });

  it('treats an already-booked return as an idempotent hit (does NOT sync)', async () => {
    const deps = buildReturnDeps({ hasExistingEntry: jest.fn(async () => true) });
    const summary = await reconcileSaleReturns(deps);

    expect(deps.sync).not.toHaveBeenCalled();
    expect(summary).toEqual({ total: 1, synced: 0, idempotentHits: 1, failed: 0 });
  });

  it('INV F-42.1: devolução sem a receita (sale.finalized) lançada → blocked OPENING_ENTRY_MISSING, sem sync', async () => {
    const reportPending = jest.fn(async () => undefined);
    const deps = buildReturnDeps({ hasExistingEntry: jest.fn(async () => false), reportPending });
    const summary = await reconcileSaleReturns(deps);

    expect(deps.sync).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ total: 1, synced: 0, failed: 0, blocked: 1 });
    expect(reportPending).toHaveBeenCalledWith(expect.objectContaining({ sourceType: 'sale.returned', sourceId: 'sale-1', reasonCode: 'OPENING_ENTRY_MISSING' }));
  });

  it('INV F-42.1 (P1 pré-existente): venda só de pacote devolvida não tem receita e NÃO é bloqueada', async () => {
    const deps = buildReturnDeps({
      hasExistingEntry: jest.fn(async () => false),
      listReturnedSales: jest.fn(async () => [returned({ isAllPackage: true })]),
    });
    const summary = await reconcileSaleReturns(deps);
    expect(deps.sync).toHaveBeenCalledTimes(1);
    expect(summary).toMatchObject({ synced: 1, failed: 0 });
  });

  it('INV F-42.1 (A1): receita pulada + venda devolvida → o passe de receita a lança e a devolução entra na sequência', async () => {
    const booked = new Set<string>();
    const hasExistingEntry = jest.fn(async (_s: AccountingScope, t: string, id: string) => booked.has(`${t}:${id}`));
    const sync = jest.fn(async (_s: AccountingScope, e: AccountingEvent) => {
      booked.add(`${e.sourceType}:${e.sourceId}`);
      return { entryId: `${e.sourceType}-1` };
    });
    const returnedRow = { row: { id: 'sale-1' }, ownerUserId: 'owner-1' };
    // O passe de receita só vê Finalized (vazio aqui: a venda já está Returned) + as Returned, como no job.
    const candidates = withReturnedSalesPendingRevenue([], [returnedRow]);
    const rev = await reconcileSaleSales({
      listFinalizedSales: async () =>
        candidates.map((c) => ({
          ownerUserId: c.ownerUserId,
          saleId: c.row.id,
          unitId: 'unit-1',
          amount: 250,
          currency: 'BRL',
          occurredAt: '2026-06-25T00:00:00.000Z',
        })),
      hasExistingEntry,
      sync,
    });
    const ret = await reconcileSaleReturns({ listReturnedSales: async () => [returned()], hasExistingEntry, sync });

    expect(rev).toMatchObject({ synced: 1, failed: 0 });
    expect(ret).toMatchObject({ synced: 1, failed: 0 });
    expect(sync.mock.calls.map(([, e]) => e.sourceType)).toEqual(['sale.finalized', 'sale.returned']);
  });

  it('withReturnedSalesPendingRevenue une Finalized + Returned sem duplicar o id', () => {
    const f = [{ row: { id: 'a' } }, { row: { id: 'b' } }];
    const r = [{ row: { id: 'b' } }, { row: { id: 'c' } }];
    expect(withReturnedSalesPendingRevenue(f, r).map((x) => x.row.id)).toEqual(['a', 'b', 'c']);
  });

  it('continues after an isolated failure', async () => {
    const sync = jest
      .fn()
      .mockResolvedValueOnce({ entryId: 'e1' })
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ entryId: 'e3' });
    const deps = buildReturnDeps({
      listReturnedSales: jest.fn(async () => [
        returned({ saleId: 's1' }),
        returned({ saleId: 's2' }),
        returned({ saleId: 's3' }),
      ]),
      sync: sync as jest.Mock,
    });
    const summary = await reconcileSaleReturns(deps);
    expect(summary).toEqual({ total: 3, synced: 2, idempotentHits: 0, failed: 1 });
  });
});

// ───────────────────────────────────────────────────────────────────────────
// Incremento D / D1 — settlement reconcile pass
// ───────────────────────────────────────────────────────────────────────────

function settled(over: Partial<SettledSale> = {}): SettledSale {
  return {
    ownerUserId: 'owner-1',
    saleId: 'sale-1',
    unitId: 'unit-1',
    amount: 250,
    currency: 'BRL',
    occurredAt: '2026-06-26T00:00:00.000Z',
    paymentMethod: 'Pix',
    ...over,
  };
}

function buildSettlementDeps(
  over: Partial<SaleSettlementReconcileDeps> = {},
): SaleSettlementReconcileDeps {
  return {
    listSettledSales: jest.fn(async () => [settled()]),
    // sourceType-aware: not settled yet ('sale.settled' → false), but the A Receber opening
    // exists ('sale.finalized'/'sale.package.sold' → true). The ordering gate (P6) checks
    // the right opening per sale.isAllPackage.
    hasExistingEntry: jest.fn(async (_s, sourceType) => sourceType !== 'sale.settled'),
    sync: jest.fn(async () => ({ entryId: 'settle-1' })),
    ...over,
  };
}

describe('reconcileSaleSettlements', () => {
  beforeEach(() => jest.clearAllMocks());

  it('re-fires sync for a Finalized+Paid sale with no settlement entry yet', async () => {
    const deps = buildSettlementDeps();
    const summary = await reconcileSaleSettlements(deps);

    expect(deps.sync).toHaveBeenCalledTimes(1);
    const [, event] = (deps.sync as jest.Mock).mock.calls[0] as [AccountingScope, AccountingEvent];
    expect(event.sourceType).toBe('sale.settled');
    expect(event.sourceId).toBe('sale-1');
    expect(event.paymentMethod).toBe('Pix');
    expect(summary).toEqual({ total: 1, synced: 1, idempotentHits: 0, failed: 0, blocked: 0 });
  });

  it('treats an already-settled sale as an idempotent hit (does NOT sync)', async () => {
    const deps = buildSettlementDeps({ hasExistingEntry: jest.fn(async () => true) });
    const summary = await reconcileSaleSettlements(deps);

    expect(deps.sync).not.toHaveBeenCalled();
    expect(summary).toEqual({ total: 1, synced: 0, idempotentHits: 1, failed: 0, blocked: 0 });
  });

  it('counts a sale whose opening (revenue) entry is missing as BLOCKED (deferred), not failed', async () => {
    const deps = buildSettlementDeps({
      listSettledSales: jest.fn(async () => [settled({ saleId: 'no-rev' }), settled({ saleId: 'ok' })]),
      // settled: never; opening (sale.finalized): only for 'ok'.
      hasExistingEntry: jest.fn(async (_s, sourceType, sourceId) =>
        sourceType === 'sale.settled' ? false : sourceId === 'ok',
      ),
    });
    const summary = await reconcileSaleSettlements(deps);

    expect(deps.sync).toHaveBeenCalledTimes(1); // only the sale with its opening settled
    expect(summary).toEqual({ total: 2, synced: 1, idempotentHits: 0, failed: 0, blocked: 1 });
  });

  it('an all-Package settled sale settles against sale.package.sold (not revenue)', async () => {
    const deps = buildSettlementDeps({
      listSettledSales: jest.fn(async () => [settled({ isAllPackage: true })]),
      // opening exists ONLY as the prepaid origin, never as revenue.
      hasExistingEntry: jest.fn(async (_s, sourceType) => sourceType === 'sale.package.sold'),
    });
    const summary = await reconcileSaleSettlements(deps);
    expect(deps.sync).toHaveBeenCalledTimes(1);
    expect(summary).toEqual({ total: 1, synced: 1, idempotentHits: 0, failed: 0, blocked: 0 });
  });

  it('an all-Package settled sale is BLOCKED when sale.package.sold is missing', async () => {
    const deps = buildSettlementDeps({
      listSettledSales: jest.fn(async () => [settled({ isAllPackage: true })]),
      hasExistingEntry: jest.fn(async () => false),
    });
    const summary = await reconcileSaleSettlements(deps);
    expect(deps.sync).not.toHaveBeenCalled();
    expect(summary).toEqual({ total: 1, synced: 0, idempotentHits: 0, failed: 0, blocked: 1 });
  });

  it('continues after an isolated failure', async () => {
    const sync = jest
      .fn()
      .mockResolvedValueOnce({ entryId: 'e1' })
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ entryId: 'e3' });
    const deps = buildSettlementDeps({
      listSettledSales: jest.fn(async () => [
        settled({ saleId: 's1' }),
        settled({ saleId: 's2' }),
        settled({ saleId: 's3' }),
      ]),
      sync: sync as jest.Mock,
    });
    const summary = await reconcileSaleSettlements(deps);
    expect(summary).toEqual({ total: 3, synced: 2, idempotentHits: 0, failed: 1, blocked: 0 });
  });

  it('fails a sale with no unitId without syncing, and continues', async () => {
    const deps = buildSettlementDeps({
      listSettledSales: jest.fn(async () => [settled({ saleId: 'bad', unitId: '' }), settled({ saleId: 'good' })]),
    });
    const summary = await reconcileSaleSettlements(deps);
    expect(summary).toEqual({ total: 2, synced: 1, idempotentHits: 0, failed: 1, blocked: 0 });
  });
});

// ───────────────────────────────────────────────────────────────────────────
// Incremento G P6 — prepaid package reconcile passes
// ───────────────────────────────────────────────────────────────────────────

describe('reconcileSaleSales — anti-revenue gate (P6)', () => {
  beforeEach(() => jest.clearAllMocks());
  const finalized = (over: Partial<FinalizedSale> = {}): FinalizedSale => ({
    ownerUserId: 'owner-1', saleId: 'sale-1', unitId: 'unit-1', amount: 500, currency: 'BRL',
    occurredAt: '2026-06-26T00:00:00.000Z', ...over,
  });

  it('skips an all-Package sale (no sale.finalized)', async () => {
    const sync = jest.fn(async () => ({ entryId: 'e' }));
    const deps: SaleReconcileDeps = {
      listFinalizedSales: jest.fn(async () => [finalized({ isAllPackage: true })]),
      hasExistingEntry: jest.fn(async () => false),
      sync,
    };
    await reconcileSaleSales(deps);
    expect(sync).not.toHaveBeenCalled();
  });

  it('still books a Product/Service sale (sale.finalized)', async () => {
    const sync = jest.fn(async () => ({ entryId: 'e' }));
    const deps: SaleReconcileDeps = {
      listFinalizedSales: jest.fn(async () => [finalized({ isAllPackage: false })]),
      hasExistingEntry: jest.fn(async () => false),
      sync,
    };
    await reconcileSaleSales(deps);
    expect(sync).toHaveBeenCalledTimes(1);
    expect(((sync as jest.Mock).mock.calls[0][1] as AccountingEvent).sourceType).toBe('sale.finalized');
  });
});

describe('reconcileSalePackageOrigin', () => {
  beforeEach(() => jest.clearAllMocks());
  const pkgSale = (over: Partial<PackageOriginSale> = {}): PackageOriginSale => ({
    ownerUserId: 'owner-1', saleId: 'sale-1', unitId: 'unit-1', amount: 500, currency: 'BRL',
    occurredAt: '2026-06-26T00:00:00.000Z', customerId: 'cust-1', packageId: 'pkg-1', ...over,
  });
  const deps = (over: Partial<SalePackageOriginReconcileDeps> = {}): SalePackageOriginReconcileDeps => ({
    listPackageSales: jest.fn(async () => [pkgSale()]),
    hasExistingEntry: jest.fn(async () => false),
    sync: jest.fn(async () => ({ entryId: 'pkg-origin-1' })),
    hasCreditMovement: jest.fn(async () => false),
    creditBalance: jest.fn(async () => undefined),
    loadValidityDays: jest.fn(async () => 30),
    ...over,
  });

  it('books sale.package.sold AND credits balance when both are missing', async () => {
    const d = deps();
    const s = await reconcileSalePackageOrigin(d);
    expect((d.sync as jest.Mock).mock.calls[0][1].sourceType).toBe('sale.package.sold');
    expect(d.creditBalance).toHaveBeenCalledWith(expect.anything(), {
      customerId: 'cust-1', packageId: 'pkg-1', saleId: 'sale-1', amountCents: 50000,
      // BE-INCR-PACOTE-VALIDADE item 3 (2ª chamada de crédito): o validityDays do catálogo e o dia da venda LIDO COMO
      // ESCRITO (o mesmo da ponte; o ISO UTC do motor não recua para 25/06 — FE-INCR-PACOTE-VALIDADE, achado B1).
      saleDate: '2026-06-26', validityDays: 30,
    });
    expect(d.loadValidityDays).toHaveBeenCalledWith('owner-1', 'pkg-1');
    expect(s.synced).toBe(1);
  });

  it('idempotent: existing origin is a hit and existing credit is NOT re-credited', async () => {
    const d = deps({ hasExistingEntry: jest.fn(async () => true), hasCreditMovement: jest.fn(async () => true) });
    const s = await reconcileSalePackageOrigin(d);
    expect(d.sync).not.toHaveBeenCalled();
    expect(d.creditBalance).not.toHaveBeenCalled();
    expect(s.idempotentHits).toBe(1);
  });

  it('skips credit (warn) when packageId is missing, but still books the origin', async () => {
    const d = deps({ listPackageSales: jest.fn(async () => [pkgSale({ packageId: '' })]) });
    await reconcileSalePackageOrigin(d);
    expect(d.sync).toHaveBeenCalledTimes(1);
    expect(d.creditBalance).not.toHaveBeenCalled();
  });
});

describe('reconcileSalePackageConsumption', () => {
  beforeEach(() => jest.clearAllMocks());
  const cons = (over: Partial<PackageConsumptionSale> = {}): PackageConsumptionSale => ({
    ownerUserId: 'owner-1', saleId: 'sale-1', unitId: 'unit-1', amount: 80, customerId: 'cust-1',
    paidWithPackageId: 'pkg-1', ...over,
  });
  const deps = (over: Partial<SalePackageConsumptionReconcileDeps> = {}): SalePackageConsumptionReconcileDeps => ({
    listPackageConsumptions: jest.fn(async () => [cons()]),
    hasDebitMovement: jest.fn(async () => false),
    debitBalance: jest.fn(async () => undefined),
    ...over,
  });

  it('debits with the persisted paidWithPackageId when the movement is missing', async () => {
    const d = deps();
    const s = await reconcileSalePackageConsumption(d);
    expect(d.debitBalance).toHaveBeenCalledWith(expect.anything(), {
      customerId: 'cust-1', packageId: 'pkg-1', saleId: 'sale-1', amountCents: 8000,
    });
    expect(s.synced).toBe(1);
  });

  it('BLOCKS (blocked_missing_paid_with_package_id) when paidWithPackageId is absent — never inferred', async () => {
    const d = deps({ listPackageConsumptions: jest.fn(async () => [cons({ paidWithPackageId: '' })]) });
    const s = await reconcileSalePackageConsumption(d);
    expect(d.debitBalance).not.toHaveBeenCalled();
    expect(s.blocked).toBe(1);
  });

  it('idempotent: an existing debit movement is a hit (no re-debit)', async () => {
    const d = deps({ hasDebitMovement: jest.fn(async () => true) });
    const s = await reconcileSalePackageConsumption(d);
    expect(d.debitBalance).not.toHaveBeenCalled();
    expect(s.idempotentHits).toBe(1);
  });

  it('insufficient balance fails the item (never negative) and the batch continues', async () => {
    const d = deps({
      listPackageConsumptions: jest.fn(async () => [cons({ saleId: 'a' }), cons({ saleId: 'b' })]),
      debitBalance: jest
        .fn()
        .mockRejectedValueOnce(new Error('saldo insuficiente'))
        .mockResolvedValueOnce(undefined),
    });
    const s = await reconcileSalePackageConsumption(d);
    expect(s.failed).toBe(1);
    expect(s.synced).toBe(1);
  });
});

describe('reconcilePackageBalanceVsLiability (warn-only)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reports a divergence and NEVER autocorrects (no write dep exists)', async () => {
    const deps: PackageBalanceVsLiabilityDeps = {
      listBalanceSums: jest.fn(async () => [
        { ownerUserId: 'o1', unitId: 'u1', balanceCents: 1000 },
        { ownerUserId: 'o2', unitId: 'u2', balanceCents: 500 },
      ]),
      getLiabilityCents: jest.fn(async (scope) => (scope.ownerUserId === 'o1' ? 1000 : 999)),
    };
    const r = await reconcilePackageBalanceVsLiability(deps);
    expect(r).toEqual({ checked: 2, divergences: 1 });
  });

  it('no divergence when balance matches liability', async () => {
    const deps: PackageBalanceVsLiabilityDeps = {
      listBalanceSums: jest.fn(async () => [{ ownerUserId: 'o1', unitId: 'u1', balanceCents: 2000 }]),
      getLiabilityCents: jest.fn(async () => 2000),
    };
    const r = await reconcilePackageBalanceVsLiability(deps);
    expect(r).toEqual({ checked: 1, divergences: 0 });
  });
});

// ───────────────────────────────────────────────────────────────────────────
// withReconcileWatermark (BRIEF-W2-F, F6) — the pure watermark orchestration core. The
// naive-vs-proposed cursor falsificador (item 5 of the BRIEF) lives in the companion
// integration test (DynamicTableRepository.findRowsByFieldValueSince.integration.test.ts),
// because it needs a REAL SQLite `updatedAt` column (NUMERIC/ms-epoch affinity) to prove the
// query-level failure/fix — this suite proves the orchestration guard around it: watermark
// read/EPOCH-fallback, and the "a round that throws never advances the watermark" invariant.
// ───────────────────────────────────────────────────────────────────────────
describe('withReconcileWatermark', () => {
  const summary = { total: 1, synced: 1, idempotentHits: 0, failed: 0 };

  function buildDeps(over: Partial<ReconcileWatermarkDeps> = {}): ReconcileWatermarkDeps {
    return {
      getWatermark: jest.fn(async () => null),
      setWatermark: jest.fn(async () => {}),
      now: jest.fn(() => new Date('2026-08-30T12:00:00.000Z')),
      ...over,
    };
  }

  it('uses RECONCILE_WATERMARK_EPOCH (full scan) when no watermark was ever persisted', async () => {
    const deps = buildDeps({ getWatermark: jest.fn(async () => null) });
    const runPasses = jest.fn(async () => summary);

    await withReconcileWatermark(deps, runPasses);

    expect(runPasses).toHaveBeenCalledWith(RECONCILE_WATERMARK_EPOCH);
  });

  it('passes the persisted watermark straight through to runPasses, unmodified', async () => {
    const persisted = new Date('2026-08-30T09:00:00.000Z');
    const deps = buildDeps({ getWatermark: jest.fn(async () => persisted) });
    const runPasses = jest.fn(async () => summary);

    await withReconcileWatermark(deps, runPasses);

    expect(runPasses).toHaveBeenCalledWith(persisted);
  });

  it('advances the watermark to runStartAt - OVERLAP_MS ONLY after runPasses resolves', async () => {
    const runStartAt = new Date('2026-08-30T12:00:00.000Z');
    const deps = buildDeps({ now: jest.fn(() => runStartAt) });
    const runPasses = jest.fn(async () => summary);

    const result = await withReconcileWatermark(deps, runPasses);

    expect(result).toEqual(summary);
    expect(deps.setWatermark).toHaveBeenCalledTimes(1);
    expect(deps.setWatermark).toHaveBeenCalledWith(new Date(runStartAt.getTime() - OVERLAP_MS));
  });

  it('GUARD: a round that throws mid-way never advances the watermark — the next run must re-scan', async () => {
    const deps = buildDeps();
    const boom = new Error('reconcile pass exploded mid-round');
    const runPasses = jest.fn(async () => {
      throw boom;
    });

    await expect(withReconcileWatermark(deps, runPasses)).rejects.toThrow(boom);

    expect(deps.setWatermark).not.toHaveBeenCalled();
  });

  it('RECONCILE_WATERMARK_JOB is a stable, non-empty job key (production wiring\'s singleton row id)', () => {
    expect(RECONCILE_WATERMARK_JOB).toBe('accounting_sync_reconcile');
  });

  // F-W2F-4 (Cédula de decisão 2026-08-31, seção B — ratificada 2026-09-01) foi SUPERSEDED por
  // F-W2F-3/5 em 2026-09-03 (CEDULA-DECISAO-2026-09-03-modulos.md, linha F-W2F-3/F-W2F-5,
  // RATIFICADO (b); EMENDA de CEDULA-DECISAO-2026-08-31.md §B²: "Contra a recomendação (mecânica
  // do F-W2F-4)"). BE-INCR-RECONCILE-PENDING-brief.md "Fork 1" documenta a reescrita: a asserção
  // de freeze abaixo (watermark <= updatedAt do item falho) DEIXA DE VALER sob a nova semântica —
  // a marca agora avança SEMPRE (Fork 1), e a proteção do item falho passa a ser a captura na
  // tabela de pendências via `reportPending` (Fork 2-b), não mais a retenção do watermark
  // principal. Par vermelho→verde no MESMO PR (memória `protocolo-conserto-de-gate`): este teste
  // reescrito prova o comportamento NOVO, não mais o antigo.
  it(
    'F-W2F-3/5 (supersedes F-W2F-4): a marca AVANÇA por cima de um item fault-isolated ' +
      '— a proteção agora é a captura em reconcile_pending_items via reportPending, não o freeze',
    async () => {
      const failedItemUpdatedAt = new Date('2026-08-30T00:00:00.000Z');
      const runStartAt = new Date('2026-08-30T12:00:00.000Z');

      let persistedWatermark: Date | null = null;
      const deps = buildDeps({
        now: jest.fn(() => runStartAt),
        setWatermark: jest.fn(async (watermarkAt: Date) => {
          persistedWatermark = watermarkAt;
        }),
      });

      // runPasses REAL: um dos 8 passes (reconcileCrmReceivables) com deps stub — exatamente 1 item
      // falha isolado (throw dentro do try/catch do pass — summary.failed++, continue), os demais
      // passam. withReconcileWatermark recebe este runPasses diretamente, como em produção.
      const captured: Array<{ sourceId: string; reasonCode: string }> = [];
      const crmDeps: CrmReceivableReconcileDeps = {
        listWonOpportunities: async () => [
          opp({ opportunityId: 'opp-failed', occurredAt: failedItemUpdatedAt.toISOString() }),
          opp({ opportunityId: 'opp-ok' }),
        ],
        book: async (_scope, fact) => {
          if (fact.opportunityId === 'opp-failed') {
            throw new Error('reconcile item boom — falha isolada simulada');
          }
          return { outcome: 'created' as const, receivableId: 'recv-ok' };
        },
        reportPending: async (item) => {
          captured.push({ sourceId: item.sourceId, reasonCode: item.reasonCode });
        },
      };
      const runPasses = (_updatedAtFrom: Date) => reconcileCrmReceivables(crmDeps);

      const summary = await withReconcileWatermark(deps, runPasses);

      // Sanity — a lacuna só existe porque o fault isolation funciona: a rodada inteira NÃO lança
      // (senão o GUARD acima já protegeria), o item falho é só contado, e o batch continua.
      expect(summary.failed).toBe(1);
      expect(summary.pendingWriteFailed ?? 0).toBe(0);

      // Comportamento NOVO (Fork 1, "Substitui"): a marca avança para runStartAt - OVERLAP_MS
      // INCONDICIONALMENTE — ultrapassa o updatedAt do item falho, ao contrário do F-W2F-4 antigo.
      expect(persistedWatermark).not.toBeNull();
      expect(persistedWatermark).toEqual(new Date(runStartAt.getTime() - OVERLAP_MS));
      expect(persistedWatermark!.getTime()).toBeGreaterThan(failedItemUpdatedAt.getTime());

      // A proteção real (Fork 2-b): o item falho foi capturado em reconcile_pending_items.
      expect(captured).toEqual([{ sourceId: 'opp-failed', reasonCode: 'FAILED' }]);
    },
  );

  // FORK 5-b (RATIFICADO via delegação, CEDULA-DECISAO-2026-09-07-forks-sdd.md): quando a
  // ESCRITA da pendência falha (não o item em si), o loop da passada continua (isolamento por
  // item preservado — "Isolated failure must NOT stop the batch"), mas `pendingWriteFailed`
  // conta o evento e `withReconcileWatermark` retém a marca — a única proteção que resta quando
  // nem o ledger nem a tabela de pendências têm rastro do item.
  it(
    'FORK 5-b: reportPending que lança NÃO derruba a rodada (loop continua) e ' +
      'RETÉM o watermark via pendingWriteFailed — nunca perde o item em silêncio (opção (c) rejeitada)',
    async () => {
      const runStartAt = new Date('2026-08-30T12:00:00.000Z');
      let persistedWatermark: Date | null = null;
      const deps = buildDeps({
        now: jest.fn(() => runStartAt),
        setWatermark: jest.fn(async (watermarkAt: Date) => {
          persistedWatermark = watermarkAt;
        }),
      });

      const crmDeps: CrmReceivableReconcileDeps = {
        listWonOpportunities: async () => [
          opp({ opportunityId: 'opp-failed', occurredAt: '2026-08-30T00:00:00.000Z' }),
          opp({ opportunityId: 'opp-ok' }),
        ],
        book: async (_scope, fact) => {
          if (fact.opportunityId === 'opp-failed') {
            throw new Error('reconcile item boom — falha isolada simulada');
          }
          return { outcome: 'created' as const, receivableId: 'recv-ok' };
        },
        // The CAPTURE write itself blows up — FORK 5's exact scenario.
        reportPending: async () => {
          throw new Error('reconcile_pending_items write down — infra failure simulada');
        },
      };
      const runPasses = (_updatedAtFrom: Date) => reconcileCrmReceivables(crmDeps);

      const summary = await withReconcileWatermark(deps, runPasses);

      // Isolation preserved: the batch still processed BOTH items (opp-ok still synced) — a
      // pendingWriteFailed does not abort the round (rejects Fork 5-a).
      expect(summary.total).toBe(2);
      expect(summary.synced).toBe(1);
      expect(summary.failed).toBe(1);
      expect(summary.pendingWriteFailed).toBe(1);

      // Watermark held back — the one remaining net when NOTHING recorded the failed item.
      // buildDeps() defaults getWatermark to `null` (no row ever persisted), so the OLD value read
      // by withReconcileWatermark was RECONCILE_WATERMARK_EPOCH; holding means persisting that
      // same value again, NOT advancing to runStartAt - OVERLAP_MS.
      expect(persistedWatermark).toEqual(RECONCILE_WATERMARK_EPOCH);
      expect(persistedWatermark).not.toEqual(new Date(runStartAt.getTime() - OVERLAP_MS));
    },
  );
});
