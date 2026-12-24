import { X509Certificate, createHash, verify } from 'node:crypto';
import { inspect } from 'node:util';
import { SignedXml } from 'xml-crypto';
import { assinarEnveloped } from '../../../../../../lib/dfeXmlSign';
import { verifyNfeSignature } from '../../../../../../lib/nfeSignature';
import { serializeNfe } from '../../../../../../lib/nfeXml';
import { nfceNumerada } from '../../../../models/__tests__/nfeMontagem.fixture';
import type { CredencialPublica } from '../../../../ports/AssinadorRemotoPort';
import { makeA1Aberto } from '@test/helpers/fiscalCertificate';
import { A1Assinador } from '../A1Assinador';

/** EMISSAO-NATIVA-A1 EN-5 — a assinatura feita no servidor é a que os verificadores existentes já aceitam. */
const payload = nfceNumerada();
const cnpj = payload.infNFe.emit.CNPJ;
const a1 = makeA1Aberto({ cnpj });
const assinador = new A1Assinador(a1.chavePrivadaPem);
const cred: CredencialPublica = { titularCnpj: cnpj, certificadoPem: a1.certificadoPem, escopo: ['NFCE'] };
const publica = new X509Certificate(a1.certificadoPem).publicKey;

const assinar = (xml: string, signedLocalName: 'infNFe' | 'infEvento' | 'infInut') =>
  assinarEnveloped(xml, { signedLocalName }, a1.certificadoPem, async (digest) => {
    const r = await assinador.assinarHash(digest, 'sha1', 'NFCE', cred);
    if (!r.ok) throw new Error(r.code);
    return r.signatureValueB64;
  });

/** xmldsig genérico: vale para o que não é `<NFe>`. */
function confere(xml: string): boolean {
  const v = new SignedXml({ publicCert: a1.certificadoPem });
  v.loadSignature(/<Signature[\s\S]*<\/Signature>/.exec(xml)![0]);
  try {
    return v.checkSignature(xml);
  } catch {
    return false;
  }
}

describe('A1Assinador', () => {
  it('NF-e: o verificador do import aceita a nota, com o CNPJ do certificado da unidade', async () => {
    expect(verifyNfeSignature(await assinar(serializeNfe(payload), 'infNFe')).certSubjectCnpj).toBe(cnpj);
  });

  it.each([
    ['infEvento', '<evento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><infEvento Id="ID1101111"><tpEvento>110111</tpEvento></infEvento></evento>', '110111', '110112'],
    ['infInut', '<inutNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><infInut Id="ID35"><nNFIni>10</nNFIni></infInut></inutNFe>', '>10<', '>11<'],
  ] as const)('%s: a assinatura confere e cai com o conteúdo alterado', async (alvo, xml, de, para) => {
    const assinado = await assinar(xml, alvo);
    expect(confere(assinado)).toBe(true);
    expect(confere(assinado.replace(`<tpEvento>${de}`, `<tpEvento>${para}`).replace(`<nNFIni${de}`, `<nNFIni${para}`))).toBe(false);
  });

  it.each(['sha1', 'sha256'] as const)('%s: o hash já calculado sai como RSA PKCS#1 v1.5, sem novo hash (QR Code off-line)', async (algoritmo) => {
    const texto = Buffer.from('35261011222333000181650010000000079123456780|3|2|29|69.98');
    const r = await assinador.assinarHash(createHash(algoritmo).update(texto).digest('base64'), algoritmo, 'NFCE', cred);
    if (!r.ok) throw new Error(r.code);
    expect(verify(algoritmo, texto, publica, Buffer.from(r.signatureValueB64, 'base64'))).toBe(true);
    expect(verify(algoritmo, Buffer.from('outro texto'), publica, Buffer.from(r.signatureValueB64, 'base64'))).toBe(false);
  });

  it('hash do tamanho errado lança: assinar outra coisa sairia como assinatura válida de nada', async () => {
    await expect(assinador.assinarHash(Buffer.alloc(32).toString('base64'), 'sha1', 'NFCE', cred)).rejects.toThrow(/dfe_a1_digest/);
  });

  it('tipo fora do escopo ⇒ FORA_DO_ESCOPO, sem assinar', async () => {
    expect(await assinador.assinarHash(Buffer.alloc(20).toString('base64'), 'sha1', 'NFE', cred)).toMatchObject({ ok: false, code: 'FORA_DO_ESCOPO' });
  });

  it('a chave não aparece em JSON nem em inspect', () => {
    const linha = a1.chavePrivadaPem.split('\n')[1];
    for (const saida of [JSON.stringify(assinador), inspect(assinador, { depth: 9, showHidden: true })]) {
      expect(saida).not.toContain('PRIVATE KEY');
      expect(saida).not.toContain(linha);
    }
  });
});
