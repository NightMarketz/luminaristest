import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useSalesData } from '../useSalesData';
import type { IDynamicTable } from '@/features/dashboard/components/shared/dynamic-tables.client';

const rows: Record<string, unknown[]> = {
  't-units': [
    { id: 'sp', data: { name: 'Matriz', timeZone: 'America/Sao_Paulo' } },
    { id: 'am', data: { name: 'Manaus', timeZone: 'America/Manaus' } },
  ],
  't-pu': ['sp', 'am'].map(unitId => ({
    id: `pu-${unitId}`, data: { productId: 'p1', unitId, stock: 3, nextExpiryDate: '2027-01-31T00:00:00.000Z' },
  })),
};

vi.mock('../../shared/useFinanceData', () => ({ useFinanceData: () => ({ salesTable: null, saleItemsTable: null }) }));
vi.mock('@/features/dashboard/shared/hooks/useTableRelationLookups', () => ({
  useTableRelationLookups: () => ({ relationLookups: {}, isLoadingRelations: false }),
}));
vi.mock('@/features/dashboard/components/shared/dynamic-tables.client', () => ({
  useTableData: (id: string) => ({ table: null, records: rows[id] ?? [], isLoading: false, refetch: vi.fn() }),
}));
vi.mock('@/lib/services/sales.service', () => ({ salesService: {}, SALE_PAYMENT_METHODS: [] }));
vi.mock('../../../services/FinanceService', () => ({ FinanceService: {} }));

const tables = [{ id: 't-units', name: 'Units' }, { id: 't-pu', name: 'Product Units' }] as IDynamicTable[];

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useSalesData — validade no índice de estoque (CP-11)', () => {
  it('vencido é decidido no fuso de cada unidade', () => {
    vi.setSystemTime(new Date('2027-02-01T03:30:00Z'));
    const { result } = renderHook(() => useSalesData(tables));
    expect(result.current.stockIndex['p1|sp'].expired).toBe(true);
    expect(result.current.stockIndex['p1|am'].expired).toBe(false);
  });
});
