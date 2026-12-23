import { describe, it, expect, vi, afterEach } from 'vitest';
import { apiFetch, apiBaseUrl } from '../session-fetch';

/** O ponto de saída com sessão em cookie (BE-INCR-FIX-AUTH-CONTA-19, item 8). */
function lastCall(): { url: string; init: RequestInit } {
  const [url, init] = vi.mocked(globalThis.fetch).mock.calls.at(-1) as [string, RequestInit];
  return { url, init };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('apiFetch no navegador', () => {
  it('resolve a base, manda o cookie e nunca põe Authorization, mesmo com auth_token no navegador', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null)));
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '/api');
    document.cookie = 'auth_token=tok-1; path=/';
    const body = new FormData();

    await apiFetch('/documents/upload', { method: 'POST', body });

    const { url, init } = lastCall();
    expect(url).toBe('/api/documents/upload');
    expect(init).toEqual({ method: 'POST', body, credentials: 'include' });
    document.cookie = 'auth_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('sem a variável, vale o padrão de desenvolvimento; `cookie` é ignorado (o navegador manda o dele)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null)));
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '');
    await apiFetch('/auth/me', { cookie: 'lumi_session=x' });
    expect(apiBaseUrl()).toBe('http://localhost:3001/api');
    expect(lastCall()).toEqual({ url: 'http://localhost:3001/api/auth/me', init: { credentials: 'include' } });
  });
});

describe('apiFetch no servidor do Next', () => {
  const onServer = () => {
    vi.stubGlobal('window', undefined);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null)));
  };

  it('usa a base interna e repassa o cabeçalho Cookie', async () => {
    onServer();
    vi.stubEnv('API_INTERNAL_BASE_URL', 'http://server:3001/api');
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '/api');
    await apiFetch('/dynamic-tables', { cookie: 'lumi_session=x', headers: { 'x-a': '1' } });

    const { url, init } = lastCall();
    expect(url).toBe('http://server:3001/api/dynamic-tables');
    const headers = new Headers(init.headers);
    expect(headers.get('cookie')).toBe('lumi_session=x');
    expect(headers.get('x-a')).toBe('1');
    expect(headers.get('authorization')).toBeNull();
  });

  it('sem a interna, a pública absoluta serve', async () => {
    onServer();
    vi.stubEnv('API_INTERNAL_BASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.exemplo/api');
    await apiFetch('/auth/me');
    expect(lastCall().url).toBe('https://api.exemplo/api/auth/me');
  });

  it('sem a interna e com a pública relativa, falha dizendo o nome da variável', async () => {
    onServer();
    vi.stubEnv('API_INTERNAL_BASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '/api');
    await expect(apiFetch('/auth/me')).rejects.toThrow(/API_INTERNAL_BASE_URL/);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
