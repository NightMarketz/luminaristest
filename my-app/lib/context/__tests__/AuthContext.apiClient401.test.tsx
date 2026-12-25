import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act, waitFor } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const TOKEN = 'header.payload.signature';
const deleteCookie = vi.fn();

vi.mock('next/router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), events: { on: vi.fn(), off: vi.fn() }, locale: 'pt', asPath: '/' }),
}));
vi.mock('cookies-next', () => ({
  getCookie: () => TOKEN,
  deleteCookie: (...args: unknown[]) => deleteCookie(...args),
}));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));

import { AuthProvider, useAuth } from '../AuthContext';
// Pelo caminho de uma tela: service → apiClient (o lint gate barra importar o apiClient fora de lib/services).
import { SetupService } from '../../services/setup.service';

function Status() {
  const { isAuthenticated } = useAuth();
  return <span>{isAuthenticated ? 'logado' : 'deslogado'}</span>;
}

const ME = { data: { id: 'u1', username: 'ana', email: 'a@x.com', name: 'Ana', role: 'USER', locale: 'pt', currency: 'BRL' } };

/**
 * FIX-FE-DASHBOARD — ACHADOS-2026-10-19 §3.5 item 4: sem interceptor de 401. Com o token expirado, toda chamada do
 * `apiClient` volta 401 e só vira toast genérico; a sessão só cai quando o usuário navega (o `/auth/me` do
 * `routeChangeComplete` é o único ponto que trata 401). Não há rota de refresh no servidor.
 * Esperado: um 401 numa chamada autenticada do `apiClient` encerra a sessão na hora, como o 401 do `/auth/me`
 * (usuário nulo → o `withAuth` manda para o login). Desde o FIX-AUTH-CONTA-19 a tela confirma uma vez no `/auth/me` e
 * não apaga cookie: quem limpa é o servidor.
 */
describe('AuthContext × apiClient — 401 encerra a sessão sem esperar navegação', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    deleteCookie.mockReset();
  });

  it('401 numa chamada do apiClient (via SetupService) → isAuthenticated false, depois de o /auth/me confirmar', async () => {
    let expired = false;
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url).endsWith('/auth/me') && !expired) return new Response(JSON.stringify(ME), { status: 200 });
      expired = true;
      return new Response(JSON.stringify({ message: 'Token expirado' }), { status: 401, statusText: 'Unauthorized' });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AuthProvider><Status /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('logado')).toBeTruthy());

    await act(async () => {
      await SetupService.getPresets().catch(() => undefined);
    });

    await waitFor(() => expect(screen.getByText('deslogado')).toBeTruthy());
  });
});

/** L-20261223-225245-8af6: a confirmação só encerra a sessão com 401; 5xx não diz nada sobre ela. */
describe('AuthContext — confirmação da sessão com o /auth/me em 5xx', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.each([500, 503])('401 numa chamada e /auth/me %i: continua logado', async (status) => {
    let expired = false;
    let confirmacoes = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: RequestInfo | URL) => {
      if (String(url).endsWith('/auth/me')) {
        if (!expired) return new Response(JSON.stringify(ME), { status: 200 });
        confirmacoes += 1;
        return new Response('{}', { status });
      }
      expired = true;
      return new Response(JSON.stringify({ message: 'Token expirado' }), { status: 401, statusText: 'Unauthorized' });
    }));

    render(<AuthProvider><Status /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('logado')).toBeTruthy());
    await act(async () => { await SetupService.getPresets().catch(() => undefined); });
    await waitFor(() => expect(confirmacoes).toBe(1));
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });

    expect(screen.getByText('logado')).toBeTruthy();
  });
});
