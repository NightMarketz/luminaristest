import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { IDynamicTable } from '../../../components/shared/dynamic-tables.client';
import InternalPlanningView from '../InternalPlanningView';

const t = (key: string) => key;
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t }) }));
vi.mock('../hooks/usePlanningData', () => ({
  usePlanningData: () => ({ records: [], events: [], isLoading: false, error: null, refetch: () => {} }),
}));
vi.mock('../hooks/usePlanningLogic', () => ({
  usePlanningLogic: ({ onTabChangeCallback }: { onTabChangeCallback: (id: string) => void }) => ({
    viewMode: 'solid',
    filteredRecords: [],
    handleTabChange: onTabChangeCallback,
  }),
}));
vi.mock('../../shared/hooks/useFilterPersistence', () => ({
  useFilterPersistence: () => ({ isOpen: false, toggle: () => {} }),
}));
vi.mock('../../shared/components/CategoryHeader', () => ({ default: () => null }));
vi.mock('../../shared/components/CategoryTabs', () => ({
  default: ({ activeTabId, onTabChange }: { activeTabId: string; onTabChange: (id: string) => void }) => (
    <button onClick={() => onTabChange('b')}>aba:{activeTabId}</button>
  ),
}));
vi.mock('../components/PlanningFilterBar', () => ({ PlanningFilterBar: () => null }));
vi.mock('../components/PlanningCalendar', () => ({ PlanningCalendar: () => null }));
vi.mock('../../../components/shared/GenericDataSidebar', () => ({ default: () => null }));
vi.mock('../../../shared/components/ConfirmDeleteModal', () => ({ ConfirmDeleteModal: () => null }));

const tables = (ids: string[]) => ids.map((id) => ({ id, name: id, internalName: id })) as unknown as IDynamicTable[];

describe('InternalPlanningView: aba ativa', () => {
  it('escolhe a primeira tabela quando a lista chega depois', () => {
    const { rerender } = render(<InternalPlanningView tables={tables([])} />);
    rerender(<InternalPlanningView tables={tables(['a', 'b'])} />);
    expect(screen.getByRole('button').textContent).toBe('aba:a');
  });

  it('mantém a aba escolhida quando a lista de tabelas muda', () => {
    const { rerender } = render(<InternalPlanningView tables={tables(['a', 'b'])} />);
    fireEvent.click(screen.getByRole('button'));
    rerender(<InternalPlanningView tables={tables(['c', 'b'])} />);
    expect(screen.getByRole('button').textContent).toBe('aba:b');
  });
});
