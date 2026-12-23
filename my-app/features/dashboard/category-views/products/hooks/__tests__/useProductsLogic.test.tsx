import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useProductsLogic } from '../useProductsLogic';

const rec = (id: string, data: Record<string, unknown>) => ({ id, data }) as never;
const products = [rec('a', { name: 'Antigo' }), rec('b', { name: 'Bom', isActive: true }), rec('c', { name: 'Fora', isActive: false })];
const setup = (list = products) =>
  renderHook(() => useProductsLogic({ products: list, inventoryLookup: {} } as unknown as Parameters<typeof useProductsLogic>[0]));
const ids = (rows: { id: string }[]) => rows.map(r => r.id).sort();

describe('useProductsLogic — situação do produto', () => {
  it('abre só com os ativos (sem o campo vale ativo) e troca para inativos e todos', () => {
    const { result } = setup();
    expect(ids(result.current.filteredProducts)).toEqual(['a', 'b']);
    act(() => result.current.setStatusFilter('inactive'));
    expect(ids(result.current.filteredProducts)).toEqual(['c']);
    act(() => result.current.setStatusFilter('all'));
    expect(ids(result.current.filteredProducts)).toEqual(['a', 'b', 'c']);
  });

  it('trocar a situação volta à primeira página', () => {
    const { result } = setup(Array.from({ length: 200 }, (_, i) => rec(`x${i}`, { name: `Item ${i}` })));
    act(() => result.current.setCurrentPage(2));
    expect(result.current.currentPage).toBe(2);
    act(() => result.current.setStatusFilter('all'));
    expect(result.current.currentPage).toBe(1);
  });
});

describe('useProductsLogic — busca pelo código (CP-16)', () => {
  it('acha o produto pelo código de barras e pelo código interno', () => {
    const list = [rec('a', { name: 'Shampoo', barcode: '7891000315507' }), rec('b', { name: 'Creme', sku: 'CR-01' })];
    const productSchema = { schema: { fields: [{ name: 'name' }, { name: 'sku' }, { name: 'barcode' }] } };
    const { result } = renderHook(() => useProductsLogic({ products: list, productSchema }));
    act(() => result.current.setQuery('7891000315507'));
    expect(ids(result.current.filteredProducts)).toEqual(['a']);
    act(() => result.current.setQuery('cr-01'));
    expect(ids(result.current.filteredProducts)).toEqual(['b']);
  });
});
