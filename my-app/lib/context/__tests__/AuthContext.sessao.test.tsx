import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const h = vi.hoisted(() => ({ token: undefined as string | undefined, deleteCookie: vi.fn() }));
vi.mock('next/router', () => {
  const router = { push: vi.fn(), replace: vi.fn(), events: { on: vi.fn(), off: vi.fn() }, locale: 'pt', asPath: '/' };
  return { useRouter: () => router };
});
vi.mock('cookies-next', () => ({ getCookie: () => h.token, deleteCookie: h.deleteCookie }));

import { AuthProvider, useAuth } from '../AuthContext';

function Probe() {
  const { user, isLoading } = useAuth();
  return <span>{isLoading ? 'carregando' : user ? `dentro:${user.username}` : 'fora'}</span>;
}
const mount = () => render(<AuthProvider><Probe /></AuthProvider>);
const respond = (status: number, body: unknown) => {
  const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('AuthContext — checagem inicial da sessão', () => {
  beforeEach(() => { h.token = 'a.b.c'; });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); h.deleteCookie.mockClear(); });

  it('sem cookie que o script enxergue pergunta do mesmo jeito: a sessão é httpOnly', async () => {
    h.token = undefined;
    const fetchMock = respond(200, { data: { id: '1', username: 'ana', email: 'a@x', role: 'ADMIN' } });
    mount();
    await waitFor(() => expect(screen.getByText('dentro:ana')).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sessão aceita entra com o usuário, com o cookie do navegador e sem Bearer', async () => {
    const fetchMock = respond(200, { data: { id: '1', username: 'ana', email: 'a@x', role: 'ADMIN' } });
    mount();
    expect(screen.getByText('carregando')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('dentro:ana')).toBeTruthy());
    const init = fetchMock.mock.calls[0][1];
    expect(init?.credentials).toBe('include');
    expect(new Headers(init?.headers).has('authorization')).toBe(false);
  });

  it('401 fica fora e não apaga cookie: quem limpa é o servidor', async () => {
    respond(401, {});
    mount();
    await waitFor(() => expect(screen.getByText('fora')).toBeTruthy());
    expect(h.deleteCookie).not.toHaveBeenCalled();
  });

  it('500 fica fora e mantém o cookie', async () => {
    respond(500, {});
    mount();
    await waitFor(() => expect(screen.getByText('fora')).toBeTruthy());
    expect(h.deleteCookie).not.toHaveBeenCalled();
  });

  it('falha de rede fica fora', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('rede'); }));
    mount();
    await waitFor(() => expect(screen.getByText('fora')).toBeTruthy());
  });
});
