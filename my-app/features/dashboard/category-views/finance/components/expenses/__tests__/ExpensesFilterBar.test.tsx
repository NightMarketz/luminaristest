import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ExpensesFilterBar } from '../ExpensesFilterBar';

(globalThis as unknown as { React: typeof React }).React = React;

vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string, fallback?: string) => fallback ?? key }),
}));
vi.mock('@/lib/context/CurrencyContext', () => ({
  useFormatCurrency: () => (v: number) => `R$ ${v}`,
}));
vi.mock('@/features/dashboard/category-views/shared/SortSelect', () => ({ SortSelect: () => null }));

const props = {
  query: '',
  setQuery: vi.fn(),
  periodFilter: 'all' as const,
  setPeriodFilter: vi.fn(),
  categoryFilter: 'all',
  setCategoryFilter: vi.fn(),
  periodLabels: { all: 'Todos', this_month: 'Este mês' },
  categoryOptions: ['Luz'],
  totalRecords: 7,
  totalAmount: 1200,
  sortConfig: null,
  setSortConfig: vi.fn(),
  records: [],
};

describe('ExpensesFilterBar', () => {
  it('mostra os totais e repassa busca, período e categoria', () => {
    render(<ExpensesFilterBar {...props} />);
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('R$ 1200')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Descrição, valor...'), { target: { value: 'luz' } });
    fireEvent.click(screen.getByRole('button', { name: 'Este mês' }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Luz' } });
    expect(props.setQuery).toHaveBeenCalledWith('luz');
    expect(props.setPeriodFilter).toHaveBeenCalledWith('this_month');
    expect(props.setCategoryFilter).toHaveBeenCalledWith('Luz');
  });

  it('sem categorias, o seletor não aparece', () => {
    render(<ExpensesFilterBar {...props} categoryOptions={[]} />);
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});
