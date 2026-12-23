import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fiscalCertificateService } from '../fiscalCertificate.service';

/**
 * FE-INCR-NFCE PR-A1 (BAL-8, BAL-35..39): o certificado sobe por PUT multipart com EXATAMENTE `file` + `senha`; GET sem
 * certificado (404) vira `null`, outro erro sobe como veio; DELETE responde 204 sem corpo.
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
  unitId: 'u1', cnpjCertificado: '12345678000199', notBefore: '2026-01-01', notAfter: '2027-01-01',
  diasParaVencer: 31, fingerprintSha256: 'a'.repeat(64), setAt: '2026-12-01T00:00:00.000Z',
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

  it('upload: a senha não aparece na URL, no aviso nem no console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    vi.mocked(globalThis.fetch).mockResolvedValue(resp(422, { code: 'certificado_senha_invalida', message: 'Senha incorreta.' }));
    await expect(fiscalCertificateService.upload('u1', new File(['x'], 'c.pfx'), { senha: 'segredo-ficticio' })).rejects.toBeTruthy();
    vi.mocked(globalThis.fetch).mockResolvedValue(resp(200, { success: true, data: certView }));
    await fiscalCertificateService.upload('u1', new File(['x'], 'c.pfx'), { senha: 'segredo-ficticio' });
    expect(lastCall().url).not.toContain('segredo-ficticio');
    expect(JSON.stringify([vi.mocked(notify).mock.calls, ...spies.map((s) => s.mock.calls)])).not.toContain('segredo-ficticio');
    spies.forEach((s) => s.mockRestore());
  });

  it('remove: DELETE com 204 sem corpo conclui e avisa', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({ ok: true, status: 204, statusText: '', text: async () => '' } as unknown as Response);
    await expect(fiscalCertificateService.remove('u 1')).resolves.toBeUndefined();
    const { url, init } = lastCall();
    expect(url).toMatch(/\/accounting\/fiscal-certificates\/u%201$/);
    expect(init.method).toBe('DELETE');
    expect(notify).toHaveBeenCalledWith('Certificado fiscal removido.', 'success', 'Certificado fiscal');
  });

  it('remove: erro sobe com o status e sem toast (a seção o mostra)', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(resp(403, { message: 'Sem permissão.' }));
    await expect(fiscalCertificateService.remove('u1')).rejects.toMatchObject({ status: 403, message: 'Sem permissão.' });
    expect(notify).not.toHaveBeenCalled();
  });
});
