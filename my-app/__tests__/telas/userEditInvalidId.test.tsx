import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

// Fatia 4 do #1627: id inválido na edição de usuário vira erro na tela (ajuste no render), sem pedir o usuário.
const nav = vi.hoisted(() => ({ query: {} as Record<string, string | string[] | undefined> }));
const userService = vi.hoisted(() => ({
  getUserById: vi.fn(async () => ({ id: 'u-1', username: 'ana', email: 'a@x.co', name: 'Ana', role: 'ADMIN' })),
}));

vi.mock('next/router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), query: nav.query, pathname: '/', locale: 'pt', asPath: '/' }),
}));
vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'pt', changeLanguage: vi.fn() } }),
  withTranslation: () => (C: React.ComponentType<Record<string, unknown>>) =>
    function Translated(p: Record<string, unknown>) {
      return <C {...p} t={(k: string) => k} i18n={{ language: 'pt' }} />;
    },
}));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('cookies-next', () => ({ getCookie: () => 'h.p.s', setCookie: vi.fn(), deleteCookie: vi.fn() }));
vi.mock('@/lib/context/AuthContext', () => {
  const value = { user: { id: 'u-1', role: 'ADMIN' }, isAuthenticated: true, isLoading: false, login: vi.fn(), logout: vi.fn() };
  return { useAuth: () => value };
});
vi.mock('@/lib/services/user.service', () => ({ UserService: userService }));

import EditUserPage from '@/pages/users/edit/[id]';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('edição de usuário — id da URL', () => {
  it('id que não é texto: mostra o erro de id inválido e não pede o usuário', async () => {
    nav.query = { id: ['a', 'b'] };
    render(<EditUserPage />);
    await act(async () => {});
    expect(screen.getByRole('alert')).toHaveTextContent('userEditInvalidId');
    expect(userService.getUserById).not.toHaveBeenCalled();
  });

  it('query ainda sem id (rota não pronta): fica carregando, sem erro e sem pedido', async () => {
    nav.query = {};
    render(<EditUserPage />);
    await act(async () => {});
    expect(screen.queryByRole('alert')).toBeNull();
    expect(userService.getUserById).not.toHaveBeenCalled();
  });

  it('id válido: pede o usuário e não mostra erro', async () => {
    nav.query = { id: 'u-1' };
    render(<EditUserPage />);
    await act(async () => {});
    expect(userService.getUserById).toHaveBeenCalledWith('u-1');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
