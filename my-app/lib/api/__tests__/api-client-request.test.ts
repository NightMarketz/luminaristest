import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiClient, NETWORK_ERROR_MESSAGE } from '../api-client';
import { notify } from '../../notifications/notify';

/**
 * apiClient.request — R2b (20/10): a rejeição não-2xx sempre leva `status`, corpo não-JSON não ganha `error`
 * sintético, `silent` cala o toast e a sessão vai no cookie, sem `Authorization`.
 */
vi.mock('../../notifications/notify', () => ({ notify: vi.fn() }));

function res(status: number, text: string): Response {
  return { ok: status < 400, status, statusText: 'Bad Gateway', text: async () => text } as unknown as Response;
}
function lastHeaders(): Record<string, string> {
  const calls = vi.mocked(globalThis.fetch).mock.calls;
  return (calls[calls.length - 1][1] as RequestInit).headers as Record<string, string>;
}

describe('apiClient.request', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn();
    vi.mocked(notify).mockClear();
  });

  it('não-2xx com corpo vazio: rejeita com { status } (antes: "Network request failed", sem status)', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(res(500, ''));
    await expect(apiClient.get('/x')).rejects.toMatchObject({ status: 500 });
  });

  it('não-2xx com corpo sem error/message: o corpo vem inteiro, com status', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(res(422, JSON.stringify({ details: ['a'] })));
    await expect(apiClient.post('/x', {})).rejects.toMatchObject({ details: ['a'], status: 422 });
  });

  it('não-2xx com corpo não-JSON: { status } sem error sintético; o toast usa "Erro <status>: <statusText>"', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(res(502, '<html>proxy</html>'));
    await expect(apiClient.get('/x')).rejects.toMatchObject({ status: 502 });
    expect(notify).toHaveBeenCalledWith('Erro 502: Bad Gateway', 'error', 'Erro');
  });

  // BRD F-72.2 (GAP-MAP, faixa 1 de 2026-11-10): o 2xx com corpo não-JSON voltava como dado de sucesso
  // (`{ error: 'Failed to parse server response' }`), e a tela ficava vazia ou quebrava lendo campos que não existem.
  it('BRD F-72.2 2xx com corpo não-JSON: rejeita com { status } e mostra o toast', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(res(200, 'oops'));
    await expect(apiClient.get('/x')).rejects.toMatchObject({ status: 200 });
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('BRD F-72.2 controle: 2xx com corpo vazio segue resolvendo {}', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(res(204, ''));
    await expect(apiClient.get('/x')).resolves.toEqual({});
  });

  it('silent: rejeita igual, sem toast', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(res(400, JSON.stringify({ error: 'inválido' })));
    await expect(apiClient.get('/x', { silent: true })).rejects.toMatchObject({ error: 'inválido', status: 400 });
    expect(notify).not.toHaveBeenCalled();
    await expect(apiClient.get('/x')).rejects.toMatchObject({ error: 'inválido', status: 400 });
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('silent e cookie não vão para o fetch no navegador; sem Authorization', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(res(200, '{}'));
    await apiClient.get('/x', { silent: true, cookie: 'lumi_session=x' });
    const init = vi.mocked(globalThis.fetch).mock.calls[0][1] as RequestInit & { silent?: unknown; cookie?: unknown };
    expect(init.silent).toBeUndefined();
    expect(init.cookie).toBeUndefined();
    expect(lastHeaders().cookie).toBeUndefined();
    expect(lastHeaders().Authorization).toBeUndefined();
    expect(lastHeaders()['x-user-timezone']).toBeTruthy();
  });

  it('falha de rede: Error com a mensagem de rede do cliente, sem status (BRD F-72.1)', async () => {
    vi.mocked(globalThis.fetch).mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(apiClient.get('/x')).rejects.toEqual(new Error(NETWORK_ERROR_MESSAGE));
  });
});
