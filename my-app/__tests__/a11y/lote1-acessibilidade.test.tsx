import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { PlanningFilterBar } from '@/features/dashboard/category-views/planning/components/PlanningFilterBar';
import { KanbanCardDetailModal } from '@/features/dashboard/category-views/kanban/components/KanbanCardDetailModal';
import { LeadAttachmentsPanel } from '@/features/crm/components/LeadAttachmentsPanel';

/**
 * Lote 1 de acessibilidade (L1–L8): comportamento novo com teste.
 * - Teclado: Enter ativa o "Total" da agenda, a descrição vazia do card do Kanban.
 * - Confirmação: apagar anexo do lead usa a confirmação do app, não `window.confirm`.
 * - Rótulos (L1–L5): testes-guarda de fonte, no padrão do repo, para os botões só com ícone.
 * - KPI (L7): guarda de fonte (o grid pede dados de gráfico que não cabem aqui).
 * - Locale: `actions.decrease` e `actions.increase` existem em pt e en.
 */

const deleteAttachment = vi.hoisted(() => vi.fn());

vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (key: string, def?: unknown) => (typeof def === 'string' ? def : key) }),
}));
vi.mock('@/lib/services/dynamic-table.service', () => ({ DynamicTableService: {} }));
vi.mock('@/features/dashboard/components/forms/RelationSelector', () => ({ default: () => null }));
vi.mock('@/lib/context/CurrencyContext', () => ({
  useCurrency: () => ({ currency: 'USD' }),
  useFormatCurrency: () => (v: number | null | undefined) => String(v ?? 0),
}));
vi.mock('@/lib/services/crm.service', () => ({ CrmService: { deleteAttachment } }));
vi.mock('@/features/crm/hooks/useLeadAttachments', () => ({
  useLeadAttachments: () => ({
    loading: false,
    error: null,
    attachments: [{ id: 'a1', fileName: 'contrato.pdf', size: 10, createdAt: '2026-12-22T12:00:00.000Z' }],
    reload: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
  deleteAttachment.mockReset();
});

const ROOT = path.resolve(__dirname, '..', '..');
const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8');

describe('L6 — filtro "Total" da agenda ativa com teclado', () => {
  it('Enter no "Total" limpa o filtro de status', () => {
    const setStatusFilter = vi.fn();
    render(
      <PlanningFilterBar
        eventCounts={{ scheduled: 1, completed: 0, noShow: 0, cancelled: 0 }}
        totalEvents={1}
        query=""
        setQuery={() => {}}
        statusFilter="scheduled"
        setStatusFilter={setStatusFilter}
        sortConfig={null}
        setSortConfig={() => {}}
        records={[]}
        schema={null}
      />,
    );

    const total = screen.getByRole('button', { name: /Total/ });
    expect(total.getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(total, { key: 'Enter' });

    expect(setStatusFilter).toHaveBeenCalledWith(null);
  });
});

describe('L3 — descrição vazia do card do Kanban ativa com teclado', () => {
  it('Enter na descrição vazia abre a edição', async () => {
    const task = {
      id: 'k2', name: 'Cartão', description: null, status: 'Todo', priority: null,
      createdAt: '2026-12-22T12:00:00.000Z', updatedAt: '2026-12-22T12:00:00.000Z',
    } as never;

    render(
      <KanbanCardDetailModal
        isOpen
        onClose={() => {}}
        task={task}
        tableId="t"
        tableSchema={{ fields: [] } as never}
        onUpdate={() => {}}
      />,
    );

    const vazio = screen.getByRole('button', { name: /Adicione uma descrição/ });
    fireEvent.keyDown(vazio, { key: 'Enter' });

    await waitFor(() => expect(screen.getByRole('textbox')).toBeTruthy());
  });
});

describe('L8 — apagar anexo usa a confirmação do app', () => {
  it('não chama window.confirm e exclui só depois de confirmar no diálogo', async () => {
    deleteAttachment.mockResolvedValue(undefined);
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(<LeadAttachmentsPanel leadId="L1" />);

    fireEvent.click(screen.getByRole('button', { name: /Excluir: contrato\.pdf/ }));

    const dialog = await screen.findByRole('dialog');
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(deleteAttachment).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(deleteAttachment).toHaveBeenCalledWith('a1'));
    confirmSpy.mockRestore();
  });
});

describe('L1–L5 — botões só com ícone têm rótulo (guarda de fonte)', () => {
  const rotulos: Array<[string, string]> = [
    ['features/dashboard/category-views/finance/components/sales/SalesCreateModal.tsx', 'common:actions.close'],
    ['features/dashboard/category-views/finance/components/sales/create/inputs.tsx', 'actions.decrease'],
    ['features/dashboard/category-views/finance/components/sales/create/inputs.tsx', 'actions.increase'],
    ['features/dashboard/category-views/inventory/components/MovementModal.tsx', 'common:actions.decrease'],
    ['features/dashboard/category-views/inventory/components/MovementModal.tsx', 'common:actions.increase'],
    ['features/dashboard/category-views/kanban/components/KanbanCardDetailModal.tsx', 'common:actions.close'],
    ['features/dashboard/category-views/people/components/PeopleWizardModal.tsx', 'common:actions.close'],
    ['features/dashboard/components/shared/GenericDataSidebar.tsx', 'common:actions.close'],
    ['features/dashboard/category-views/shared/components/RelationCell.tsx', 'common:actions.close'],
    ['pages/users/index.tsx', 'common:actions.close'],
    ['features/interview/components/RightSidebar/index.tsx', 'common:actions.close'],
  ];
  it.each(rotulos)('%s tem aria-label com %s', (arquivo, chave) => {
    expect(read(arquivo)).toContain(`aria-label={t('${chave}'`);
  });
});

describe('L7 — cartões de KPI ativam com teclado (guarda de fonte)', () => {
  it('usa activatableProps (Enter/Espaço) no lugar do onClick sem teclado', () => {
    const src = read('features/dashboard/category-views/finance/components/analytics/kpi/KpiGridLayout.tsx');
    expect(src).toContain("{...activatableProps(() => handleKpiClick(kpi), { role: 'button' })}");
    expect(src).not.toContain('onClick={() => handleKpiClick(kpi)}');
  });
});

describe('locale — ações − e + em pt e en', () => {
  it('actions.decrease e actions.increase existem nos dois idiomas', () => {
    for (const lang of ['pt', 'en']) {
      const json = JSON.parse(read(`public/locales/${lang}/common.json`)) as {
        actions: Record<string, string>;
      };
      expect(json.actions.decrease, `${lang} actions.decrease`).toBeTruthy();
      expect(json.actions.increase, `${lang} actions.increase`).toBeTruthy();
    }
  });
});
