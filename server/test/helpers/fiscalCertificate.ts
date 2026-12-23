import { createPrivateKey, generateKeyPairSync } from 'node:crypto';
import forge from 'node-forge';
import { makeTestCert, type TestCertOptions } from './nfeSignature';

/**
 * PFX/P12 de teste para o certificado fiscal (BE-INCR-DFE-ADN-EMISSOR PR-1, item 5): certificado autoassinado com o
 * CNPJ no OtherName 2.16.76.1.3.3 (makeTestCert) empacotado pela node-forge (F-ADN-4 a). `mismatchKey` empacota a
 * chave de OUTRO par, para o caso "chave não corresponde ao certificado". NÃO é ICP-Brasil.
 */
export interface TestPfxOptions extends TestCertOptions {
  password?: string;
  mismatchKey?: boolean;
  /** Emite o certificado por esta cadeia e põe no arquivo os certificados listados em `noArquivo`, na ordem dada. */
  cadeia?: { emissor: TestCa; noArquivo: string[] };
}

export interface TestCa {
  certPem: string;
  keyPem: string;
}

/** AC de teste; sem `pai` é raiz autoassinada. NÃO é ICP-Brasil. */
export function makeTestCa(cn: string, pai?: TestCa): TestCa {
  const keyPem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const key = forge.pki.privateKeyFromPem(keyPem) as forge.pki.rsa.PrivateKey;
  const cert = forge.pki.createCertificate();
  cert.publicKey = forge.pki.setRsaPublicKey(key.n, key.e);
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date('2020-01-01T00:00:00Z');
  cert.validity.notAfter = new Date('2049-12-31T00:00:00Z');
  const subject = [{ name: 'commonName', value: cn }];
  cert.setSubject(subject);
  cert.setIssuer(pai ? forge.pki.certificateFromPem(pai.certPem).subject.attributes : subject);
  cert.setExtensions([{ name: 'basicConstraints', cA: true }]);
  cert.sign(pai ? forge.pki.privateKeyFromPem(pai.keyPem) : key, forge.md.sha256.create());
  return { certPem: forge.pki.certificateToPem(cert), keyPem };
}

export function makeTestPfx(opts: TestPfxOptions = {}): Buffer {
  const { password = 'senha-teste', mismatchKey = false, cadeia, ...certOpts } = opts;
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const issuer = cadeia && {
    nameDer: Buffer.from(
      forge.asn1.toDer(forge.pki.distinguishedNameToAsn1(forge.pki.certificateFromPem(cadeia.emissor.certPem).subject)).getBytes(),
      'binary',
    ),
    key: createPrivateKey(cadeia.emissor.keyPem),
  };
  const certPem = makeTestCert({ ...certOpts, ...(issuer ? { issuer } : {}) }, pair.privateKey);
  const packedKey = mismatchKey ? generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey : pair.privateKey;
  const keyPem = packedKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const p12 = forge.pkcs12.toPkcs12Asn1(
    forge.pki.privateKeyFromPem(keyPem),
    [...(cadeia?.noArquivo ?? []), certPem].map((pem) => forge.pki.certificateFromPem(pem)),
    password,
    { algorithm: '3des' },
  );
  return Buffer.from(forge.asn1.toDer(p12).getBytes(), 'binary');
}
