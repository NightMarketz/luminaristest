import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import InternalProductsView from '../../InternalProductsView';

/** Inativar, reativar e recarregar não podem deixar o foco no body (BE-INCR-CADASTRO-PRODUTO, "só com teclado"). */
const data = vi.hoisted(() => ({ products: [] as { id: string; data: { name: string } }[], isLoading: false }));

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'pt' } }) }));
vi.mock('../../hooks', () => ({
  useProductFormRules: () => ({}),
  useProductsData: () => ({
    products: data.products,
    isLoading: data.isLoading,
    listLoad: { isFirstLoad: data.isLoading && data.products.length === 0, problem: null, blocked: false, retry: () => {} },
    units: [],
    inventoryLookup: {},
    productTableId: 't1',
    productSchema: null,
    productFieldNames: new Set<string>(),
    categories: [],
    brands: [],
    usageTypes: [],
    setProductActive: async () => {},
  }),
  useProductsLogic: () => ({
    query: '', categoryFilter: '', brandFilter: '', usageTypeFilter: '', statusFilter: 'active',
    paginatedProducts: data.products,
    filteredProducts: data.products,
    totalPages: 1,
    stats: { total: data.products.length },
    currentPage: 1,
    itemsPerPage: 20,
  }),
}));
vi.mock('../../components', () => ({
  ProductsTable: ({ products, onSetActive }: { products: typeof data.products; onSetActive: (p: unknown, active: boolean) => Promise<void> }) => (
    <ul>
      {products.map((p) => (
        <li key={p.id}>
          <button type="button" onClick={() => void onSetActive(p, false)}>{p.data.name}</button>
        </li>
      ))}
    </ul>
  ),
}));
vi.mock('../../ProductFilterBar', () => ({ ProductFilterBar: () => null }));
vi.mock('../../../shared/components/CategoryHeader', () => ({ default: () => null }));
vi.mock('../../../shared/hooks/useFilterPersistence', () => ({ useFilterPersistence: () => ({ isOpen: false, toggle: () => {} }) }));
vi.mock('../../../../shared/components/StandardPagination', () => ({ StandardPagination: () => null }));

const product = (id: string, name: string) => ({ id, data: { name } });
afterEach(cleanup);

describe('lista de produtos: foco', () => {
  it('a recarga não troca a lista por "carregando"', () => {
    data.products = [product('1', 'Esmalte')];
    data.isLoading = false;
    const view = render(<InternalProductsView tables={[]} />);
    data.isLoading = true;
    view.rerender(<InternalProductsView tables={[]} />);
    expect(screen.getByRole('button', { name: 'Esmalte' })).toBeTruthy();
  });

  it('a linha inativada sai e o foco vai para a lista', async () => {
    data.products = [product('1', 'Esmalte'), product('2', 'Base')];
    data.isLoading = false;
    const view = render(<InternalProductsView tables={[]} />);
    const button = screen.getByRole('button', { name: 'Esmalte' });
    button.focus();
    await act(async () => { fireEvent.click(button); });
    data.products = [product('2', 'Base')];
    view.rerender(<InternalProductsView tables={[]} />);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'products_view.title' }));
  });
});
