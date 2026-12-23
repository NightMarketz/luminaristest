import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent, waitFor } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const TOKEN = 'header.payload.signature';

vi.mock('next/router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), events: { on: vi.fn(), off: vi.fn() }, locale: 'pt', asPath: '/' }),
}));
vi.mock('cookies-next', () => ({ getCookie: () => TOKEN, deleteCookie: vi.fn() }));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));

import { AuthProvider, useAuth } from '../AuthContext';
// Pelo caminho de uma tela: service → apiClient (o lint gate barra importar o apiClient fora de lib/services).
import { AuthService } from '../../services/auth.service';
import { LocationService } from '../../services/location.service';

/**
 * Lacuna L-20261223-060535-0d08 (BRIEF FIX-AUTH-CONTA-19, PR-2): com a API em outra origem (dev 3000→3001), o navegador
 * só aceita o `Set-Cookie` e só manda o cookie com `credentials: 'include'`. Sem isso, o login não grava o
 * `lumi_session` e o logout não o apaga, e um cookie de outra conta, que vale mais que o `auth_token`, fica para trás.
 */
const ME = { data: { id: 'u1', username: 'ana', email: 'a@x.com', name: 'Ana', role: 'USER', locale: 'pt', currency: 'BRL' } };

function LogoutButton() {
  const { logout, user } = useAuth();
  return <button onClick={() => logout()}>{user ? 'sair' : '...'}</button>;
}

function stubFetch() {
  const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify(ME), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  return (path: string) => {
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes(path));
    return call?.[1] as RequestInit | undefined;
  };
}

describe('o núcleo da sessão manda e aceita o cookie em outra origem', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('login (apiClient): credentials include', async () => {
    const initOf = stubFetch();
    await AuthService.login({ username: 'ana', password: 'x' } as never);
    expect(initOf('/auth/login')?.credentials).toBe('include');
  });

  it('/auth/me e logout: credentials include, com o Authorization de hoje', async () => {
    const initOf = stubFetch();
    render(<AuthProvider><LogoutButton /></AuthProvider>);
    await screen.findByText('sair');
    await act(async () => {
      fireEvent.click(screen.getByText('sair'));
    });
    await waitFor(() => expect(initOf('/auth/logout')).toBeDefined());

    for (const path of ['/auth/me', '/auth/logout']) {
      expect(initOf(path)?.credentials).toBe('include');
      expect(new Headers(initOf(path)?.headers).get('authorization')).toBe(`Bearer ${TOKEN}`);
    }
  });

  it('o provedor de CEP, de outro domínio, não recebe credencial', async () => {
    const initOf = stubFetch();
    await LocationService.fetchCepData('01001000').catch(() => undefined);
    expect(initOf('viacep.com.br')).toBeDefined();
    expect(initOf('viacep.com.br')?.credentials).toBeUndefined();
  });
});
