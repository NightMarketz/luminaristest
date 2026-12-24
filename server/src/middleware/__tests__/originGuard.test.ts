/**
 * A guarda de origem não lê banco (BE-INCR-FIX-AUTH-CONTA-19, requisito não funcional): pelo `authMiddleware`, o pedido
 * autenticado por cookie faz a mesma única leitura de sessão que o por `Authorization`, aceito ou recusado.
 */
import type { Request, Response } from 'express';
import { authMiddleware } from '../auth';
import { CsrfErrorSchema } from '../originGuard';
import { signToken } from '@test/helpers/auth';

const mockGetAuthState = jest.fn(async () => ({ tokenVersion: 0, createdAt: new Date(), updatedAt: new Date(), membership: null }));
jest.mock('@/lib/factory', () => ({
  getFactory: () => ({ getUserService: () => ({ getAuthState: mockGetAuthState }) }),
}));

const token = () => signToken({ id: 'u-1', username: 'ana' });

async function run(headers: Record<string, string>, method = 'POST') {
  const req = { path: '/api/accounting/post', method, headers } as unknown as Request;
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis(), cookie: jest.fn(), clearCookie: jest.fn() };
  const next = jest.fn();
  await authMiddleware(req, res as unknown as Response, next);
  return { res, next };
}

describe('guarda de origem × leituras de banco', () => {
  beforeEach(() => mockGetAuthState.mockClear());

  it.each([
    ['cookie com o Origin da tela', () => ({ cookie: `lumi_session=${token()}`, origin: 'http://localhost:3000' }), true],
    ['cookie com Origin alheio', () => ({ cookie: `lumi_session=${token()}`, origin: 'https://vizinho.exemplo' }), false],
    ['Authorization', () => ({ authorization: `Bearer ${token()}` }), true],
  ])('%s: uma leitura de sessão', async (_nome, headers, passa) => {
    const saved = process.env.ALLOWED_ORIGIN;
    process.env.ALLOWED_ORIGIN = 'http://localhost:3000';
    try {
      const { res, next } = await run(headers());
      expect(mockGetAuthState).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledTimes(passa ? 1 : 0);
      if (!passa) expect(CsrfErrorSchema.parse(res.json.mock.calls[0][0]).code).toBe('CSRF_ORIGIN_MISMATCH');
    } finally {
      if (saved === undefined) delete process.env.ALLOWED_ORIGIN;
      else process.env.ALLOWED_ORIGIN = saved;
    }
  });

  it('a leitura que falha no banco responde 503 sem apagar o cookie; token recusado apaga', async () => {
    mockGetAuthState.mockRejectedValueOnce(new Error('db fora'));
    const falha = await run({ cookie: `lumi_session=${token()}` }, 'GET');
    expect(falha.res.status).toHaveBeenCalledWith(503);
    expect(falha.next).not.toHaveBeenCalled();
    expect(falha.res.clearCookie).not.toHaveBeenCalled();

    const ruim = await run({ cookie: 'lumi_session=lixo' }, 'GET');
    expect(ruim.res.status).toHaveBeenCalledWith(401);
    expect(ruim.res.clearCookie).toHaveBeenCalledTimes(1);
  });
});
