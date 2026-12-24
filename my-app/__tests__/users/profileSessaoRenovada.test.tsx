import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent, waitFor } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

/**
 * Trocar a própria senha derruba todas as sessões da conta (servidor). A sessão nova deste aparelho vem no cookie
 * `httpOnly` da própria resposta (FIX-AUTH-CONTA-19, item 11): a tela não grava nada, mesmo com o token ainda no corpo.
 */

const auth = vi.hoisted(() => ({
  user: { id: 'u-1', username: 'comum', email: 'comum@test.co', name: 'Comum', role: 'USER', locale: 'pt', currency: 'BRL' } as Record<string, unknown>,
}));
const cookies = vi.hoisted(() => ({ setCookie: vi.fn() }));
const userService = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  updatePreferences: vi.fn(),
}));

vi.mock('next/router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), reload: vi.fn(), query: {}, pathname: '/users/profile', locale: 'pt', asPath: '/users/profile' }),
}));
vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (k: string, d?: unknown) => (typeof d === 'string' ? d : k), i18n: { language: 'pt', changeLanguage: vi.fn() } }),
}));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('cookies-next', () => ({ getCookie: () => 'h.p.s', setCookie: cookies.setCookie, deleteCookie: vi.fn() }));
vi.mock('@/lib/services/secondFactor.service', () => import('./segundoFatorServicoFalso'));
vi.mock('@/lib/context/AuthContext', () => ({
  useAuth: () => ({ user: auth.user, isAuthenticated: true, isLoading: false, login: vi.fn(), logout: vi.fn() }),
}));
vi.mock('@/lib/services/user.service', () => ({ UserService: userService }));

import ProfilePage from '@/pages/users/profile';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function enviar(campos: Record<string, string>) {
  const { container } = render(<ProfilePage />);
  await act(async () => {});
  for (const [name, value] of Object.entries(campos)) {
    fireEvent.change(container.querySelector(`input[name="${name}"]`)!, { target: { name, value } });
  }
  await act(async () => {
    fireEvent.submit(container.querySelector('form')!);
  });
}

describe('perfil — trocar a própria senha', () => {
  it('não grava cookie nenhum na tela e não mostra erro', async () => {
    userService.updateProfile.mockResolvedValue({ ...auth.user });

    await enviar({ password: 'Aa1-nova-senha', currentPassword: 'Aa1-senha-atual' });

    await waitFor(() => expect(userService.updateProfile).toHaveBeenCalled());
    expect(cookies.setCookie).not.toHaveBeenCalled();
    expect(screen.queryByText(/senha atual está incorreta/i)).toBeNull();
  });
});
