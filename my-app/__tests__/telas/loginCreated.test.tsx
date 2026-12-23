import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

// Fatia 4 do #1627: `?created=true` mostra o aviso uma vez e sai da URL sem mexer em `router.query`.
const nav = vi.hoisted(() => ({ query: {} as Record<string, string>, replace: vi.fn() }));

vi.mock('next/router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: nav.replace, query: nav.query, pathname: '/users/login', locale: 'pt', asPath: '/users/login' }),
}));
vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'pt' } }),
}));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('cookies-next', () => ({ getCookie: () => null, setCookie: vi.fn(), deleteCookie: vi.fn() }));
vi.mock('@/lib/context/AuthContext', () => ({
  useAuth: () => ({ user: null, isAuthenticated: false, isLoading: false, login: vi.fn(), logout: vi.fn() }),
}));
vi.mock('@/lib/services/auth.service', () => ({ AuthService: { login: vi.fn() } }));
vi.mock('@/components/layout/AuthSplitLayout', () => ({
  AuthSplitLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import LoginPage from '@/pages/users/login';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('login com ?created=true', () => {
  it('mostra o aviso, pede a URL sem `created` e não altera router.query', async () => {
    nav.query = { created: 'true', next: '/dashboard' };
    const before = { ...nav.query };
    render(<LoginPage />);
    await act(async () => {});
    expect(screen.getByText('accountCreatedSuccess')).toBeInTheDocument();
    expect(nav.replace).toHaveBeenCalledTimes(1);
    expect(nav.replace).toHaveBeenCalledWith({ pathname: '/users/login', query: { next: '/dashboard' } }, undefined, { shallow: true });
    expect(nav.query).toEqual(before);
  });

  it('sem o parâmetro não mostra o aviso nem mexe na URL', async () => {
    nav.query = {};
    render(<LoginPage />);
    await act(async () => {});
    expect(screen.queryByText('accountCreatedSuccess')).toBeNull();
    expect(nav.replace).not.toHaveBeenCalled();
  });
});
