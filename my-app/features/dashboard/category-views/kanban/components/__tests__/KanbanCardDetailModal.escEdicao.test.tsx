import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { KanbanCardDetailModal } from '../KanbanCardDetailModal';
import type { ITableSchema } from '@/features/dashboard/components/shared/dynamic-tables.client';
import type { Task } from '@/types/Task.types';

/**
 * Testes de comportamento do detalhe do card do Kanban — lacuna L-20261215-181813-55b1.
 *
 * (a) Fechar e reabrir: a descrição não salva é descartada; ao reabrir mostra o texto gravado, fora de edição.
 * (b) Esc fecha o detalhe. Com a confirmação de exclusão aberta, Esc não fecha o detalhe por baixo dela.
 */
vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string, def?: unknown) => (typeof def === 'string' ? def : key) }),
}));
vi.mock('@/lib/services/dynamic-table.service', () => ({ DynamicTableService: {} }));
vi.mock('@/features/dashboard/components/forms/RelationSelector', () => ({ default: () => null }));
vi.mock('@/lib/context/CurrencyContext', () => ({
  useCurrency: () => ({ currency: 'USD' }),
  useFormatCurrency: () => (v: number | null | undefined) => String(v ?? 0),
}));

afterEach(() => cleanup());

const schema = { fields: [] } as unknown as ITableSchema;
const task = {
  id: 'k1',
  name: 'Cartão',
  description: 'Texto salvo',
  status: 'Todo',
  priority: null,
  createdAt: '2026-12-15T12:00:00.000Z',
  updatedAt: '2026-12-15T12:00:00.000Z',
} as unknown as Task;

function montar(isOpen: boolean, onClose: () => void = () => {}) {
  return (
    <KanbanCardDetailModal
      isOpen={isOpen}
      onClose={onClose}
      task={task}
      tableId="t"
      tableSchema={schema}
      onUpdate={() => {}}
    />
  );
}

describe('KanbanCardDetailModal — (a) fechar e reabrir não mantém a edição', () => {
  it('reabrir mostra o texto gravado, fora do modo de edição', () => {
    const { rerender } = render(montar(true));

    fireEvent.click(screen.getByText('Editar'));
    expect(screen.getByRole('textbox')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'rascunho não salvo' } });

    rerender(montar(false));
    rerender(montar(true));

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('Texto salvo')).toBeTruthy();
    expect(screen.queryByText('rascunho não salvo')).toBeNull();
  });
});

describe('KanbanCardDetailModal — (b) tecla Esc', () => {
  it('Esc fecha o detalhe', () => {
    const onClose = vi.fn();
    render(montar(true, onClose));

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Esc não fecha o detalhe enquanto a confirmação de exclusão está aberta', async () => {
    const onClose = vi.fn();
    render(montar(true, onClose));

    fireEvent.click(screen.getByText('Excluir').closest('button')!);
    await waitFor(() => expect(document.querySelector('[data-confirm-cancel]')).not.toBeNull());

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).not.toHaveBeenCalled();
  });
});
