import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

/** L-20261224-143654-3779: erro geral no cadastro e no login deixava o foco no body. */
const api = vi.hoisted(() => ({ signup: vi.fn(), apiFetch: vi.fn() }));
vi.mock('next/router', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), query: {}, pathname: '/users/login', locale: 'pt' }) }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('@/lib/hoc/withAuth', () => ({ default: (c: unknown) => c }));
vi.mock('@/lib/context/AuthContext', () => ({ useAuth: () => ({ login: vi.fn(), isLoading: false }) }));
vi.mock('@/lib/services/auth.service', () => ({ AuthService: { signup: api.signup } }));
vi.mock('@/lib/api/session-fetch', () => ({ apiFetch: api.apiFetch, apiBaseUrl: () => '' }));
vi.mock('@/components/layout/AuthSplitLayout', () => ({
  AuthSplitLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import LoginPage from '@/pages/users/login';
import SignupPage from '@/pages/users/signup';

afterEach(cleanup);

async function enviar() {
  const botao = document.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  botao.focus();
  await act(async () => { fireEvent.submit(document.querySelector('form')!); });
}

describe.each([
  ['cadastro', SignupPage, () => api.signup.mockRejectedValue(new Error('recusado'))],
  ['login', LoginPage, () => api.apiFetch.mockImplementation(async () => new Response(JSON.stringify({ success: false, message: 'recusado' }), { status: 401 }))],
] as const)('%s com erro geral', (_nome, Pagina, recusar) => {
  it('leva o foco para a mensagem, também na segunda recusa', async () => {
    recusar();
    const rolar = vi.fn();
    Element.prototype.scrollIntoView = rolar;
    const Tela = Pagina as unknown as React.ComponentType;
    render(<Tela />);
    await enviar();
    expect(document.activeElement).toBe(screen.getByRole('alert'));
    await enviar();
    expect(document.activeElement).toBe(screen.getByRole('alert'));
    expect(rolar).toHaveBeenLastCalledWith({ block: 'center' });
  });
});
