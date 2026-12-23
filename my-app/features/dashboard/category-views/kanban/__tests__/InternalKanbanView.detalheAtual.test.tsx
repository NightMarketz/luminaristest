import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, cleanup, fireEvent, screen } from '@testing-library/react';
import { InternalKanbanView } from '../InternalKanbanView';
import type { Task } from '../../../../../types/Task.types';
import type { IDynamicTable, ITableSchema } from '../../../components/shared/dynamic-tables.client';

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string, d?: string) => d ?? k }) }));
vi.mock('../../../../../lib/services/dynamic-table.service', () => ({ DynamicTableService: {} }));
vi.mock('../KanbanColumn', () => ({
  default: ({ tasks, onTaskClick }: { tasks: Task[]; onTaskClick: (t: Task) => void }) => (
    <>{tasks.map((t) => <button key={t.id} onClick={() => onTaskClick(t)}>abrir {t.id}</button>)}</>
  ),
}));
vi.mock('../KanbanFilterBar', () => ({ KanbanFilterBar: () => null }));
vi.mock('../components/KanbanCardDetailModal', () => ({
  KanbanCardDetailModal: ({ task }: { task: Task }) => <p data-testid="detalhe">{String((task as unknown as { date: string }).date)}</p>,
}));
vi.mock('../hooks/useRelationLookups', () => ({ useRelationLookups: () => ({ lookups: {} }) }));
vi.mock('../../../components/shared/FloatingActionButton', () => ({ default: () => null }));
vi.mock('../../shared/components/CategoryHeader', () => ({ default: () => null }));
vi.mock('../../shared/components/CategoryTabs', () => ({ default: () => null }));
vi.mock('../../shared/hooks/useFilterPersistence', () => ({ useFilterPersistence: () => ({ isOpen: false, toggle: () => {} }) }));

afterEach(() => cleanup());

const schema = { fields: [{ name: 'status', type: 'select', options: ['To Do'] }] } as unknown as ITableSchema;
const table = { id: 't1', name: 'Tasks', internalName: 'tasks' } as unknown as IDynamicTable;
const card = (date: string) => ({ id: 'k1', name: 'k1', status: 'To Do', priority: null, dynamicTableId: 't1', date }) as unknown as Task;
const view = (tasks: Task[]) => (
  <InternalKanbanView tables={[table]} tasks={tasks} activeTabId="t1" setActiveTabId={() => {}}
    schemaByTableId={{ t1: schema }} isLoading={false} error={null} refetch={() => {}} />
);

describe('InternalKanbanView — o detalhe aberto acompanha o registro recarregado', () => {
  it('depois do refetch, o detalhe recebe o valor novo', () => {
    const { rerender } = render(view([card('2026-12-30')]));
    fireEvent.click(screen.getByText('abrir k1'));
    expect(screen.getByTestId('detalhe').textContent).toBe('2026-12-30');
    rerender(view([card('2026-12-31')]));
    expect(screen.getByTestId('detalhe').textContent).toBe('2026-12-31');
  });
});
