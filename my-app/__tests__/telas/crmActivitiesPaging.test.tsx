import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

// Fatia 4 do #1627: o ajuste "página fora da janela volta à 1" saiu de efeito e roda no render.
const table = vi.hoisted(() => ({ rows: [] as Array<Record<string, unknown>> }));

vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (_k: string, d?: string) => d ?? _k }),
}));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('@/lib/hoc/withAuth', () => ({ default: (C: unknown) => C }));
vi.mock('../../lib/hoc/withAuth', () => ({ default: (C: unknown) => C }));
vi.mock('../../features/crm/hooks/useCrmTable', () => ({
  useCrmTable: () => ({ loading: false, error: null, rows: table.rows, reload: vi.fn() }),
}));
vi.mock('../../features/crm/components/CrmLayout', () => ({
  CrmLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../features/dashboard/shared/components/StandardPagination', () => ({
  StandardPagination: ({ currentPage, totalPages, onPageChange }: { currentPage: number; totalPages: number; onPageChange: (p: number) => void }) => (
    <button onClick={() => onPageChange(totalPages)}>{`pagina ${currentPage} de ${totalPages}`}</button>
  ),
}));

import ActivitiesPage from '../../pages/crm/activities';

const makeRows = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `a${i}`, createdAt: new Date(2026, 0, 1, 0, 0, n - i).toISOString(), data: { type: 'note', message: `msg ${i}` } }));

afterEach(() => {
  cleanup();
});

describe('atividades do CRM — paginação', () => {
  it('lista vazia na página 1 não entra em laço de render', () => {
    table.rows = [];
    render(<ActivitiesPage />);
    expect(screen.getByText('Nenhuma atividade registrada.')).toBeInTheDocument();
  });

  it('na última página, se os dados encolhem para caber em 1 página, volta à página 1', () => {
    table.rows = makeRows(60);
    const { rerender } = render(<ActivitiesPage />);
    fireEvent.click(screen.getByText('pagina 1 de 3'));
    expect(screen.getByText('pagina 3 de 3')).toBeInTheDocument();
    table.rows = makeRows(30);
    rerender(<ActivitiesPage />);
    expect(screen.getByText('pagina 1 de 2')).toBeInTheDocument();
    expect(screen.getByText('msg 0')).toBeInTheDocument();
  });
});
