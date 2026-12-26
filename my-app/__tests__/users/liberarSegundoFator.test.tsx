import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { tPt } from './i18nSegundoFator';
import { ok, reply } from './segundoFatorServidor';

(globalThis as unknown as { React: typeof React }).React = React;

/** SEGUNDO-FATOR item 31: a ação só aparece para funcionário (quem diz é o servidor) e libera com a senha de quem faz. */

const spies = vi.hoisted(() => ({ apiFetch: vi.fn() }));
const router = vi.hoisted(() => ({ query: { id: 'u-alvo' }, push: vi.fn(), pathname: '/users/edit/[id]' }));
const auth = vi.hoisted(() => ({ user: { id: 'u-admin', role: 'ADMIN' } }));

vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: tPt }),
  withTranslation: () => (Component: React.ComponentType<Record<string, unknown>>) =>
    function Translated(props: Record<string, unknown>) {
      return <Component {...props} t={tPt} i18n={{ language: 'pt' }} />;
    },
}));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('@/lib/context/AuthContext', () => ({
  useAuth: () => ({ user: auth.user, isAuthenticated: true, isLoading: false }),
}));
vi.mock('@/lib/api/session-fetch', () => ({ apiFetch: spies.apiFetch, apiBaseUrl: () => '' }));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));

import EditPage from '@/pages/users/edit/[id]';

const RESET = '/users/u-alvo/second-factor/reset';
const BUTTON = 'Desligar segundo fator';
const target = { id: 'u-alvo', name: 'Bia', username: 'bia', email: 'bia@test.co', role: 'USER' };
let resetResponse: () => Response | Promise<Response>;

async function open(extra: object) {
  spies.apiFetch.mockImplementation(async (path: string) => {
    if (path === '/users/u-alvo') return ok({ ...target, ...extra });
    if (path === RESET) return resetResponse();
    return reply(404, {});
  });
  render(<EditPage />);
  await act(async () => {});
}
const sent = () => spies.apiFetch.mock.calls.filter(([path]) => path === RESET).map(([, init]) => JSON.parse(init.body));
const openForm = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: BUTTON }));
  });
};
const send = async (password: string) => {
  const field = screen.getByLabelText('Sua senha');
  fireEvent.change(field, { target: { value: password } });
  await act(async () => {
    fireEvent.submit(field.closest('form')!);
  });
};

beforeEach(() => {
  resetResponse = () => ok();
});
afterEach(() => {
  cleanup();
  spies.apiFetch.mockReset();
});

describe('editar usuário: desligar o segundo fator de um funcionário', () => {
  it('funcionário vê a ação; quem não é vê "peça à equipe"; sem o campo, nada aparece', async () => {
    await open({ secondFactorResetAllowed: true });
    expect(screen.getByRole('button', { name: BUTTON })).toBeTruthy();
    cleanup();
    await open({ secondFactorResetAllowed: false });
    expect(screen.queryByRole('button', { name: BUTTON })).toBeNull();
    expect(screen.getByText('Para desligar o segundo fator desta conta, peça à equipe.')).toBeTruthy();
    cleanup();
    await open({});
    expect(screen.queryByText(/segundo fator/i)).toBeNull();
  });

  it('pede confirmação e a senha; senha errada fica no passo; certa libera', async () => {
    await open({ secondFactorResetAllowed: true });
    await openForm();
    expect(sent()).toEqual([]);
    expect(screen.getByText(/encerra as sessões dele/)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Sua senha'));
    resetResponse = () => reply(400, { code: 'CURRENT_PASSWORD_INVALID', message: 'x' });
    await send('errada');
    expect(screen.getByRole('alert').textContent).toBe('Senha atual incorreta.');
    resetResponse = () => ok();
    await send('Senha123');
    expect(sent()).toEqual([{ currentPassword: 'errada' }, { currentPassword: 'Senha123' }]);
    expect(screen.getByRole('status').textContent).toBe('Segundo fator desligado. O funcionário precisa entrar de novo.');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: BUTTON }));
  });

  it.each([
    ['SECOND_FACTOR_RESET_NEEDS_REQUEST', 'Esta conta não é mais de um funcionário ativo: peça à equipe.'],
    ['SECOND_FACTOR_NOT_ENABLED', 'O segundo fator não está ligado nesta conta.'],
  ])('409 %s tem texto próprio', async (code, text) => {
    await open({ secondFactorResetAllowed: true });
    await openForm();
    resetResponse = () => reply(409, { code, message: 'x' });
    await send('Senha123');
    expect(screen.getByRole('alert').textContent).toBe(text);
  });

  it('duplo clique envia uma vez; Esc cancela sem enviar', async () => {
    await open({ secondFactorResetAllowed: true });
    await openForm();
    fireEvent.keyDown(screen.getByLabelText('Sua senha'), { key: 'Escape' });
    expect(sent()).toEqual([]);
    await openForm();
    resetResponse = () => new Promise<Response>(() => {});
    const field = screen.getByLabelText('Sua senha');
    fireEvent.change(field, { target: { value: 'Senha123' } });
    act(() => {
      fireEvent.submit(field.closest('form')!);
      fireEvent.submit(field.closest('form')!);
    });
    expect(sent()).toHaveLength(1);
  });
});
