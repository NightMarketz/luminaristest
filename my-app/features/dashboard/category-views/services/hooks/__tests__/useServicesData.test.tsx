import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useServicesData } from '../useServicesData';
import type { IDynamicTable } from '../../../../components/shared/dynamic-tables.client';

const mocks = vi.hoisted(() => ({
  records: [] as unknown[],
  table: null as unknown,
  usedId: '',
  refetch: vi.fn(),
  deleteRecord: vi.fn(),
}));

vi.mock('@/features/dashboard/components/shared/dynamic-tables.client', () => ({
  useTableData: (id: string) => {
    mocks.usedId = id;
    return { table: mocks.table, records: mocks.records, isLoading: false, refetch: mocks.refetch };
  },
  isTableSchema: (s: unknown) => Array.isArray((s as { fields?: unknown })?.fields),
}));
vi.mock('@/features/dashboard/shared/hooks/useTableRelationLookups', () => ({
  useTableRelationLookups: () => ({ relationLookups: {}, isLoadingRelations: false }),
}));
vi.mock('@/lib/services/dynamic-table.service', () => ({
  DynamicTableService: { deleteRecord: mocks.deleteRecord },
}));

const tables = [{ id: 't-s', name: 'Cardápio', category: 'services' }] as unknown as IDynamicTable[];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.table = { schema: { fields: [{ name: 'name' }, { name: 'duration' }] } };
  mocks.records = [
    { id: 's1', data: { category: 'Unha' } },
    { id: 's2', data: { category: 'Cabelo' } },
    { id: 's3', data: { category: 'Unha' } },
    { id: 's4', data: {} },
  ];
});

describe('useServicesData', () => {
  it('usa a tabela de serviços e expõe categorias sem repetição, em ordem, e os campos do schema', () => {
    const { result } = renderHook(() => useServicesData(tables));
    expect(mocks.usedId).toBe('t-s');
    expect(result.current.tableId).toBe('t-s');
    expect(result.current.services).toHaveLength(4);
    expect(result.current.categories).toEqual(['Cabelo', 'Unha']);
    expect([...result.current.serviceFieldNames]).toEqual(['name', 'duration']);
  });

  it('excluir apaga o serviço e recarrega; sem tabela recusa', async () => {
    const view = renderHook(({ t }) => useServicesData(t), { initialProps: { t: tables } });
    await act(() => view.result.current.deleteService({ id: 's1', data: {} }));
    expect(mocks.deleteRecord).toHaveBeenCalledWith('t-s', 's1');
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
    view.rerender({ t: [] });
    await expect(view.result.current.deleteService({ id: 's1', data: {} })).rejects.toThrow('Services table not found');
    expect(mocks.deleteRecord).toHaveBeenCalledTimes(1);
  });
});
