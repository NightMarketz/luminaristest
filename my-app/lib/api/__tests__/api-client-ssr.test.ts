// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest';
import { apiClient } from '../api-client';
import { DynamicTableService } from '../../services/dynamic-table.service';

/**
 * apiClient no servidor (getServerSideProps): o cabeçalho `Cookie` do pedido vai inteiro, sem extrair token, para a base
 * interna; e não vai `x-user-timezone` (o fuso do Node não é o do usuário).
 */
afterEach(() => vi.unstubAllEnvs());

describe('apiClient em SSR', () => {
  it('Cookie repassado para a base interna, sem Authorization e sem x-user-timezone', async () => {
    expect(typeof window).toBe('undefined');
    vi.stubEnv('API_INTERNAL_BASE_URL', 'http://server:3001/api');
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '/api');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true, status: 200, statusText: 'OK', text: async () => JSON.stringify({ success: true, data: [{ id: 't1' }] }),
    } as unknown as Response);

    await expect(DynamicTableService.getTablesSsr({ cookie: 'auth_token=tok; a=b' }))
      .resolves.toEqual({ success: true, data: [{ id: 't1' }] });

    const [url, init] = vi.mocked(globalThis.fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://server:3001/api/dynamic-tables');
    const headers = new Headers(init.headers);
    expect(headers.get('authorization')).toBeNull();
    expect(headers.get('cookie')).toBe('auth_token=tok; a=b');
    expect(headers.get('x-user-timezone')).toBeNull();
  });

  it('401 rejeita com o status (a página redireciona ao login)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false, status: 401, statusText: 'Unauthorized', text: async () => '',
    } as unknown as Response);
    await expect(apiClient.get('/dynamic-tables', { silent: true })).rejects.toMatchObject({ status: 401 });
  });
});
