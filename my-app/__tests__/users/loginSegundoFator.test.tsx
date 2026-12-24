import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { tPt } from './i18nSegundoFator';

(globalThis as unknown as { React: typeof React }).React = React;

/**
 * SEGUNDO-FATOR item 29: passo do código no login. O `apiClient` é o de verdade (só o `fetch` é falso), para o 401 do
 * passo 2 provar que não vira "sessão expirada".
 */

const spies = vi.hoisted(() => ({ login: vi.fn(), push: vi.fn(), apiFetch: vi.fn() }));
const router = vi.hoisted(() => ({
  push: spies.push,
  replace: vi.fn(),
  query: {},
  pathname: '/users/login',
  locale: 'pt',
  defaultLocale: 'en',
}));

vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: tPt }) }));
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('@/lib/context/AuthContext', () => ({
  useAuth: () => ({ user: null, isAuthenticated: false, isLoading: false, login: spies.login, logout: vi.fn() }),
}));
vi.mock('@/lib/api/session-fetch', () => ({ apiFetch: spies.apiFetch, apiBaseUrl: () => '' }));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));
vi.mock('@/components/layout/AuthSplitLayout', () => ({
  AuthSplitLayout: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}));

import LoginPage from '@/pages/users/login';
import { SESSION_EXPIRED_EVENT } from '@/lib/api/sessionExpired';

const user = { id: 'u-1', name: 'Ana', username: 'ana', email: 'ana@test.co', role: 'USER', locale: 'pt', currency: 'BRL' };
const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });
const challenge = () => reply(200, { success: true, data: { secondFactorRequired: true } });
const callsTo = (path: string) => spies.apiFetch.mock.calls.filter(([route]) => route === path);
const STEP2 = '/auth/login/second-factor';

const assign = vi.fn();
const expired = vi.fn();
const realLocation = window.location;

beforeEach(() => {
  window.addEventListener(SESSION_EXPIRED_EVENT, expired);
  Object.defineProperty(window, 'location', { configurable: true, value: { ...realLocation, assign } });
});

afterEach(() => {
  cleanup();
  window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
  vi.clearAllMocks();
  spies.apiFetch.mockReset();
});

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const code = () => field('Código de 6 dígitos');
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const submit = async (input: HTMLElement) => {
  await act(async () => {
    fireEvent.submit(input.closest('form')!);
  });
};

async function reachCodeStep() {
  spies.apiFetch.mockResolvedValueOnce(challenge());
  const view = render(<LoginPage />);
  type(view.container.querySelector('#identifier')!, 'ana');
  type(view.container.querySelector('#password')!, 'Senha123');
  await submit(view.container.querySelector('#password') as HTMLElement);
  return view;
}

describe('login com segundo fator', () => {
  it('troca para o passo do código com foco no campo, sem sessão nem nada guardado no navegador', async () => {
    await reachCodeStep();
    expect(document.activeElement).toBe(code());
    expect(code().getAttribute('inputmode')).toBe('numeric');
    expect(code().getAttribute('autocomplete')).toBe('one-time-code');
    expect(spies.login).not.toHaveBeenCalled();
    expect(spies.push).not.toHaveBeenCalled();
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
    expect((screen.getByRole('button', { name: 'Conferir' }) as HTMLButtonElement).type).toBe('submit');
  });

  it('código certo entra; letras não entram no campo e menos de 6 dígitos não vai ao servidor', async () => {
    await reachCodeStep();
    type(code(), '12a34');
    expect(code().value).toBe('1234');
    await submit(code());
    expect(callsTo(STEP2)).toHaveLength(0);

    spies.apiFetch.mockResolvedValueOnce(reply(200, { success: true, data: { user } }));
    type(code(), '123456');
    await submit(code());
    expect(JSON.parse(callsTo(STEP2)[0][1].body)).toEqual({ code: '123456' });
    expect(spies.login).toHaveBeenCalledWith(expect.objectContaining({ id: 'u-1' }));
    expect(spies.push).toHaveBeenCalledWith('/');
  });

  it('código errado mostra o erro junto do campo, limpa, mantém o foco e não desloga', async () => {
    await reachCodeStep();
    spies.apiFetch.mockResolvedValueOnce(reply(401, { code: 'SECOND_FACTOR_INVALID', message: 'Código inválido.' }));
    type(code(), '000000');
    await submit(code());
    expect(screen.getByRole('alert').textContent).toBe('Código ou frase inválidos.');
    expect(code().getAttribute('aria-describedby')).toContain('secondFactorError');
    expect(code().value).toBe('');
    expect(document.activeElement).toBe(code());
    expect(expired).not.toHaveBeenCalled();
    expect(spies.login).not.toHaveBeenCalled();
    expect(spies.push).not.toHaveBeenCalled();
  });

  it.each([
    [429, { code: 'SECOND_FACTOR_LOCKED', retryAfterSeconds: 3500 }, 'Muitas tentativas. Tente de novo em 59 min.'],
    [429, { error: 'Too many login attempts.' }, 'Muitas tentativas. Espere um pouco e tente de novo.'],
    [503, { code: 'auth_totp_key_missing' }, 'Recurso indisponível, fale com o suporte.'],
  ])('resposta %i mostra o texto certo', async (status, body, text) => {
    await reachCodeStep();
    spies.apiFetch.mockResolvedValueOnce(reply(status, body));
    type(code(), '000000');
    await submit(code());
    expect(screen.getByRole('alert').textContent).toBe(text);
  });

  it.each(['botão', 'Esc'])('voltar (%s) retorna à senha, apagada', async (how) => {
    const { container } = await reachCodeStep();
    if (how === 'Esc') fireEvent.keyDown(code(), { key: 'Escape' });
    else fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(container.querySelector<HTMLInputElement>('#password')!.value).toBe('');
    expect(container.querySelector<HTMLInputElement>('#identifier')!.value).toBe('ana');
    expect(screen.queryByLabelText('Código de 6 dígitos')).toBeNull();
    expect(document.activeElement).toBe(container.querySelector('#password'));
  });

  it('desafio vencido volta à senha com aviso', async () => {
    const { container } = await reachCodeStep();
    spies.apiFetch.mockResolvedValueOnce(reply(401, { code: 'SECOND_FACTOR_CHALLENGE_EXPIRED' }));
    type(code(), '123456');
    await submit(code());
    expect(screen.getByRole('alert').textContent).toBe('O login expirou: entre de novo com a senha.');
    expect(container.querySelector('#password')).not.toBeNull();
    expect(expired).not.toHaveBeenCalled();
  });

  it('dois envios seguidos fazem um pedido só', async () => {
    await reachCodeStep();
    spies.apiFetch.mockReturnValueOnce(new Promise(() => {}));
    type(code(), '123456');
    const form = code().closest('form')!;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    expect(callsTo(STEP2)).toHaveLength(1);
  });

  it('entrar com a frase vai à seção Segurança do perfil sem passar pelo contexto da sessão', async () => {
    await reachCodeStep();
    fireEvent.click(screen.getByRole('button', { name: 'Usar a frase de recuperação' }));
    const phrase = field('Frase de recuperação');
    expect(document.activeElement).toBe(phrase);
    spies.apiFetch.mockResolvedValueOnce(reply(200, { success: true, data: { user, secondFactorOffByRecovery: true } }));
    type(phrase, '  um dois tres  ');
    await submit(phrase);
    expect(JSON.parse(callsTo(STEP2)[0][1].body)).toEqual({ recoveryPhrase: 'um dois tres' });
    expect(assign).toHaveBeenCalledWith('/pt/users/profile?secondFactor=recovery');
    expect(spies.login).not.toHaveBeenCalled();
  });
});
