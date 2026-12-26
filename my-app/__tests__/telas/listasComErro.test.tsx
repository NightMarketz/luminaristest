import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import InternalProductsView from '@/features/dashboard/category-views/products/InternalProductsView';
import InternalInventoryView from '@/features/dashboard/category-views/inventory/InternalInventoryView';
import type { IDynamicTable } from '@/features/dashboard/components/shared/dynamic-tables.client';

/**
 * Falha de carga nas listas de produtos e de estoque, com os hooks reais e só a rede falsa: "nenhum produto" é
 * resposta errada quando a busca falhou, e saldo zero também (CADASTRO-PRODUTO, quatro estados; ESTOQUE, EV-21).
 */
const net = vi.hoisted(() => ({
  fail: {} as Record<string, { status: number; message: string } | undefined>,
  rows: {} as Record<string, unknown[]>,
  calls: [] as string[],
  created: [] as unknown[],
}));

vi.mock('next-i18next', () => {
  const t = (key: string, second?: unknown, third?: Record<string, unknown>) => {
    const values = (typeof second === 'object' && second ? second : third ?? {}) as Record<string, unknown>;
    const text = typeof second === 'string' ? second : String(values.defaultValue ?? key);
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(values[name] ?? ''));
  };
  return { useTranslation: () => ({ t, i18n: { language: 'pt' } }) };
});
vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: vi.fn(), pathname: '/dashboard', isReady: true }) }));
vi.mock('@/lib/services/dynamic-table.service', () => ({
  DynamicTableService: {
    getTableById: async (id: string) => {
      net.calls.push(id);
      const failure = net.fail[id];
      if (failure) throw failure;
      return { data: { id, name: id, schema: { fields: [{ name: 'name', label: 'Nome', type: 'string' }] } } };
    },
    getTableData: async (id: string) => ({ data: net.rows[id] ?? [], totalPages: 1 }),
    createRecord: async (id: string, body: unknown) => { net.created.push([id, body]); return {}; },
  },
}));
vi.mock('@/lib/services/inventoryValued.service', () => ({
  inventoryValuedService: new Proxy({}, { get: () => async () => { throw { status: 403 }; } }),
}));
vi.mock('@/lib/context/CurrencyContext', () => ({
  useCurrency: () => ({ currency: 'BRL' }),
  SUPPORTED_CURRENCIES: [{ code: 'BRL', locale: 'pt-BR', symbol: 'R$' }],
}));
vi.mock('@/features/dashboard/shared/hooks/useRenderTypedValue', () => {
  const show = () => null;
  return { useRenderTypedValue: () => show };
});
vi.mock('@/features/dashboard/shared/hooks/useTableRelationLookups', () => {
  const none = { relationLookups: {}, isLoadingRelations: false };
  return { useTableRelationLookups: () => none };
});
vi.mock('@/features/dashboard/components/shared/GenericDataSidebar', () => ({ default: () => null }));
vi.mock('@/features/dashboard/components/forms/RelationSelector', () => ({ default: () => null }));
vi.mock('@/features/dashboard/components/shared/FloatingActionButton', () => ({ default: () => null }));
vi.mock('@/features/dashboard/category-views/products/components', () => ({
  ProductsTable: ({ products }: { products: { id: string; data: { name: string } }[] }) => (
    <ul>{products.map((p) => <li key={p.id}>{p.data.name}</li>)}</ul>
  ),
}));

const table = (id: string, name: string, category: string) =>
  ({ id, name, category, internalName: id, schema: { fields: [] } }) as unknown as IDynamicTable;
const tables = [
  table('products', 'Products', 'products'),
  table('productUnits', 'Product Units', 'inventory'),
  table('units', 'Units', 'organization'),
  table('movements', 'Stock Movements', 'inventory'),
];
const down = { status: 500, message: 'caiu' };
const denied = { status: 403, message: 'negado' };

beforeEach(() => {
  Element.prototype.scrollTo = () => {}; // o jsdom não traz
  net.fail = {};
  net.calls = [];
  net.created = [];
  net.rows = {
    products: [{ id: 'p1', data: { name: 'Esmalte', usageType: 'Internal Use' } }],
    units: [{ id: 'u1', data: { name: 'Matriz' } }],
    productUnits: [{ id: 'pu1', data: { productId: 'p1', unitId: 'u1', stock: 7, reserved: 0 } }],
  };
});
afterEach(cleanup);

const retryButton = () => screen.findByRole('button', { name: 'Tentar de novo' });

describe('lista de produtos', () => {
  it('API fora: diz que não carregou, e "tentar de novo" traz os produtos sem perder o foco', async () => {
    net.fail.products = down;
    render(<InternalProductsView tables={tables} />);
    const button = await retryButton();
    expect(screen.getByRole('alert').textContent).toContain('Não deu para carregar a lista.');
    expect(screen.queryByText('Nenhum produto atende aos filtros selecionados.')).toBeNull();

    net.fail = {};
    net.calls = [];
    button.focus();
    fireEvent.click(button);
    await screen.findByText('Esmalte');
    expect(net.calls).toEqual(['products']); // só o que falhou
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Produtos' }));
  });

  it('403: sem permissão, e não oferece repetir', async () => {
    net.fail.products = denied;
    render(<InternalProductsView tables={tables} />);
    expect((await screen.findByRole('alert')).textContent).toBe('Você não tem permissão para ver esta lista.');
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
  });

  it('só o estoque falhou: os produtos aparecem com o aviso', async () => {
    net.fail.productUnits = down;
    render(<InternalProductsView tables={tables} />);
    await screen.findByText('Esmalte');
    expect(screen.getByRole('alert').textContent).toContain('Parte dos dados não carregou.');
  });

  it('sem produto e sem erro continua sendo lista vazia', async () => {
    net.rows.products = [];
    render(<InternalProductsView tables={tables} />);
    await screen.findByText('Nenhum produto atende aos filtros selecionados.');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('aba de estoque', () => {
  const region = () => screen.getByRole('region', { name: 'Lista de estoque' });

  it('API do saldo fora: não mostra zero no lugar do saldo, e "tentar de novo" traz a tabela', async () => {
    net.fail.productUnits = down;
    render(<InternalInventoryView tables={tables} />);
    const button = await within(await screen.findByRole('region', { name: 'Lista de estoque' })).findByRole('button', { name: 'Tentar de novo' });
    expect(within(region()).queryByRole('table')).toBeNull();

    net.fail = {};
    button.focus();
    fireEvent.click(button);
    await within(region()).findByRole('table');
    expect(document.activeElement).toBe(region());
  });

  it('API dos produtos fora: não manda conferir as tabelas instaladas', async () => {
    net.fail.products = down;
    render(<InternalInventoryView tables={tables} />);
    await within(await screen.findByRole('region', { name: 'Lista de estoque' })).findByRole('button', { name: 'Tentar de novo' });
    expect(screen.queryByText('Nenhum dado encontrado')).toBeNull();
  });

  it('403 no saldo: sem permissão', async () => {
    net.fail.productUnits = denied;
    render(<InternalInventoryView tables={tables} />);
    await within(await screen.findByRole('region', { name: 'Lista de estoque' })).findByText('Você não tem permissão para ver esta lista.');
  });

  it('só com o teclado: abre as unidades, abre a movimentação, Esc fecha e devolve o foco', async () => {
    render(<InternalInventoryView tables={tables} />);
    const toggle = await screen.findByRole('button', { name: 'Unidades de Esmalte' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    const move = screen.getByTitle('Registrar Movimentação');
    move.focus();
    fireEvent.click(move);
    const dialog = await screen.findByRole('dialog', { name: 'Nova Movimentação' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(move);
  });

  it('gravar a movimentação mantém a linha aberta e devolve o foco ao botão', async () => {
    render(<InternalInventoryView tables={tables} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Unidades de Esmalte' }));
    const move = screen.getByTitle('Registrar Movimentação');
    move.focus();
    fireEvent.click(move);
    const dialog = await screen.findByRole('dialog', { name: 'Nova Movimentação' });
    fireEvent.change(within(dialog).getAllByRole('combobox')[1], { target: { value: 'Internal Use' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Aumentar' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar Fluxo' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(net.created).toHaveLength(1);
    expect(document.activeElement).toBe(move);
  });
});
