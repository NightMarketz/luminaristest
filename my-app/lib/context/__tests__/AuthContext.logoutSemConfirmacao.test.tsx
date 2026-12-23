import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const push = vi.fn();
const notify = vi.fn();
vi.mock('next/router', () => ({
  useRouter: () => ({ push, replace: vi.fn(), events: { on: vi.fn(), off: vi.fn() }, locale: 'pt', asPath: '/' }),
}));
vi.mock('cookies-next', () => ({ deleteCookie: vi.fn() }));
vi.mock('@/lib/notifications/notify', () => ({ notify: (...a: unknown[]) => notify(...a) }));

import { AuthProvider, useAuth } from '../AuthContext';

/**
 * L-20261223-063324-8577: com o cookie `httpOnly`, só o servidor encerra a sessão. Se ele não confirma, a tela não pode
 * parecer que saiu: em computador compartilhado, a sessão ficaria aberta atrás da tela de login.
 */
const ME = { data: { id: 'u1', username: 'ana', email: 'a@x.com', name: 'Ana', role: 'USER', locale: 'pt', currency: 'BRL' } };

function Tela() {
  const { isAuthenticated, isLoading, logout } = useAuth();
  return <button onClick={() => logout()}>{isLoading ? '...' : isAuthenticated ? 'logado' : 'deslogado'}</button>;
}

/** `meDepois`: o que o `/auth/me` responde depois do clique em sair (antes dele, a sessão está aberta). */
async function sairCom(respostaDoLogout: () => Promise<Response>, meDepois = 200) {
  let clicou = false;
  vi.stubGlobal('fetch', vi.fn(async (url: RequestInfo | URL) => {
    if (String(url).endsWith('/auth/logout')) {
      clicou = true;
      return respostaDoLogout();
    }
    return new Response(JSON.stringify(ME), { status: clicou ? meDepois : 200 });
  }));
  render(<AuthProvider><Tela /></AuthProvider>);
  await waitFor(() => expect(screen.getByText('logado')).toBeTruthy());
  fireEvent.click(screen.getByText('logado'));
}

describe('AuthContext — sair sem a confirmação do servidor', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it.each([
    ['servidor fora do ar', async () => { throw new TypeError('Failed to fetch'); }],
    ['servidor sem responder a tempo', async () => { throw new DOMException('timeout', 'TimeoutError'); }],
    ['erro 500', async () => new Response('{}', { status: 500 })],
    ['origem recusada (403)', async () => new Response('{}', { status: 403 })],
    ['banco falhando (503)', async () => new Response('{}', { status: 503 }), 503],
    ['401 com a sessão ainda aberta', async () => new Response('{}', { status: 401 })],
    ['401 sem o servidor confirmar', async () => new Response('{}', { status: 401 }), 503],
  ] as Array<[string, () => Promise<Response>, number?]>)('%s: avisa, continua logado e não vai ao login', async (_caso, resposta, meDepois) => {
    await sairCom(resposta, meDepois);
    await waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    expect(notify.mock.calls[0][1]).toBe('error');
    expect(String(notify.mock.calls[0][0])).toMatch(/continua aberta/i);
    expect(screen.getByText('logado')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it.each([200, 401])('resposta %s: a sessão acabou, vai ao login sem aviso', async (status) => {
    await sairCom(async () => new Response('{}', { status }), 401);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/users/login'));
    expect(screen.getByText('deslogado')).toBeTruthy();
    expect(notify).not.toHaveBeenCalled();
  });

  it('depois da falha, tentar de novo com o servidor no ar sai', async () => {
    let falhas = 1;
    await sairCom(async () => {
      if (falhas-- > 0) throw new TypeError('Failed to fetch');
      return new Response('{}', { status: 200 });
    });
    await waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText('logado'));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/users/login'));
  });
});
