import { describe, it, expect, vi, afterEach } from 'vitest';
import { apiClient } from '../api-client';
import { SESSION_EXPIRED_EVENT } from '../sessionExpired';

/** T1 e T2 do BRIEF FIX-AUTH-CONTA-19: sem `Authorization`; "sessão expirada" em todo 401 fora das rotas de entrada. */
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));

afterEach(() => vi.unstubAllGlobals());

async function call(path: string) {
  const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }));
  vi.stubGlobal('fetch', fetchMock);
  const expired = vi.fn();
  window.addEventListener(SESSION_EXPIRED_EVENT, expired);
  await apiClient.post(path, {}, { silent: true }).catch(() => undefined);
  window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
  return { expired: expired.mock.calls.length, init: fetchMock.mock.calls[0][1] as RequestInit };
}

describe('apiClient com a sessão no cookie', () => {
  it('não lê o auth_token nem manda Authorization', async () => {
    document.cookie = 'auth_token=tok-1; path=/';
    const { init } = await call('/sales');
    expect(new Headers(init.headers).get('authorization')).toBeNull();
    expect(init.credentials).toBe('include');
    document.cookie = 'auth_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it.each(['/sales', '/auth/me', '/auth/logout', '/auth/loginx', '/users/u1'])('401 em %s: avisa', async (path) => {
    expect((await call(path)).expired).toBe(1);
  });

  it.each(['/auth/login', '/auth/register', '/auth/login/totp', 'auth/login?x=1'])('401 em %s (entrada): não avisa', async (path) => {
    expect((await call(path)).expired).toBe(0);
  });
});
