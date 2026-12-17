import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string, d?: string) => d ?? k }) }));
vi.mock('../../lib/services/dynamic-table.service', () => ({
  DynamicTableService: { getSidebar: vi.fn(async () => ({ data: [] })) },
}));

import { DashboardSidebar } from '../../features/dashboard/DashboardSidebar';
import { CustomizeColumnsPanel } from '../../features/dashboard/shared/components/CustomizeColumnsPanel';

function mql(narrow: boolean) {
  window.matchMedia = ((q: string) => ({ matches: narrow && q.includes('767'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
}
const sidebar = () => <DashboardSidebar onSelectCategory={() => {}} selectedCategory={null} />;
const largura = (c: HTMLElement) => c.querySelector('aside')?.className ?? '';

describe('DashboardSidebar — recolhimento inicial', () => {
  beforeEach(() => { localStorage.clear(); mql(false); });

  it('tela larga sem preferência: nasce aberta', async () => {
    const { container } = render(sidebar());
    await waitFor(() => expect(largura(container)).toContain('w-64'));
  });

  it('tela estreita: nasce recolhida', async () => {
    mql(true);
    const { container } = render(sidebar());
    await waitFor(() => expect(largura(container)).toContain('w-20'));
  });

  it('preferência salva recolhida: nasce recolhida', async () => {
    localStorage.setItem('sidebar_collapsed', 'true');
    const { container } = render(sidebar());
    await waitFor(() => expect(largura(container)).toContain('w-20'));
  });

  it('o botão alterna e grava a escolha; vale a escolha do usuário daí em diante', async () => {
    localStorage.setItem('sidebar_collapsed', 'true');
    const { container } = render(sidebar());
    await waitFor(() => expect(largura(container)).toContain('w-20'));
    fireEvent.click(screen.getByTitle('Expand'));
    expect(largura(container)).toContain('w-64');
    expect(localStorage.getItem('sidebar_collapsed')).toBe('false');
    fireEvent.click(screen.getByTitle('Collapse'));
    expect(largura(container)).toContain('w-20');
    expect(localStorage.getItem('sidebar_collapsed')).toBe('true');
  });
});

describe('CustomizeColumnsPanel', () => {
  const cols = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] as never;
  it('aberto, desenha o painel no corpo da página (portal) com a contagem de colunas', async () => {
    render(<CustomizeColumnsPanel columns={cols} visibleCols={new Set(['a'])} onToggle={() => {}} onMoveColumn={() => {}} onReset={() => {}} isOpen onOpenChange={() => {}} />);
    await waitFor(() => expect(screen.getByText('1/2')).toBeTruthy());
  });
  it('fechado, não desenha o painel', () => {
    render(<CustomizeColumnsPanel columns={cols} visibleCols={new Set(['a'])} onToggle={() => {}} onMoveColumn={() => {}} onReset={() => {}} isOpen={false} onOpenChange={() => {}} />);
    expect(screen.queryByText('1/2')).toBeNull();
  });
});
