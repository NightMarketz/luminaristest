import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import { FakeSefaz, makeTlsPki } from '@test/helpers/fakeSefaz';
import { makeA1Aberto, makeTestCa } from '@test/helpers/fiscalCertificate';
import { SefazSoapClient, SefazTransporteError, type TransporteTls } from '../SefazSoapClient';

/** EMISSAO-NATIVA-A1 EN-8 — TLS mútuo com os PEM do A1, a cadeia do cliente e a CA extra somada às do Node. */
describe('SefazSoapClient com PEM', () => {
  const pki = makeTlsPki();
  const raiz = makeTestCa('RAIZ DO CLIENTE');
  const intermediaria = makeTestCa('INTERMEDIARIA DO CLIENTE', raiz);
  const sefaz = new FakeSefaz(pki, [raiz.certPem]); // conhece só a raiz: a intermediária tem de vir do cliente
  const a1 = makeA1Aberto({ cnpj: '11222333000181', ac: intermediaria, cadeiaPem: [intermediaria.certPem] });
  const pem = { chavePrivadaPem: a1.chavePrivadaPem, certificadoPem: a1.certificadoPem };
  const chamar = (transporte: TransporteTls) =>
    new SefazSoapClient({ transporte, responseTimeoutMs: 2_000 }).call(sefaz.endpoint('SP', 65, 'homologacao', 'NFeStatusServico4'), 'NFeStatusServico4', '<x/>');

  beforeAll(() => sefaz.start());
  afterAll(() => sefaz.stop());

  it('com a cadeia ⇒ a SEFAZ aceita e vê o certificado da unidade', async () => {
    expect(await chamar({ ...pem, cadeiaPem: a1.cadeiaPem, ca: pki.caPem })).toContain('<cStat>107</cStat>');
    expect(sefaz.certificados.at(-1)?.fingerprintSha256).toBe(a1.fingerprintSha256);
  });

  it('sem a intermediária ⇒ falha de transporte, e nada é processado', async () => {
    const antes = sefaz.controle.chamadas.length;
    // O servidor de teste derruba a conexão sem alerta TLS: o código da queda não importa aqui.
    await expect(chamar({ ...pem, ca: pki.caPem })).rejects.toBeInstanceOf(SefazTransporteError);
    expect(sefaz.controle.chamadas).toHaveLength(antes);
  });

  it('servidor fora das CAs conhecidas ⇒ recusa: o certificado dele é sempre conferido', async () => {
    await expect(chamar({ ...pem, cadeiaPem: a1.cadeiaPem })).rejects.toMatchObject({ code: 'sefaz_tls' });
  });

  it('a CA extra soma às do Node, não substitui', async () => {
    const padrao = getCACertificates('default');
    setDefaultCACertificates([...padrao, pki.caPem]);
    try {
      expect(await chamar({ ...pem, cadeiaPem: a1.cadeiaPem, ca: raiz.certPem })).toContain('<cStat>107</cStat>');
    } finally {
      setDefaultCACertificates(padrao);
    }
  });
});
