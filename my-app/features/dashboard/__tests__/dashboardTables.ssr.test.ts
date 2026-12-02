import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { GetServerSidePropsContext } from 'next';

/**
 * Carregador de servidor do painel (BRIEF FE-VIEW-VIA-HOOK §5.4, item F1-4): um caso por desfecho, mais o erro
 * sem `status`, que continua sendo relançado.
 */

const svc = vi.hoisted(() => ({ getTablesSsr: vi.fn() }));
vi.mock('../../../lib/services/dynamic-table.service', () => ({ DynamicTableService: svc }));

import { loadDashboardTables } from '../ssr/dashboardTables.ssr';

type Req = GetServerSidePropsContext['req'];
const req = (cookie?: string) => ({ headers: cookie === undefined ? {} : { cookie } }) as unknown as Req;

let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  svc.getTablesSsr.mockReset();
});

describe('loadDashboardTables', () => {
  it('no-token: sem cabeçalho de cookie não chama o serviço', async () => {
    await expect(loadDashboardTables(req())).resolves.toEqual({ kind: 'no-token' });
    expect(svc.getTablesSsr).not.toHaveBeenCalled();
  });

  it('no-token: auth_token vazio ou só com aspas conta como ausente', async () => {
    await expect(loadDashboardTables(req('lang=pt; auth_token='))).resolves.toEqual({ kind: 'no-token' });
    await expect(loadDashboardTables(req('auth_token=%22%22'))).resolves.toEqual({ kind: 'no-token' });
    expect(svc.getTablesSsr).not.toHaveBeenCalled();
  });

  it('unauthorized: 401 e 403 do serviço', async () => {
    svc.getTablesSsr.mockRejectedValueOnce({ status: 401 });
    await expect(loadDashboardTables(req('auth_token=abc'))).resolves.toEqual({ kind: 'unauthorized' });
    svc.getTablesSsr.mockRejectedValueOnce({ status: 403 });
    await expect(loadDashboardTables(req('auth_token=abc'))).resolves.toEqual({ kind: 'unauthorized' });
  });

  it('error: outro status >= 400 volta com o status', async () => {
    svc.getTablesSsr.mockRejectedValueOnce({ status: 500 });
    await expect(loadDashboardTables(req('auth_token=abc'))).resolves.toEqual({ kind: 'error', status: 500 });
    svc.getTablesSsr.mockRejectedValueOnce({ status: 404 });
    await expect(loadDashboardTables(req('auth_token=abc'))).resolves.toEqual({ kind: 'error', status: 404 });
  });

  it('empty: lista vazia ou resposta sem `data`', async () => {
    svc.getTablesSsr.mockResolvedValueOnce({ data: [] });
    await expect(loadDashboardTables(req('auth_token=abc'))).resolves.toEqual({ kind: 'empty' });
    svc.getTablesSsr.mockResolvedValueOnce({});
    await expect(loadDashboardTables(req('auth_token=abc'))).resolves.toEqual({ kind: 'empty' });
  });

  it('ok: devolve as tabelas e repassa ao serviço o token recortado e o cookie inteiro', async () => {
    const tables = [{ id: 't1' }, { id: 't2' }];
    svc.getTablesSsr.mockResolvedValueOnce({ data: tables });
    const cookie = 'lang=pt; auth_token=%22tok%2E123%22; outro=1';

    await expect(loadDashboardTables(req(cookie))).resolves.toEqual({ kind: 'ok', tables });
    expect(svc.getTablesSsr).toHaveBeenCalledWith({ token: 'tok.123', cookie });
  });

  it('erro sem `status` numérico é relançado (rede fora do ar)', async () => {
    const rede = new Error('ECONNREFUSED');
    svc.getTablesSsr.mockRejectedValueOnce(rede);
    await expect(loadDashboardTables(req('auth_token=abc'))).rejects.toBe(rede);
  });

  it('os logs do carregador mantêm o texto e não levam o token', async () => {
    svc.getTablesSsr.mockResolvedValueOnce({ data: [{ id: 't1' }] });
    await loadDashboardTables(req('auth_token=segredo-123'));

    expect(log.mock.calls.map((c: unknown[]) => c[0])).toEqual([
      '[Dashboard SSR] Checking auth status...',
      '[Dashboard SSR] Validating token...',
      '[Dashboard SSR] API response status:',
      '[Dashboard SSR] Found tables count:',
    ]);
    expect(JSON.stringify(log.mock.calls)).not.toContain('segredo-123');
  });
});
