import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import pt from '../../public/locales/pt/common.json';
import en from '../../public/locales/en/common.json';

(globalThis as unknown as { React: typeof React }).React = React;

/** BE-INCR-RECUPERAR-SENHA, itens 26 e 30: a página de pedir o link. O `fetch` é o único dublê de rede. */
vi.mock('next-i18next', async () => {
  const words = (await import('../../public/locales/pt/common.json')).default;
  const t = (key: string) => key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], words) ?? key;
  return { useTranslation: () => ({ t }) };
});
vi.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: vi.fn() }));
vi.mock('next/router', () => ({ useRouter: () => ({ pathname: '/users/forgot-password', isReady: true, asPath: '/' }) }));
vi.mock('../../components/layout/AuthSplitLayout', () => ({
  AuthSplitLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import ForgotPasswordPage from '../../pages/users/forgot-password';

const text = pt.passwordRecovery;
const fetchMock = vi.fn<typeof fetch>();
const answer = (status: number, body: object = { success: true }) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const field = () => screen.getByLabelText(pt.usernameOrEmailPlaceholder) as HTMLInputElement;
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const send = () => fireEvent.submit(field().closest('form') as HTMLFormElement);

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('pedir o link de troca de senha', () => {
  it('carregar não chama a API e o foco nasce no campo', () => {
    render(<ForgotPasswordPage />);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field());
  });

  it.each(['alguem@exemplo.test', 'conta_que_nao_existe'])('%s: o texto depois do envio é um só', async (typed) => {
    fetchMock.mockImplementation(() => answer(200));
    render(<ForgotPasswordPage />);
    type(`  ${typed}  `);
    send();
    await screen.findByText(text.sentMessage);
    expect(screen.getByText(text.sentHelp)).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: text.sentTitle }));
    expect(screen.getByRole('link', { name: text.backToLogin })).toHaveAttribute('href', '/users/login');
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/password-reset\/request$/);
    expect(JSON.parse(String(init?.body))).toEqual({ loginId: typed });
  });

  it('envio em voo: botão desligado, foco mantido e um pedido só', async () => {
    let release: (r: Response) => void = () => {};
    fetchMock.mockImplementation(() => new Promise<Response>((resolve) => { release = resolve; }));
    render(<ForgotPasswordPage />);
    type('alguem');
    const button = screen.getByRole('button', { name: text.send });
    button.focus();
    send();
    send();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveTextContent(text.sending);
    expect(document.activeElement).toBe(button);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    release(new Response('{"success":true}', { status: 200 }));
    await screen.findByText(text.sentMessage);
  });

  it('campo vazio: erro no campo, foco nele e nada vai ao servidor', () => {
    render(<ForgotPasswordPage />);
    type('   ');
    screen.getByRole('button', { name: text.send }).focus();
    send();
    expect(screen.getByRole('alert')).toHaveTextContent(text.loginIdRequired);
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(document.activeElement).toBe(field());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rede caída: "tentar de novo" sem perder o digitado', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')));
    fetchMock.mockImplementationOnce(() => answer(200));
    render(<ForgotPasswordPage />);
    type('alguem');
    send();
    expect(await screen.findByRole('alert')).toHaveTextContent(text.network);
    expect(field().value).toBe('alguem');
    const retry = screen.getByRole('button', { name: text.retry });
    expect(document.activeElement).toBe(retry);
    send();
    await screen.findByText(text.sentMessage);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    [429, text.tooMany],
    [500, text.failed],
  ])('resposta %i: aviso próprio e o digitado fica', async (status, message) => {
    fetchMock.mockImplementation(() => answer(status, { error: 'texto cru do servidor' }));
    render(<ForgotPasswordPage />);
    type('alguem');
    send();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByText('texto cru do servidor')).not.toBeInTheDocument();
    expect(field().value).toBe('alguem');
  });

  it('400 do servidor vira erro do campo', async () => {
    fetchMock.mockImplementation(() => answer(400, { success: false, error: { fieldErrors: { loginId: ['x'] } } }));
    render(<ForgotPasswordPage />);
    type('alguem');
    send();
    expect(await screen.findByRole('alert')).toHaveTextContent(text.loginIdInvalid);
    expect(document.activeElement).toBe(field());
  });

  it('pt e en têm as mesmas chaves, sem texto vazio; o aviso "em breve" saiu dos dois', () => {
    expect(Object.keys(en.passwordRecovery).sort()).toEqual(Object.keys(pt.passwordRecovery).sort());
    for (const words of [pt, en]) {
      expect(Object.values(words.passwordRecovery).every((value) => value.trim().length > 0)).toBe(true);
      expect(words).not.toHaveProperty('forgotPasswordSoon');
    }
  });
});
