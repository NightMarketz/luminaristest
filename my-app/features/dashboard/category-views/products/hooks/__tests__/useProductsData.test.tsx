import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useProductsData } from '../useProductsData';
import type { IDynamicTable } from '../../../../components/shared/dynamic-tables.client';

const mocks = vi.hoisted(() => ({
  records: {} as Record<string, unknown[]>,
  schemas: {} as Record<string, unknown>,
  refetch: vi.fn(),
  remove: vi.fn(),
  put: vi.fn(),
}));

vi.mock('@/features/dashboard/components/shared/dynamic-tables.client', () => ({
  useTableData: (id: string) => ({
    table: mocks.schemas[id], records: mocks.records[id] ?? [], isLoading: false, refetch: mocks.refetch,
  }),
  isTableSchema: (s: unknown) => Array.isArray((s as { fields?: unknown })?.fields),
}));
vi.mock('@/features/dashboard/shared/hooks/useTableRelationLookups', () => ({
  useTableRelationLookups: () => ({ relationLookups: {}, isLoadingRelations: false }),
}));
// O serviço é o real e só a rede é falsa: o corpo que o servidor recebe faz parte do contrato.
vi.mock('@/lib/api/api-client', () => ({ apiClient: { delete: mocks.remove, put: mocks.put } }));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));

const table = (id: string, name: string, category = '', internalName = '') =>
  ({ id, name, category, internalName }) as unknown as IDynamicTable;
const tables = [
  table('t-p', 'Catálogo', '', 'products'),
  table('t-pu', 'Estoque por unidade', '', 'productUnits'),
  table('t-u', 'Filiais', '', 'units'),
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.schemas = { 't-p': { schema: { fields: [{ name: 'name' }, { name: 'sku' }] } } };
  mocks.records = {
    't-p': [
      { id: 'p1', data: { category: 'Tinta', brand: 'Zeta', usageType: 'Venda' } },
      { id: 'p2', data: { category: 'Cera', brand: 'Alfa', usageType: 'Venda' } },
      { id: 'p3', data: {} },
    ],
    't-pu': [
      { id: 'i1', data: { productId: 'p1', unitId: 'u1', stock: 2 } },
      { id: 'i2', data: { productId: 'p1' } },
    ],
    't-u': [{ id: 'u1', data: { name: 'Matriz' } }],
  };
});

describe('useProductsData', () => {
  it('acha as tabelas, monta o estoque por produto e unidade e os filtros sem repetição', () => {
    const { result } = renderHook(() => useProductsData(tables));
    const r = result.current;
    expect([r.productTableId, r.inventoryTableId, r.hasInventory, r.hasUnits]).toEqual(['t-p', 't-pu', true, true]);
    expect(Object.keys(r.inventoryLookup.p1)).toEqual(['u1']);
    expect(r.inventoryLookup.p1.u1.id).toBe('i1');
    expect(r.categories).toEqual(['Cera', 'Tinta']);
    expect(r.brands).toEqual(['Alfa', 'Zeta']);
    expect(r.usageTypes).toEqual(['Venda']);
    expect([...r.productFieldNames]).toEqual(['name', 'sku']);
  });

  it('excluir apaga o produto e recarrega', async () => {
    const { result } = renderHook(() => useProductsData(tables));
    await act(() => result.current.deleteProduct({ id: 'p1', data: {} }));
    expect(mocks.remove).toHaveBeenCalledWith('/dynamic-tables/t-p/data/p1', { silent: true });
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it('inativar grava só isActive e recarrega; sem o campo na tabela, a ação não existe', async () => {
    expect(renderHook(() => useProductsData(tables)).result.current.setProductActive).toBeUndefined();
    mocks.schemas = { 't-p': { schema: { fields: [{ name: 'name' }, { name: 'isActive' }] } } };
    const { result } = renderHook(() => useProductsData(tables));
    await act(() => result.current.setProductActive!({ id: 'p1', data: {} }, false));
    expect(mocks.put).toHaveBeenCalledWith('/dynamic-tables/t-p/data/p1', { data: { isActive: false } }, expect.anything());
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it('sem tabelas não há estoque nem unidades e excluir recusa', async () => {
    mocks.records = {};
    const { result } = renderHook(() => useProductsData([]));
    expect([result.current.hasInventory, result.current.hasUnits, result.current.productTable]).toEqual([false, false, null]);
    await expect(result.current.deleteProduct({ id: 'p1', data: {} })).rejects.toThrow('Product table not found');
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});
