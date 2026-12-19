import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent, waitFor } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

/**
 * Trocar a própria senha derruba todas as sessões da conta (servidor). A tela de perfil não pode deslogar quem trocou:
 * ela guarda a sessão nova que o servidor devolve; sem sessão nova (troca só de nome), o cookie não é tocado.
 */

const auth = vi.hoisted(() => ({
  user: { id: 'u-1', username: 'comum', email: 'comum@test.co', name: 'Comum', role: 'USER', locale: 'pt', currency: 'BRL' } as Record<string, unknown>,
}));
const cookies = vi.hoisted(() => ({ setCookie: vi.fn() }));
const userService = vi.hoisted(() => ({
  updateOwnProfile: vi.fn(),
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

describe('perfil — sessão nova ao trocar a própria senha', () => {
  it('guarda o token novo no cookie até o prazo devolvido pelo servidor', async () => {
    const expiresAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    userService.updateOwnProfile.mockResolvedValue({ user: { ...auth.user }, session: { token: 'novo.tok.en', expiresAt } });

    await enviar({ password: 'Aa1-nova-senha', currentPassword: 'Aa1-senha-atual' });

    await waitFor(() => expect(cookies.setCookie).toHaveBeenCalledTimes(1));
    const [nome, valor, opcoes] = cookies.setCookie.mock.calls[0];
    expect(nome).toBe('auth_token');
    expect(valor).toBe('novo.tok.en');
    expect(opcoes.maxAge).toBeGreaterThan(3 * 24 * 60 * 60 - 60);
    expect(opcoes.maxAge).toBeLessThanOrEqual(3 * 24 * 60 * 60);
    expect(screen.queryByText(/senha atual está incorreta/i)).toBeNull();
  });

  it('sem sessão nova (troca só de nome), o cookie da sessão não é tocado', async () => {
    userService.updateOwnProfile.mockResolvedValue({ user: { ...auth.user, name: 'Novo' }, session: null });

    await enviar({ name: 'Novo' });

    await waitFor(() => expect(userService.updateOwnProfile).toHaveBeenCalled());
    expect(cookies.setCookie).not.toHaveBeenCalled();
  });
});
