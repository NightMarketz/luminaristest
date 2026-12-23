import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useInventoryData } from '../useInventoryData';
import type { IDynamicTable } from '../../../../components/shared/dynamic-tables.client';

const mocks = vi.hoisted(() => ({
  useTableData: vi.fn(),
  refetch: {} as Record<string, ReturnType<typeof vi.fn>>,
  records: {} as Record<string, unknown[]>,
  updateRecord: vi.fn(),
  createRecord: vi.fn(),
}));

vi.mock('@/features/dashboard/components/shared/dynamic-tables.client', () => ({
  useTableData: mocks.useTableData,
}));
vi.mock('@/features/dashboard/shared/hooks/useTableRelationLookups', () => ({
  useTableRelationLookups: () => ({ relationLookups: {}, isLoadingRelations: false }),
}));
vi.mock('@/lib/services/dynamic-table.service', () => ({
  DynamicTableService: { updateRecord: mocks.updateRecord, createRecord: mocks.createRecord },
}));

const table = (id: string, name: string, category: string) => ({ id, name, category }) as unknown as IDynamicTable;
const tables = [
  table('t-mov', 'Stock Movements', 'inventory'),
  table('t-prod', 'Products', 'products'),
  table('t-units', 'Units', 'organization'),
  table('t-pu', 'Product Units', 'inventory'),
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.records = {
    't-prod': [{ id: 'p1', data: { name: 'Shampoo' } }, { id: 'p2', data: {} }],
    't-units': [{ id: 'u1', data: { name: 'Matriz' } }],
    't-pu': [
      { id: 'pu1', data: { productId: { id: 'p1' }, unitId: 'u1', stock: 3 } },
      { id: 'pu2', data: { productId: 'p2' } },
    ],
  };
  mocks.refetch = { 't-mov': vi.fn(), 't-prod': vi.fn(), 't-units': vi.fn(), 't-pu': vi.fn() };
  mocks.useTableData.mockImplementation((id: string) => ({
    records: mocks.records[id] ?? [],
    isLoading: false,
    refetch: mocks.refetch[id],
  }));
});

describe('useInventoryData', () => {
  it('monta o mapa de estoque por produto e unidade e os nomes', () => {
    const { result } = renderHook(() => useInventoryData(tables));
    expect(result.current.inventoryLookup.p1.u1.id).toBe('pu1');
    // Linha sem unidade fica de fora do mapa.
    expect(result.current.inventoryLookup.p2).toBeUndefined();
    expect(result.current.productNameMap).toEqual({ p1: 'Shampoo', p2: '—' });
    expect(result.current.unitNameMap).toEqual({ u1: 'Matriz' });
  });

  it('preço digitado na linha grava salePrice na linha do estoque e recarrega o estoque', async () => {
    const { result } = renderHook(() => useInventoryData(tables));
    await act(() => result.current.saveInlinePrice('pu1', 42.5));
    expect(mocks.updateRecord).toHaveBeenCalledWith('t-pu', 'pu1', { data: { salePrice: 42.5 } });
    expect(mocks.refetch['t-pu']).toHaveBeenCalledTimes(1);
  });

  it('movimentação grava na tabela de movimentos e recarrega estoque e histórico', async () => {
    const { result } = renderHook(() => useInventoryData(tables));
    await act(() => result.current.createMovement({ type: 'Out', quantity: 2 }));
    expect(mocks.createRecord).toHaveBeenCalledWith('t-mov', { data: { type: 'Out', quantity: 2 } });
    expect(mocks.refetch['t-pu']).toHaveBeenCalledTimes(1);
    expect(mocks.refetch['t-mov']).toHaveBeenCalledTimes(1);
  });

  it('sem as tabelas, preço e movimentação recusam sem chamar o servidor', async () => {
    const { result } = renderHook(() => useInventoryData([]));
    await expect(result.current.saveInlinePrice('pu1', 1)).rejects.toThrow('Inventory table not found');
    await expect(result.current.createMovement({})).rejects.toThrow('Movements table not found');
    expect(mocks.updateRecord).not.toHaveBeenCalled();
    expect(mocks.createRecord).not.toHaveBeenCalled();
  });
});
