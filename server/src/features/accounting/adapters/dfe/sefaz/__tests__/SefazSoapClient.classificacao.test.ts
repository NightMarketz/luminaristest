import type { ClientRequest } from 'node:http';
import https, { createServer as createHttps } from 'node:https';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { FakeSefaz, makeTlsPki } from '../../../../../../../test/helpers/fakeSefaz';
import { logger } from '../../../../../../lib/logger';
import { SefazSoapClient } from '../SefazSoapClient';

/**
 * D-2026-12-23-NFCE-DEMORA-CONSULTA — o código da falha decide se a NFC-e sai em contingência na hora ou se a SEFAZ é consultada antes.
 * Só é ambígua (`sefaz_timeout`) a falha em que a requisição pode ter chegado: demora, ou conexão que cai depois de escrita. Rede real
 * (TLS mútuo com a SEFAZ falsa, TCP cru para o que acontece antes do TLS). Só o cabo solto é injetado: o erro do sistema operacional
 * entra no `request` de verdade, no instante escolhido.
 */
describe('SefazSoapClient — classificação da falha de transporte', () => {
  const pki = makeTlsPki();
  const sefaz = new FakeSefaz(pki);
  let cru: Server;
  let urlCrua: string;
  let eventos: jest.SpyInstance;
  const servico = 'NFeStatusServico4' as Parameters<SefazSoapClient['call']>[1];
  const cliente = (o: { pfx?: Buffer; total?: number; resposta?: number; conexao?: number } = {}) =>
    new SefazSoapClient({
      transporte: { pfx: o.pfx ?? pki.clientPfx, passphrase: pki.passphrase, ca: pki.caPem },
      responseTimeoutMs: o.resposta ?? 3_000,
      connectTimeoutMs: o.conexao ?? 2_000,
      ...(o.total ? { totalTimeoutMs: o.total } : {}),
    });
  const falhas = () => eventos.mock.calls.filter((c) => c[1] === 'integration.failed');

  beforeAll(async () => {
    await sefaz.start();
    cru = createServer((s: Socket) => s.destroy()); // aceita o TCP e derruba antes do TLS: a requisição nunca sai
    await new Promise<void>((r) => cru.listen(0, '127.0.0.1', r));
    urlCrua = `https://127.0.0.1:${(cru.address() as AddressInfo).port}/ws/x.asmx`;
  });
  afterAll(async () => {
    await sefaz.stop();
    await new Promise((r) => cru.close(r));
  });
  beforeEach(() => {
    Object.assign(sefaz.controle, { atrasoMs: 0, foraDoAr: false, perderRespostaAutorizacao: false });
    eventos = jest.spyOn(logger, 'event').mockImplementation(() => undefined as never);
  });
  afterEach(() => eventos.mockRestore());

  it('conexão derrubada ANTES de a requisição sair ⇒ sefaz_tls: a SEFAZ nunca viu a nota', async () => {
    await expect(cliente().call(urlCrua, servico, '<x/>')).rejects.toMatchObject({ code: 'sefaz_tls' });
    expect(falhas()).toHaveLength(1);
  });

  // SEFAZ fora do ar que aceita o TCP e não fala TLS: o prazo é o nosso, mas a nota nunca saiu daqui.
  it.each([
    ['conexão', { conexao: 200 }],
    ['total', { total: 200 }],
  ])('a conexão nunca abre e vence o prazo de %s ⇒ sefaz_http: nada foi enviado, não há o que consultar', async (prazo, opts) => {
    const abertos: Socket[] = [];
    const mudo = createServer((s: Socket) => void abertos.push(s.on('error', () => undefined)));
    await new Promise<void>((r) => mudo.listen(0, '127.0.0.1', r));
    try {
      const url = `https://127.0.0.1:${(mudo.address() as AddressInfo).port}/ws/x.asmx`;
      await expect(cliente(opts).call(url, servico, '<x/>')).rejects.toMatchObject({ code: 'sefaz_http', message: expect.stringContaining(prazo) });
      expect(abertos).toHaveLength(1);
      expect(falhas()).toHaveLength(1);
    } finally {
      abertos.forEach((s) => s.destroy());
      await new Promise((r) => mudo.close(r));
    }
  });

  describe('erro do sistema operacional no meio da chamada', () => {
    /** Chama a SEFAZ falsa e injeta `code` no `request` real: depois da escrita (`finish`) ou assim que ele nasce. */
    async function chamarComQueda(code: string, quando: 'antes' | 'depois') {
      sefaz.controle.atrasoMs = 1_000;
      const original = https.request;
      const espia = jest.spyOn(https, 'request').mockImplementation(((...args: Parameters<typeof https.request>) => {
        const req: ClientRequest = original(...args);
        const cair = () => void req.destroy(Object.assign(new Error(`queda ${code}`), { code }));
        if (quando === 'antes') setImmediate(cair);
        else req.on('finish', cair);
        return req;
      }) as typeof https.request);
      try {
        return await cliente().call(sefaz.endpoint('SP', 65, 'homologacao', servico), servico, '<x/>');
      } finally {
        espia.mockRestore();
      }
    }

    it.each(['ECONNRESET', 'EPIPE', 'ECONNABORTED', 'ETIMEDOUT', 'ENETDOWN', 'ENETUNREACH', 'EHOSTUNREACH', 'ERR_SSL_DECRYPTION_FAILED_OR_BAD_RECORD_MAC'])(
      '%s DEPOIS da escrita ⇒ sefaz_timeout: consulta antes de emitir outra',
      async (code) => {
        await expect(chamarComQueda(code, 'depois')).rejects.toMatchObject({ code: 'sefaz_timeout', message: expect.stringContaining(code) });
        expect(falhas()).toHaveLength(1);
      },
    );

    it.each(['ECONNABORTED', 'ETIMEDOUT', 'ENETDOWN', 'ENETUNREACH', 'EHOSTUNREACH'])('%s ANTES da escrita ⇒ sefaz_http: contingência na hora', async (code) => {
      await expect(chamarComQueda(code, 'antes')).rejects.toMatchObject({ code: 'sefaz_http' });
    });

    // TLS 1.3: a recusa do nosso certificado chega depois da escrita, mas com o alerta ela é clara: a SEFAZ não leu a nota.
    it.each(['ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED', 'ERR_SSL_SSLV3_ALERT_CERTIFICATE_EXPIRED', 'ERR_SSL_TLSV1_ALERT_UNKNOWN_CA', 'ERR_SSL_TLSV1_ALERT_ACCESS_DENIED'])(
      '%s DEPOIS da escrita ⇒ sefaz_tls',
      async (code) => {
        await expect(chamarComQueda(code, 'depois')).rejects.toMatchObject({ code: 'sefaz_tls' });
      },
    );
  });

  it('conexão derrubada DEPOIS de a requisição sair ⇒ sefaz_timeout: a SEFAZ pode ter processado', async () => {
    const derruba = createHttpsQueDerruba(pki);
    const url = await derruba.start();
    try {
      await expect(cliente().call(url, servico, '<x/>')).rejects.toMatchObject({ code: 'sefaz_timeout' });
      expect(derruba.recebidas()).toBe(1);
      expect(falhas()).toHaveLength(1);
    } finally {
      await derruba.stop();
    }
  });

  // No TLS 1.3 o servidor só confere o nosso certificado depois que o cliente já escreveu a requisição: a recusa que chega como queda seca
  // é igual à resposta perdida, e fica do lado seguro (consulta antes). No 1.2 a conferência é antes da escrita e o caso é claro.
  it('certificado recusado no TLS 1.2 ⇒ sefaz_tls: a requisição não saiu', async () => {
    const recusa = createHttpsQueDerruba(pki, { maxVersion: 'TLSv1.2', rejectUnauthorized: true });
    const url = await recusa.start();
    try {
      await expect(cliente({ pfx: pki.foreignPfx }).call(url, servico, '<x/>')).rejects.toMatchObject({ code: 'sefaz_tls' });
      expect(recusa.recebidas()).toBe(0);
    } finally {
      await recusa.stop();
    }
  });

  it('nunca conectou ⇒ sefaz_http; 503 ⇒ sefaz_http sem segunda linha de falha', async () => {
    const porta = (cru.address() as AddressInfo).port;
    await new Promise((r) => cru.close(r));
    await expect(cliente().call(urlCrua, servico, '<x/>')).rejects.toMatchObject({ code: 'sefaz_http' });
    await new Promise<void>((r) => cru.listen(porta, '127.0.0.1', r));
    eventos.mockClear();
    sefaz.controle.foraDoAr = true;
    await expect(cliente().call(sefaz.endpoint('SP', 65, 'homologacao', servico), servico, '<x/>')).rejects.toMatchObject({ code: 'sefaz_http' });
    expect(eventos.mock.calls.map((c) => c[1])).toEqual(['integration.call']); // o 503 já saiu como chamada respondida
  });

  it.each([
    ['conexão', {}],
    ['total', { total: 300 }],
  ])('lacuna 364d: timeout de %s ⇒ sefaz_timeout e a linha integration.failed no log', async (prazo, opts) => {
    sefaz.controle.atrasoMs = 2_500;
    await expect(cliente(opts).call(sefaz.endpoint('SP', 65, 'homologacao', servico), servico, '<x/>')).rejects.toMatchObject({ code: 'sefaz_timeout', message: expect.stringContaining(prazo) });
    expect(falhas()).toEqual([['warn', 'integration.failed', 'outbound call failed', expect.objectContaining({ integration: 'sefaz', errorName: 'SefazTransporteError' })]]);
  }, 15_000);
});

/** HTTPS de verdade que lê a requisição inteira e derruba o socket sem responder. */
function createHttpsQueDerruba(pki: ReturnType<typeof makeTlsPki>, opts: { maxVersion?: 'TLSv1.2'; rejectUnauthorized?: boolean } = {}) {
  let n = 0;
  const server = createHttps({ key: pki.serverKeyPem, cert: pki.serverCertPem, ca: pki.caPem, requestCert: true, ...opts }, (req) => {
    req.resume();
    req.on('end', () => {
      n += 1;
      req.socket.destroy();
    });
  });
  return {
    recebidas: () => n,
    start: () => new Promise<string>((r) => server.listen(0, '127.0.0.1', () => r(`https://127.0.0.1:${(server.address() as AddressInfo).port}/ws/x.asmx`))),
    stop: () => new Promise((r) => server.close(r)),
  };
}
