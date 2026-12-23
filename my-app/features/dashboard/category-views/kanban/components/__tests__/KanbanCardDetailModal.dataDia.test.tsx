import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, cleanup } from '@testing-library/react';
import { KanbanCardDetailModal } from '../KanbanCardDetailModal';
import { formatDateNumericBR } from '@/features/dashboard/shared/utils/formatters';
import type { ITableSchema } from '@/features/dashboard/components/shared/dynamic-tables.client';
import type { Task } from '@/types/Task.types';

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string, d?: unknown) => (typeof d === 'string' ? d : k) }) }));
vi.mock('@/lib/services/dynamic-table.service', () => ({ DynamicTableService: {} }));
vi.mock('@/features/dashboard/components/forms/RelationSelector', () => ({ default: () => null }));
vi.mock('@/lib/context/CurrencyContext', () => ({
  useCurrency: () => ({ currency: 'BRL' }),
  useFormatCurrency: () => (v: number | null | undefined) => String(v ?? 0),
}));

afterEach(() => cleanup());

const schema = { fields: [{ name: 'date', label: 'Due Date', type: 'date' }] } as unknown as ITableSchema;

function renderTask(date: string) {
  const task = { id: 'k1', name: 'Tarefa', description: null, status: 'To Do', priority: null, date } as unknown as Task;
  return render(
    <KanbanCardDetailModal isOpen onClose={() => {}} task={task} tableId="t" tableSchema={schema} onUpdate={() => {}} />,
  ).baseElement.textContent;
}

describe('KanbanCardDetailModal — campo que é só dia (fuso America/Sao_Paulo)', () => {
  it('mostra o dia gravado, sem recuar um dia', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('America/Sao_Paulo');
    const texto = renderTask('2026-12-30T00:00:00.000Z');
    expect(texto).toContain('30/12/2026');
    expect(texto).not.toContain('29/12/2026');
  });

  it('data com hora real continua convertida para o horário local', () => {
    expect(renderTask('2026-12-30T01:00:00.000Z')).toContain('29/12/2026');
    expect(formatDateNumericBR('2026-12-30T01:00:00.000Z')).toBe('29/12/2026');
  });
});
