import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { tPt } from './i18nSegundoFator';

(globalThis as unknown as { React: typeof React }).React = React;

/** SEGUNDO-FATOR item 29: quem entrou com a frase chega ao perfil com o aviso de cadastrar o aparelho novo. */

const router = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  query: {} as Record<string, string>,
  pathname: '/users/profile',
  asPath: '/users/profile',
  locale: 'pt',
}));
const auth = vi.hoisted(() => ({
  user: { id: 'u-1', username: 'ana', email: 'ana@test.co', name: 'Ana', role: 'USER', locale: 'pt', currency: 'BRL' },
}));

vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: tPt, i18n: { language: 'pt' } }) }));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('@/lib/services/secondFactor.service', () => import('./segundoFatorServicoFalso'));
vi.mock('@/lib/context/AuthContext', () => ({
  useAuth: () => ({ user: auth.user, isAuthenticated: true, isLoading: false, login: vi.fn(), logout: vi.fn() }),
}));
vi.mock('@/lib/services/user.service', () => ({ UserService: {} }));

import ProfilePage from '@/pages/users/profile';

const NOTICE = 'Você entrou com a frase de recuperação e o segundo fator foi desligado. Cadastre o aparelho novo.';

afterEach(() => {
  cleanup();
  router.query = {};
});

describe('perfil depois de entrar com a frase', () => {
  it('mostra o aviso dentro da seção Segurança', () => {
    router.query = { secondFactor: 'recovery' };
    const { container } = render(<ProfilePage />);
    expect(container.querySelector('#seguranca')!.textContent).toContain(NOTICE);
    // Chegada por carga de página: sem isto o foco fica no início do documento.
    expect(document.activeElement).toBe(container.querySelector('#seguranca'));
  });

  it('sem o parâmetro não há aviso', () => {
    render(<ProfilePage />);
    expect(screen.queryByText(NOTICE)).toBeNull();
  });
});
