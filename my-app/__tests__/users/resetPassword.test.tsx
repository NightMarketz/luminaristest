import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import pt from '../../public/locales/pt/common.json';

(globalThis as unknown as { React: typeof React }).React = React;

/** BE-INCR-RECUPERAR-SENHA, itens 27 e 30 e critério 13: a página de escolher a senha. */
const router = { pathname: '/users/reset-password', isReady: true, asPath: '/users/reset-password', locale: 'pt', defaultLocale: 'en', replace: vi.fn() };
vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('next-i18next', async () => {
  const words = (await import('../../public/locales/pt/common.json')).default;
  const t = (key: string) => key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], words) ?? key;
  return { useTranslation: () => ({ t }) };
});
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
// O `next/head` de verdade só escreve dentro do Next; o React 19 sobe o `<meta>` para o `<head>` sozinho.
vi.mock('next/head', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../../components/layout/AuthSplitLayout', () => ({
  AuthSplitLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import ResetPasswordPage from '../../pages/users/reset-password';

const text = pt.passwordRecovery;
const SECRET = 'segredo-inventado-do-teste_123';
const GOOD = 'Senha1nova';
const fetchMock = vi.fn<typeof fetch>();
const answer = (status: number, body: object = { success: true }) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const invalidLinkAnswer = () => answer(400, { code: 'password_reset_invalid', message: 'x' });

const open = (hash = `#t=${SECRET}`) => {
  window.history.replaceState(null, '', `/pt/users/reset-password${hash}`);
  return render(<React.StrictMode><ResetPasswordPage /></React.StrictMode>);
};
const password = () => screen.getByLabelText(text.newPasswordLabel) as HTMLInputElement;
const confirmation = () => screen.getByLabelText(text.confirmationLabel) as HTMLInputElement;
const send = () => fireEvent.submit(password().closest('form') as HTMLFormElement);
const fill = (first: string, second = first) => {
  fireEvent.change(password(), { target: { value: first } });
  fireEvent.change(confirmation(), { target: { value: second } });
};
const heading = (name: string) => screen.findByRole('heading', { name });

const focused = (element: HTMLElement) => waitFor(() => expect(document.activeElement).toBe(element));

const stored: string[] = [];
beforeEach(() => {
  stored.length = 0;
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation((key, value) => void stored.push(`${key}=${value}`));
});
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  router.replace.mockReset();
  router.asPath = '/users/reset-password';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('escolher a senha nova', () => {
  it('carregar 5 vezes não chama a API; o segredo sai da barra, não vai a storage nem a cookie', () => {
    for (let load = 0; load < 5; load += 1) {
      open();
      expect(window.location.href).not.toContain(SECRET);
      expect(window.location.hash).toBe('');
      expect(password()).toBeInTheDocument();
      cleanup();
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(stored.join(' ')).not.toContain(SECRET);
    expect(document.cookie).not.toContain(SECRET);
  });

  it('pede `referrer` nenhum, mostra a regra e põe o foco na senha', () => {
    open();
    expect(document.querySelector('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
    expect(password()).toHaveAccessibleDescription(text.rule);
    expect(document.activeElement).toBe(password());
  });

  it('o endereço que o roteador guarda também perde o `#`', () => {
    router.asPath = `/users/reset-password#t=${SECRET}`;
    open();
    expect(router.replace).toHaveBeenCalledWith('/users/reset-password', undefined, { shallow: true, scroll: false });
    expect(JSON.stringify(router.replace.mock.calls)).not.toContain(SECRET);
  });

  it('troca a senha com o segredo do link: um pedido só no duplo clique, depois o caminho do login', async () => {
    let release: (r: Response) => void = () => {};
    fetchMock.mockImplementation(() => new Promise<Response>((resolve) => { release = resolve; }));
    open();
    fill(GOOD);
    const button = screen.getByRole('button', { name: text.save });
    send();
    send();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveTextContent(text.saving);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/password-reset\/confirm$/);
    expect(String(url)).not.toContain(SECRET);
    expect(JSON.parse(String(init?.body))).toEqual({ token: SECRET, newPassword: GOOD });
    await act(async () => release(new Response('{"success":true}', { status: 200 })));
    await focused(await heading(text.doneTitle));
    expect(screen.getByRole('button', { name: text.goToLogin })).toBeInTheDocument();
    expect(stored.join(' ')).not.toContain(SECRET);
  });

  it.each(['', '#t=', '#outra=1'])('endereço "%s" sem segredo: link inválido sem chamar a API', async (hash) => {
    open(hash);
    await focused(await heading(text.invalidTitle));
    expect(screen.getByRole('link', { name: text.askAgain })).toHaveAttribute('href', '/users/forgot-password');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('400 com o código de link inválido leva a "pedir outro link"', async () => {
    fetchMock.mockImplementation(invalidLinkAnswer);
    open();
    fill(GOOD);
    send();
    await focused(await heading(text.invalidTitle));
    expect(screen.queryByLabelText(text.newPasswordLabel)).not.toBeInTheDocument();
  });

  it('400 de senha recusada fica no campo: o link segue valendo', async () => {
    fetchMock.mockImplementationOnce(() => answer(400, { success: false, error: { fieldErrors: { newPassword: ['x'] } } }));
    fetchMock.mockImplementationOnce(() => answer(200));
    open();
    fill(GOOD);
    send();
    expect(await screen.findByRole('alert')).toHaveTextContent(pt.passwordComplexity);
    expect(screen.queryByRole('heading', { name: text.invalidTitle })).not.toBeInTheDocument();
    await focused(password());
    send();
    await heading(text.doneTitle);
  });

  it.each([
    ['Ab1', 'Ab1', pt.passwordTooShort, 'password'],
    ['semmaiuscula1', 'semmaiuscula1', pt.passwordComplexity, 'password'],
    [GOOD, 'Senha1outra', text.mismatch, 'confirmation'],
  ])('%s / %s: erro no campo com foco, sem pedido', (first, second, message, where) => {
    open();
    fill(first, second);
    screen.getByRole('button', { name: text.save }).focus();
    send();
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    const target = where === 'password' ? password() : confirmation();
    expect(target).toHaveAttribute('aria-invalid', 'true');
    expect(document.activeElement).toBe(target);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rede caída: "tentar de novo" sem perder o digitado nem o segredo', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')));
    fetchMock.mockImplementationOnce(() => answer(200));
    open();
    fill(GOOD);
    send();
    expect(await screen.findByRole('alert')).toHaveTextContent(text.network);
    expect(password().value).toBe(GOOD);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: text.retry }));
    send();
    await heading(text.doneTitle);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body)).token).toBe(SECRET);
  });

  it('429: aviso de muitas tentativas', async () => {
    fetchMock.mockImplementation(() => answer(429, { error: 'Too many' }));
    open();
    fill(GOOD);
    send();
    expect(await screen.findByRole('alert')).toHaveTextContent(text.tooMany);
    expect(password().value).toBe(GOOD);
  });

  it('outro link colado na mesma aba: sai da barra e é o que vale', async () => {
    fetchMock.mockImplementation(() => answer(200));
    open();
    act(() => {
      window.history.replaceState(null, '', '/pt/users/reset-password#t=segundo-segredo');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(window.location.hash).toBe('');
    fill(GOOD);
    send();
    await heading(text.doneTitle);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).token).toBe('segundo-segredo');
  });
});
