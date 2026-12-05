import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fiscalCertificateService } from '../fiscalCertificate.service';
import { nfceCscService } from '../nfceCsc.service';

/**
 * FE-INCR-NFCE PR-A (BAL-8/9): o certificado sobe por PUT multipart com EXATAMENTE `file` + `senha` (o BRIEF diz
 * POST; a rota do servidor é PUT — vale a rota); GET sem certificado (404) vira `null`, outro erro sobe como veio; o
 * CSC vai por PUT JSON e a view devolvida não carrega o CSC.
 */
vi.mock('cookies-next', () => ({ getCookie: () => 'tok-1' }));
vi.mock('../../notifications/notify', () => ({ notify: vi.fn() }));
import { notify } from '../../notifications/notify';

function resp(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    text: async () => text,
    json: async () => JSON.parse(text),
  } as unknown as Response;
}
function lastCall(): { url: string; init: RequestInit } {
  const calls = vi.mocked(globalThis.fetch).mock.calls;
  const [url, init] = calls[calls.length - 1] as [string, RequestInit];
  return { url, init };
}

const certView = {
  unitId: 'u1', cnpjCertificado: '12345678000199', notBefore: '2026-01-01T00:00:00.000Z', notAfter: '2027-01-01T00:00:00.000Z',
  diasParaVencer: 31, fingerprintSha256: 'ab', setAt: '2026-12-01T00:00:00.000Z',
};

describe('fiscalCertificateService (BAL-8)', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn();
    vi.mocked(notify).mockClear();
  });

  it('get: GET /accounting/fiscal-certificates/:unitId devolve a view', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(resp(200, { success: true, data: certView }));
    expect(await fiscalCertificateService.get('u 1')).toEqual(certView);
    const { url, init } = lastCall();
    expect(url).toMatch(/\/accounting\/fiscal-certificates\/u%201$/);
    expect(init.method).toBe('GET');
  });

  it('get: 404 (unidade sem certificado) vira null', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(resp(404, { error: 'Esta unidade não tem certificado fiscal.' }));
    expect(await fiscalCertificateService.get('u1')).toBeNull();
    // estado normal ("ainda sem certificado"): nenhum toast de erro
    expect(vi.mocked(notify).mock.calls).toEqual([]);
  });

  it('get: erro que não é 404 sobe como veio', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(resp(500, { error: 'falhou' }));
    await expect(fiscalCertificateService.get('u1')).rejects.toMatchObject({ status: 500, error: 'falhou' });
  });

  it('upload: PUT multipart com file + senha, sem Content-Type manual e com Authorization', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(resp(200, { success: true, data: certView }));
    const file = new File(['pfx-bytes'], 'cert.pfx');
    expect(await fiscalCertificateService.upload('u1', file, { senha: 'segredo' })).toEqual(certView);
    const { url, init } = lastCall();
    expect(url).toMatch(/\/accounting\/fiscal-certificates\/u1$/);
    expect(init.method).toBe('PUT');
    const form = init.body as FormData;
    expect([...form.keys()].sort()).toEqual(['file', 'senha']);
    expect(form.get('senha')).toBe('segredo');
    expect((form.get('file') as File).name).toBe('cert.pfx');
    const headers = init.headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer tok-1');
    expect(Object.keys(headers).map((k) => k.toLowerCase())).not.toContain('content-type');
  });

  it('upload: erro do servidor sobe com a mensagem original', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(resp(400, { error: 'Senha do certificado incorreta.' }));
    await expect(fiscalCertificateService.upload('u1', new File(['x'], 'c.pfx'), { senha: 'x' })).rejects.toMatchObject({
      status: 400,
      error: 'Senha do certificado incorreta.',
    });
  });
});

describe('nfceCscService (BAL-9)', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  it('list: GET /accounting/nfce-cscs/:unitId', async () => {
    const rows = [{ unitId: 'u1', ambiente: 'homologacao', cscId: '1', createdAt: '2026-12-01T00:00:00.000Z' }];
    vi.mocked(globalThis.fetch).mockResolvedValue(resp(200, { success: true, data: rows }));
    expect(await nfceCscService.list('u1')).toEqual(rows);
    const { url, init } = lastCall();
    expect(url).toMatch(/\/accounting\/nfce-cscs\/u1$/);
    expect(init.method).toBe('GET');
  });

  it('put: PUT JSON com { ambiente, cscId, csc } exato; a view devolvida não traz o CSC', async () => {
    const saved = { unitId: 'u1', ambiente: 'producao', cscId: '2', createdAt: '2026-12-01T00:00:00.000Z' };
    vi.mocked(globalThis.fetch).mockResolvedValue(resp(200, { success: true, data: saved }));
    const out = await nfceCscService.put('u1', { ambiente: 'producao', cscId: '2', csc: 'A'.repeat(36) });
    const { url, init } = lastCall();
    expect(url).toMatch(/\/accounting\/nfce-cscs\/u1$/);
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toEqual({ ambiente: 'producao', cscId: '2', csc: 'A'.repeat(36) });
    expect(out).toEqual(saved);
    expect(Object.keys(out)).not.toContain('csc');
  });
});
