import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useExpensesLogic } from '../useExpensesLogic';

vi.mock('next-i18next', () => {
  const t = (_key: string, fallback: string) => fallback;
  return { useTranslation: () => ({ t }) };
});

const table = {
  schema: {
    fields: [
      { name: 'description', type: 'string' },
      { name: 'dueDate', type: 'date' },
      { name: 'category', type: 'select', options: ['Aluguel', { value: 'Luz', label: 'Energia' }] },
      { name: 'amount', type: 'currency' },
    ],
  },
} as never;
const rec = (id: string, description: string, dueDate: string, category: string, amount: unknown) =>
  ({ id, data: { description, dueDate, category, amount } }) as never;
const records = [
  rec('a', 'sala', '2026-06-10', 'Aluguel', 1000),
  rec('b', 'conta de luz', '2026-05-10', 'Luz', '200'),
  rec('c', 'conta antiga', '2025-01-10', 'Luz', 'abc'),
];
const run = () => renderHook(() => useExpensesLogic(table, records)).result;
const ids = (rows: { id: string }[]) => rows.map(r => r.id);

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-06-15T12:00:00-03:00')); });
afterEach(() => { vi.useRealTimers(); });

describe('useExpensesLogic', () => {
  it('soma o que está filtrado e ignora valor que não é número', () => {
    const result = run();
    expect(result.current.totalAmount).toBe(1200);
    expect(result.current.categoryOptions).toEqual(['Aluguel', 'Luz']);
  });

  it('filtra por período, categoria e busca, juntos', () => {
    const result = run();
    act(() => result.current.setPeriodFilter('this_month'));
    expect(ids(result.current.filteredRecords)).toEqual(['a']);
    act(() => result.current.setPeriodFilter('last_month'));
    expect(ids(result.current.filteredRecords)).toEqual(['b']);
    act(() => result.current.setPeriodFilter('all'));
    act(() => result.current.setCategoryFilter('Luz'));
    expect(ids(result.current.filteredRecords)).toEqual(['b', 'c']);
    expect(result.current.totalAmount).toBe(200);
    act(() => result.current.setQuery('antiga'));
    expect(ids(result.current.filteredRecords)).toEqual(['c']);
  });

  it('cada filtro e a ordenação voltam à página 1', () => {
    const result = run();
    const changes = [
      () => result.current.setQuery('x'),
      () => result.current.setPeriodFilter('this_year'),
      () => result.current.setCategoryFilter('Luz'),
      () => result.current.setSortConfig({ field: 'amount', direction: 'asc' } as never),
    ];
    for (const change of changes) {
      act(() => result.current.setCurrentPage(3));
      act(change);
      expect(result.current.currentPage).toBe(1);
    }
  });

  it('ordena pelo campo pedido e pagina em 25', () => {
    const many = Array.from({ length: 30 }, (_, i) => rec(`r${i}`, 'x', '2026-06-01', 'Luz', 30 - i));
    const { result } = renderHook(() => useExpensesLogic(table, many));
    act(() => result.current.setSortConfig({ field: 'amount', direction: 'asc' } as never));
    expect(result.current.totalPages).toBe(2);
    expect(result.current.paginatedRecords[0].id).toBe('r29');
    act(() => result.current.setCurrentPage(2));
    expect(result.current.paginatedRecords).toHaveLength(5);
  });
});
