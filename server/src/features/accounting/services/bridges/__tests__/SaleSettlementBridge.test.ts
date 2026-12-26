import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import type { AccountingEvent } from '../../../ports/AccountingSyncPort';

// --- Mock the bridge's collaborators (factory + logger). resolveAccountingScope and
// buildSaleSettledEvent are pure and left real. ---
const findTableByInternalName = jest.fn();
const findRowsByFieldValue = jest.fn();
const sync = jest.fn();
const espelhar = jest.fn();
const findEntryBySource = jest.fn();
const loggerWarn = jest.fn();
const loggerError = jest.fn();

jest.mock('../../../../../lib/factory', () => ({
  __esModule: true,
  getFactory: () => ({
    getDynamicTableRepository: () => ({ findTableByInternalName, findRowsByFieldValue }),
    getAccountingSyncService: () => ({ sync }),
    getSaleReceiptTaxPort: () => ({ espelhar }),
    getPostingService: () => ({ findEntryBySource }),
  }),
}));
jest.mock('../../../../../lib/logger', () => ({
  __esModule: true,
  default: { info: jest.fn(), warn: (...a: unknown[]) => loggerWarn(...a), error: (...a: unknown[]) => loggerError(...a), debug: jest.fn() },
}));

import { maybeSyncSaleSettled } from '../SaleSettlementBridge';

const SALES_TABLE_ID = 'tbl-sales-1';
const actor = { userId: 'u1' };

function salesTable(over: Record<string, unknown> = {}) {
  return { id: SALES_TABLE_ID, internalName: 'sales', category: 'finance', ...over };
}

/** A Finalized + Paid sale row. */
function settledRow(over: Record<string, unknown> = {}) {
  return {
    id: 'sale-1',
    data: {
      status: 'Finalized',
      paymentStatus: 'Paid',
      paymentMethod: 'Pix',
      unitId: 'unit-1',
      totalAmount: 250,
      paidAt: '2026-06-26T00:00:00.000Z',
      date: '2026-06-25T00:00:00.000Z',
      ...over,
    },
  };
}

describe('SaleSettlementBridge.maybeSyncSaleSettled', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    findTableByInternalName.mockResolvedValue(salesTable());
    findRowsByFieldValue.mockResolvedValue([]); // not all-Package by default → opening = revenue
    findEntryBySource.mockResolvedValue({ id: 'rev-1' }); // opening exists by default
    sync.mockResolvedValue({ entryId: 'settle-1' });
  });

  it('settles ONLY a Finalized+Paid sale, with paymentMethod + paidAt carried on the event', async () => {
    await maybeSyncSaleSettled(actor, SALES_TABLE_ID, settledRow());

    expect(findEntryBySource).toHaveBeenCalledWith(
      expect.objectContaining({ ownerUserId: 'u1', unitId: 'unit-1' }),
      'sale.finalized',
      'sale-1',
    );
    expect(sync).toHaveBeenCalledTimes(1);
    const [scope, event] = sync.mock.calls[0] as [AccountingScope, AccountingEvent];
    expect(scope).toMatchObject({ ownerUserId: 'u1', actorUserId: 'u1', unitId: 'unit-1' });
    expect(event).toMatchObject({
      sourceType: 'sale.settled',
      sourceId: 'sale-1',
      unitId: 'unit-1',
      amount: 250,
      paymentMethod: 'Pix',
      // paidAt (não date), já resolvido em dia-calendário BRT: meia-noite UTC de 26/06 é 25/06 21:00
      // em BRT. A precedência paidAt > date continua provada — o dia vem do paidAt, não do date.
      occurredAt: '2026-06-25',
    });
  });

  it.each([
    ['Finalized', 'Pending'],
    ['Draft', 'Paid'],
    ['Cancelled', 'Paid'],
    ['Returned', 'Paid'],
  ])('does NOT settle status=%s paymentStatus=%s', async (status, paymentStatus) => {
    await maybeSyncSaleSettled(actor, SALES_TABLE_ID, settledRow({ status, paymentStatus }));
    expect(sync).not.toHaveBeenCalled();
  });

  it('does not even look up the table when the trigger gate fails (gate is first)', async () => {
    await maybeSyncSaleSettled(actor, SALES_TABLE_ID, settledRow({ paymentStatus: 'Pending' }));
    expect(findTableByInternalName).not.toHaveBeenCalled();
  });

  it('ORDERING GATE: does NOT settle when the opening entry is missing (blocked_missing_opening_entry)', async () => {
    findEntryBySource.mockResolvedValueOnce(null);
    await maybeSyncSaleSettled(actor, SALES_TABLE_ID, settledRow());
    expect(sync).not.toHaveBeenCalled();
    expect(loggerWarn).toHaveBeenCalledWith(
      expect.stringContaining('blocked_missing_opening_entry'),
      expect.objectContaining({ saleId: 'sale-1' }),
    );
  });

  it('ORDERING GATE (all-Package): checks sale.package.sold as the opening, not revenue', async () => {
    findRowsByFieldValue.mockResolvedValue([{ data: { type: 'Package', packageId: 'pkg-1', saleId: 'sale-1' } }]);
    await maybeSyncSaleSettled(actor, SALES_TABLE_ID, settledRow());
    expect(findEntryBySource).toHaveBeenCalledWith(
      expect.objectContaining({ unitId: 'unit-1' }),
      'sale.package.sold',
      'sale-1',
    );
    expect(sync).toHaveBeenCalledTimes(1); // opening (origin) exists → settles
  });

  it('ignores a table that is not the tenant sales table (id mismatch)', async () => {
    await maybeSyncSaleSettled(actor, 'some-other-table', settledRow());
    expect(sync).not.toHaveBeenCalled();
  });

  it('ignores a same-named table outside the finance category', async () => {
    findTableByInternalName.mockResolvedValueOnce(salesTable({ category: 'crm' }));
    await maybeSyncSaleSettled(actor, SALES_TABLE_ID, settledRow());
    expect(sync).not.toHaveBeenCalled();
  });

  it('skips (no sync) and warns when a Paid sale has no unitId', async () => {
    await maybeSyncSaleSettled(actor, SALES_TABLE_ID, settledRow({ unitId: undefined }));
    expect(sync).not.toHaveBeenCalled();
    expect(loggerWarn).toHaveBeenCalled();
  });

  it('skips (no sync) and warns when a Paid sale has no paymentMethod', async () => {
    await maybeSyncSaleSettled(actor, SALES_TABLE_ID, settledRow({ paymentMethod: undefined }));
    expect(sync).not.toHaveBeenCalled();
    expect(loggerWarn).toHaveBeenCalled();
  });

  it.each([0, -10, NaN, Infinity, 'x'])(
    'skips (no sync) when totalAmount is invalid (%s)',
    async (totalAmount) => {
      await maybeSyncSaleSettled(actor, SALES_TABLE_ID, settledRow({ totalAmount }));
      expect(sync).not.toHaveBeenCalled();
    },
  );

  it('PAIS-NA-BORDA F5 P4: a porta do recebimento recebe a venda depois da liquidação, dizendo se é só de pacote', async () => {
    const venda = settledRow();
    await maybeSyncSaleSettled(actor, SALES_TABLE_ID, venda);
    findRowsByFieldValue.mockResolvedValue([{ data: { type: 'Package', packageId: 'pkg-1', saleId: 'sale-1' } }]);
    await maybeSyncSaleSettled(actor, SALES_TABLE_ID, venda);
    const escopo = expect.objectContaining({ ownerUserId: 'u1', unitId: 'unit-1' });
    expect(espelhar.mock.calls).toEqual([[escopo, venda, false], [escopo, venda, true]]);
    expect(espelhar.mock.invocationCallOrder[0]).toBeGreaterThan(sync.mock.invocationCallOrder[0]);
  });

  it('PAIS-NA-BORDA F5 P4: a liquidação que falha não chama a porta; a porta que falha não vira falha da liquidação', async () => {
    sync.mockRejectedValueOnce(new Error('posting down'));
    await maybeSyncSaleSettled(actor, SALES_TABLE_ID, settledRow());
    expect(espelhar).not.toHaveBeenCalled();

    loggerError.mockClear();
    espelhar.mockRejectedValueOnce(new Error('fiscal fora do ar'));
    await maybeSyncSaleSettled(actor, SALES_TABLE_ID, settledRow());
    expect(loggerError.mock.calls).toEqual([[expect.stringContaining('recebimento da venda'), expect.objectContaining({ saleId: 'sale-1', error: 'fiscal fora do ar' })]]);
  });

  it('is NON-FATAL: a sync failure does not throw and is logged for reconciliation', async () => {
    sync.mockRejectedValueOnce(new Error('posting down'));
    await expect(
      maybeSyncSaleSettled(actor, SALES_TABLE_ID, settledRow()),
    ).resolves.toBeUndefined();
    expect(loggerError).toHaveBeenCalled();
  });
});
