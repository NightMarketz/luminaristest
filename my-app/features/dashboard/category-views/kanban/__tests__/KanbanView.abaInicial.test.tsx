import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IDynamicTable } from '../../../components/shared/dynamic-tables.client';
import KanbanView from '../KanbanView';

const hook = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));

vi.mock('../hooks/useKanbanData', () => ({ useKanbanData: () => hook.value }));
vi.mock('../InternalKanbanView', () => ({
  default: ({ activeTabId, setActiveTabId }: { activeTabId: string; setActiveTabId: (id: string) => void }) => (
    <button onClick={() => setActiveTabId('b')}>aba:{activeTabId}</button>
  ),
}));

const data = (ids: string[]) => ({
  kanbanTables: ids.map((id) => ({ id })),
  tasks: [],
  isLoading: false,
  error: null,
  refetch: () => {},
  schemaByTableId: {},
});
const tables: IDynamicTable[] = [];

describe('KanbanView: aba ativa', () => {
  beforeEach(() => { hook.value = data([]); });

  it('escolhe a primeira tabela quando ela chega', () => {
    const { rerender } = render(<KanbanView tables={tables} />);
    expect(screen.getByRole('button').textContent).toBe('aba:');
    hook.value = data(['a', 'b']);
    rerender(<KanbanView tables={tables} />);
    expect(screen.getByRole('button').textContent).toBe('aba:a');
  });

  it('mantém a aba escolhida quando a lista de tabelas muda', () => {
    hook.value = data(['a', 'b']);
    const { rerender } = render(<KanbanView tables={tables} />);
    fireEvent.click(screen.getByRole('button'));
    hook.value = data(['c', 'b']);
    rerender(<KanbanView tables={tables} />);
    expect(screen.getByRole('button').textContent).toBe('aba:b');
  });
});
