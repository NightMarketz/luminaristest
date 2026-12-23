import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

// Fatia 4 do #1627: `?category=` e a bandeira do seed saíram de efeito com setState.
const nav = vi.hoisted(() => ({ query: {} as Record<string, string>, isReady: true }));

vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'pt' } }),
}));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('next/router', () => ({
  useRouter: () => ({ query: nav.query, isReady: nav.isReady, push: vi.fn(), replace: vi.fn(), pathname: '/dashboard' }),
}));
vi.mock('next/head', () => ({ default: () => null }));
vi.mock('next/dynamic', () => ({ default: () => () => <div data-testid="category-view" /> }));
const auth = vi.hoisted(() => ({ user: { id: 'u1' }, isLoading: false }));
vi.mock('../../lib/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../lib/services/dynamic-table.service', () => ({
  DynamicTableService: { getTables: vi.fn(async () => ({ data: [] })) },
}));
vi.mock('../../features/dev/seed', () => ({ runDevSeed: vi.fn() }));
vi.mock('../../features/dashboard/components/DashboardOverview', () => ({ default: () => null }));
vi.mock('../../features/dashboard/DashboardSidebar', () => ({
  DashboardSidebar: ({ selectedCategory, enableDevSeed }: { selectedCategory: string | null; enableDevSeed: boolean }) => (
    <div>
      <span data-testid="cat">{String(selectedCategory)}</span>
      <span data-testid="seed">{String(enableDevSeed)}</span>
    </div>
  ),
}));

import DashboardPage from '../../pages/dashboard/index';

beforeEach(() => {
  nav.query = {};
  nav.isReady = true;
  window.localStorage.clear();
  window.history.replaceState({}, '', '/dashboard');
});
afterEach(() => {
  cleanup();
});

describe('dashboard — categoria pela URL', () => {
  it('?category= já abre a categoria; trocar o parâmetro troca a categoria', async () => {
    nav.query = { category: 'Vendas' };
    const { rerender } = render(<DashboardPage allTables={[]} />);
    await act(async () => {});
    expect(screen.getByTestId('cat')).toHaveTextContent('Vendas');
    nav.query = { category: 'Estoque' };
    rerender(<DashboardPage allTables={[]} />);
    expect(screen.getByTestId('cat')).toHaveTextContent('Estoque');
  });

  it('só aplica quando a rota fica pronta', async () => {
    nav.query = { category: 'Vendas' };
    nav.isReady = false;
    const { rerender } = render(<DashboardPage allTables={[]} />);
    await act(async () => {});
    expect(screen.getByTestId('cat')).toHaveTextContent('null');
    nav.isReady = true;
    rerender(<DashboardPage allTables={[]} />);
    expect(screen.getByTestId('cat')).toHaveTextContent('Vendas');
  });
});

describe('dashboard — bandeira do seed de desenvolvimento', () => {
  it('desligada por padrão', async () => {
    render(<DashboardPage allTables={[]} />);
    await act(async () => {});
    expect(screen.getByTestId('seed')).toHaveTextContent('false');
  });

  it('?devSeed=1 liga e grava no localStorage', async () => {
    window.history.replaceState({}, '', '/dashboard?devSeed=1');
    render(<DashboardPage allTables={[]} />);
    await act(async () => {});
    expect(screen.getByTestId('seed')).toHaveTextContent('true');
    expect(window.localStorage.getItem('enable_dev_seed')).toBe('true');
  });

  it('valor já gravado no localStorage liga sem o parâmetro', async () => {
    window.localStorage.setItem('enable_dev_seed', 'true');
    render(<DashboardPage allTables={[]} />);
    await act(async () => {});
    expect(screen.getByTestId('seed')).toHaveTextContent('true');
  });
});
