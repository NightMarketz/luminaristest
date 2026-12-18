import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ITable } from '../../../types/RightSidebarTypes';

// Fatia 5 do #1627: os três efeitos de sincronização viraram ajuste de estado no render. Fixa o comportamento.
(globalThis as unknown as { React: typeof React }).React = React;
vi.mock('cookies-next', () => ({ getCookie: () => 'tok' }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));

import RightSidebar from '../index';
import { fireEvent } from '@testing-library/react';

const clientes: ITable = { key: 'clientes', name: 'Clientes', description: '', conversationHistory: [], fields: [{ name: 'nome', label: 'Nome', type: 'string', required: true }] };
const produtos: ITable = { key: 'produtos', name: 'Produtos', description: '', conversationHistory: [], fields: [{ name: 'sku', label: 'SKU', type: 'string', required: true }] };

function sidebar(table: ITable, isVisible = true) {
  return <RightSidebar selectedTable={table} isVisible={isVisible} sessionId="s1" onUpdateTable={() => {}} presetKey={null} />;
}

describe('RightSidebar — troca de tabela', () => {
  it('mostra a tabela nova e fecha o formulário de novo campo ao trocar de tabela', () => {
    const { rerender } = render(sidebar(clientes));
    expect(screen.getByText('Clientes')).toBeTruthy();
    fireEvent.click(screen.getByText('onboardingFieldsNewField'));
    expect(screen.getAllByText('onboardingFieldsAddNewField').length).toBeGreaterThan(0);

    rerender(sidebar(produtos));
    expect(screen.getByText('Produtos')).toBeTruthy();
    expect(screen.queryByText('Clientes')).toBeNull();
    expect(screen.queryAllByText('onboardingFieldsAddNewField')).toHaveLength(0);
  });

  it('mesma tabela devolvida pelo hook (outro objeto, mesma chave): fecha o formulário, mas não troca a cópia local', () => {
    const { rerender } = render(sidebar(clientes));
    fireEvent.click(screen.getByText('onboardingFieldsNewField'));
    rerender(sidebar({ ...clientes, name: 'Clientes (servidor)' }));
    expect(screen.queryAllByText('onboardingFieldsAddNewField')).toHaveLength(0);
    expect(screen.getByText('Clientes')).toBeTruthy();
    expect(screen.queryByText('Clientes (servidor)')).toBeNull();
  });

  it('mudar a visibilidade recarrega a cópia local com a tabela atual', () => {
    const { rerender } = render(sidebar(clientes));
    rerender(sidebar({ ...clientes, name: 'Clientes (servidor)' }, false));
    expect(screen.getByText('Clientes (servidor)')).toBeTruthy();
  });
});
