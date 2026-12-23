import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTableColumnControls, type ColumnDefinition } from '../useTableColumnControls';

const cols: ColumnDefinition[] = [
  { id: 'name', label: 'Name', defaultVisible: true, defaultWidth: 120 },
  { id: 'email', label: 'Email', defaultVisible: true, defaultWidth: 100 },
];
const saved = { colWidths: { name: 300, email: 90 }, visibleCols: ['email'], orderedIds: ['email', 'name'] };

describe('useTableColumnControls — preferências salvas', () => {
  beforeEach(() => window.localStorage.clear());

  it('restaura largura, visibilidade e ordem no mount, sem regravar os defaults', async () => {
    window.localStorage.setItem('cols:r', JSON.stringify(saved));
    const { result } = renderHook(() => useTableColumnControls(cols, 'cols:r'));
    expect(result.current.columns.map((c) => c.id)).toEqual(['email', 'name']);
    expect(result.current.isVisible('name')).toBe(false);
    expect(result.current.colWidths.name).toBe(300);
    await act(async () => { await new Promise((r) => setTimeout(r, 350)); });
    expect(JSON.parse(window.localStorage.getItem('cols:r') ?? '{}')).toEqual(saved);
  });

  it('só restaura uma vez: trocar a chave não relê o armazenamento', () => {
    window.localStorage.setItem('cols:b', JSON.stringify(saved));
    const { result, rerender } = renderHook(({ k }) => useTableColumnControls(cols, k), { initialProps: { k: 'cols:a' } });
    rerender({ k: 'cols:b' });
    expect(result.current.columns.map((c) => c.id)).toEqual(['name', 'email']);
  });
});
