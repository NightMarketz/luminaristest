import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CrmService } from '../crm.service';
import { dataExchangeService } from '../dataExchange.service';
import { DocumentService } from '../document.service';
import { nfeService } from '../nfe.service';
import { accountingService } from '../accounting.service';
import { packageAcceptancesService } from '../packageAcceptances.service';

/**
 * Pontos avulsos (envio multipart e download, T9 a T11 do BRIEF FIX-AUTH-CONTA-19): todos vão com o cookie da sessão e
 * sem `Authorization`, também para quem ainda tem o `auth_token` no navegador — o servidor o adota.
 */
vi.mock('../../notifications/notify', () => ({ notify: vi.fn() }));

const file = new File(['x'], 'x.csv');
const form = () => new FormData();

const POINTS: Array<[string, string, string, () => Promise<unknown>]> = [
  ['anexo do CRM, envio', 'POST', '/crm/attachments', () => CrmService.uploadAttachment('lead', 'l1', file)],
  ['anexo do CRM, download', 'GET', '/crm/attachments/a1/download', () => CrmService.downloadAttachment('a1', 'a.pdf')],
  ['importação contábil', 'POST', '/accounting/data-exchange/imports', () => dataExchangeService.importFile('IMPORT_JOURNAL_ENTRIES', 'u1', file)],
  ['exportação contábil', 'GET', '/accounting/data-exchange/jobs/j1/download?unitId=u1', () => dataExchangeService.downloadArtifact('j1', 'u1', 'e.csv')],
  ['documento, envio', 'POST', '/documents/upload', () => DocumentService.uploadDocument(form())],
  ['documento, contagem de tokens', 'POST', '/documents/token-cost', () => DocumentService.getTokenCost(form())],
  ['NF-e, prévia', 'POST', '/nfe/preview', () => nfeService.previewNfe({ unitId: 'u1' } as never, file)],
  ['extrato bancário', 'POST', '/accounting/reconciliation/statements', () => accountingService.importBankStatement({ unitId: 'u1', glAccountId: 'g', periodStart: '2026-09-01', periodEnd: '2026-09-30' }, file)],
  ['anexo contábil, download', 'GET', '/accounting/attachments/a1?unitId=u1', () => accountingService.downloadDocumentAttachment('a1', 'u1', 'a.pdf')],
  ['recibo de pacote', 'GET', '/package-acceptances/s1/receipt?unitId=u1', () => packageAcceptancesService.downloadReceipt('u1', 's1')],
];

describe('pontos avulsos usam o cookie da sessão', () => {
  beforeEach(() => {
    document.cookie = 'auth_token=tok-1; path=/';
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: {} }),
      blob: async () => new Blob(['x']),
    } as unknown as Response);
  });

  it.each(POINTS)('%s: %s %s', async (_nome, method, path, call) => {
    await call();
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = vi.mocked(globalThis.fetch).mock.calls[0] as [string, RequestInit];
    expect(url.endsWith(path)).toBe(true);
    expect(init.method ?? 'GET').toBe(method);
    expect(init.credentials).toBe('include');
    expect(new Headers(init.headers).get('authorization')).toBeNull();
    // Sem Content-Type à mão: o navegador põe o boundary do multipart (e o Origin, que o servidor exige na escrita).
    expect(new Headers(init.headers).get('content-type')).toBeNull();
  });

  it.each(POINTS)('%s: 401 chega à tela como erro com status, como antes', async (_nome, _method, _path, call) => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      text: async () => JSON.stringify({ code: 'UNAUTHORIZED', message: 'Invalid or expired token' }),
    } as unknown as Response);
    await expect(call()).rejects.toMatchObject({ status: 401, message: 'Invalid or expired token' });
  });
});
