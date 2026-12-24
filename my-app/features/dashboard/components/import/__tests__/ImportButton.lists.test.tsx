import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import InternalPeopleView from '../../../category-views/people/InternalPeopleView';
import InternalProductsView from '../../../category-views/products/InternalProductsView';
import InternalServicesView from '../../../category-views/services/InternalServicesView';

/** IP-22: o botão "Importar" em clientes, produtos e serviços, e a lista recarregada ao fim. */
const data = vi.hoisted(() => ({
  activeTabId: 'c', productTableId: 'p' as string | null, refetch: vi.fn(), refetchStock: vi.fn(),
}));

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'pt' } }) }));
vi.mock('../ImportAssistant', () => ({
  ImportAssistant: ({ kind, onDataChanged, onClose }: { kind: string; onDataChanged: () => void; onClose: () => void }) => (
    <div role="dialog" aria-label={kind}>
      <button type="button" onClick={onDataChanged}>gravou</button>
      <button type="button" onClick={onClose}>sair</button>
    </div>
  ),
}));
vi.mock('../../../category-views/shared/components/CategoryHeader', () => ({
  default: ({ children }: { children?: React.ReactNode }) => <header>{children}</header>,
}));
vi.mock('../../../category-views/shared/components/CategoryTabs', () => ({ default: () => null }));
vi.mock('../../../category-views/shared/hooks/useFilterPersistence', () => ({
  useFilterPersistence: () => ({ isOpen: false, toggle: () => {} }),
}));
vi.mock('../../shared/FloatingActionButton', () => ({ default: () => null }));
vi.mock('../../../shared/components/StandardPagination', () => ({ StandardPagination: () => null }));
vi.mock('../../../shared/components/EmptyState', () => ({ EmptyState: () => null }));

vi.mock('../../../category-views/people/components/PeopleFilterBar', () => ({ PeopleFilterBar: () => null }));
vi.mock('../../../category-views/people/components/PeopleWizardModal', () => ({ PeopleWizardModal: () => null }));
vi.mock('../../shared/GenericDataSidebar', () => ({ default: () => null }));
vi.mock('../../../shared/components/ConfirmDeleteModal', () => ({ ConfirmDeleteModal: () => null }));
vi.mock('../../../category-views/people/hooks/usePeopleData', () => ({
  usePeopleData: () => ({
    people: [], isLoading: false, error: null, refetch: data.refetch, schemaByTableId: {}, relationLookupsByTableId: {},
    peopleTables: [
      { id: 'c', name: 'Customers', internalName: 'customers' },
      { id: 'e', name: 'Employees', internalName: 'employees' },
    ],
  }),
}));
vi.mock('../../../category-views/people/hooks/usePeopleLogic', () => ({
  usePeopleLogic: () => ({
    activeTabId: data.activeTabId, filteredPeople: [], paginatedPeople: [], tabStats: { byTable: {} },
    totalPages: 1, viewMode: 'grid', query: '', statusFilter: '',
  }),
}));

vi.mock('../../../category-views/products/ProductFilterBar', () => ({ ProductFilterBar: () => null }));
vi.mock('../../../category-views/products/components', () => ({ ProductsTable: () => null }));
vi.mock('../../../category-views/products/hooks', () => ({
  useProductFormRules: () => ({}),
  useProductsData: () => ({
    products: [], isLoading: false, listLoad: { isFirstLoad: false, problem: null, blocked: false, retry: () => {} },
    units: [], inventoryLookup: {}, productTableId: data.productTableId, productSchema: null,
    productFieldNames: new Set<string>(), categories: [], brands: [], usageTypes: [],
    refetchProducts: data.refetch, refetchInventory: data.refetchStock,
  }),
  useProductsLogic: () => ({
    query: '', categoryFilter: '', brandFilter: '', usageTypeFilter: '', statusFilter: 'active',
    paginatedProducts: [], filteredProducts: [], totalPages: 1, stats: { total: 0 }, currentPage: 1, itemsPerPage: 20,
  }),
}));

vi.mock('../../../category-views/services/ServiceFilterBar', () => ({ ServiceFilterBar: () => null }));
vi.mock('../../../category-views/services/components', () => ({ ServicesTable: () => null }));
vi.mock('../../../category-views/services/hooks', () => ({
  useServicesData: () => ({
    services: [], isLoading: false, tableId: 's', schema: null, refetch: data.refetch, serviceRelationLookups: {},
    categories: [], error: null,
  }),
  useServicesLogic: () => ({
    query: '', categoryFilter: '', statusFilter: '', filteredRecords: [], paginatedServices: [], totalPages: 1,
    itemsPerPage: 20, currentPage: 1, stats: { total: 0 },
  }),
}));

beforeEach(() => {
  data.activeTabId = 'c';
  data.productTableId = 'p';
  data.refetch.mockReset();
  data.refetchStock.mockReset();
});
afterEach(cleanup);

const button = () => screen.queryByRole('button', { name: 'button' });

describe('botão Importar nas listas', () => {
  it.each([
    ['clientes', <InternalPeopleView key="v" tables={[]} />, 'IMPORT_CUSTOMERS'],
    ['produtos', <InternalProductsView key="v" tables={[]} />, 'IMPORT_PRODUCTS'],
    ['serviços', <InternalServicesView key="v" tables={[]} />, 'IMPORT_SERVICES'],
  ])('%s: abre o assistente do tipo, recarrega a lista e fecha', (_name, view, kind) => {
    render(view);
    fireEvent.click(button()!);
    expect(screen.getByRole('dialog', { name: kind })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'gravou' }));
    expect(data.refetch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'sair' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('funcionários e fornecedores não têm importação', () => {
    data.activeTabId = 'e';
    render(<InternalPeopleView tables={[]} />);
    expect(button()).toBeNull();
  });

  it('sem a tabela de produtos (nada chegou para a conta) não há botão', () => {
    data.productTableId = null;
    render(<InternalProductsView tables={[]} />);
    expect(button()).toBeNull();
  });
});
