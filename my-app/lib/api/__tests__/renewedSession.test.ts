import { describe, it, expect, vi, afterEach } from 'vitest';

const cookies = vi.hoisted(() => ({ setCookie: vi.fn() }));
vi.mock('cookies-next', () => ({ setCookie: cookies.setCookie }));

import { storeRenewedSession } from '../renewedSession';

afterEach(() => vi.clearAllMocks());

describe('storeRenewedSession — a sessão nova de quem trocou a própria senha', () => {
  it('guarda o token novo no cookie de sessão até o prazo do token (o mesmo da sessão antiga)', () => {
    const now = Date.parse('2026-12-19T12:00:00Z');
    storeRenewedSession({ token: 'a.b.c', expiresAt: '2026-12-22T12:00:00Z' }, now);
    expect(cookies.setCookie).toHaveBeenCalledTimes(1);
    expect(cookies.setCookie).toHaveBeenCalledWith(
      'auth_token',
      'a.b.c',
      expect.objectContaining({ maxAge: 3 * 24 * 60 * 60, path: '/', sameSite: 'strict' }),
    );
  });

  it('prazo vencido ou inválido: não grava cookie (a sessão cai pelo fluxo normal de sessão expirada)', () => {
    const now = Date.parse('2026-12-19T12:00:00Z');
    storeRenewedSession({ token: 'a.b.c', expiresAt: '2026-12-19T11:00:00Z' }, now);
    storeRenewedSession({ token: 'a.b.c', expiresAt: 'não é data' }, now);
    expect(cookies.setCookie).not.toHaveBeenCalled();
  });
});
