import { constants, createPrivateKey, privateEncrypt, type KeyObject } from 'node:crypto';
import type { AlgoritmoHash, AssinadorRemotoPort, AssinaturaResultado, CredencialPublica, TipoDfeAssinado } from '../../../ports/AssinadorRemotoPort';

/** DigestInfo (RFC 8017 §9.2, nota 1): o prefixo DER que o PKCS#1 v1.5 põe antes do hash. */
const DIGEST_INFO: Record<AlgoritmoHash, { prefixo: Buffer; bytes: number }> = {
  sha1: { prefixo: Buffer.from('3021300906052b0e03021a05000414', 'hex'), bytes: 20 },
  sha256: { prefixo: Buffer.from('3031300d060960864801650304020105000420', 'hex'), bytes: 32 },
};

/**
 * A1Assinador — EMISSAO-NATIVA-A1 EN-5: assina no servidor com a chave do A1 da unidade. RSA PKCS#1 v1.5 sobre o hash já
 * calculado (MOC 7.0 §4.2.3; `lib/dfeXmlSign.ts`): `sign()` do Node faria o hash de novo, por isso o DigestInfo vai montado.
 * A chave fica no campo `#`: não aparece em `JSON.stringify`, `inspect`, contexto nem log (EN-4).
 */
export class A1Assinador implements AssinadorRemotoPort {
  public readonly name = 'a1';
  readonly #chave: KeyObject;

  constructor(chavePrivadaPem: string) {
    this.#chave = createPrivateKey(chavePrivadaPem);
  }

  async assinarHash(digestB64: string, algoritmo: AlgoritmoHash, tipo: TipoDfeAssinado, cred: CredencialPublica): Promise<AssinaturaResultado> {
    if (!cred.escopo.includes(tipo)) return { ok: false, code: 'FORA_DO_ESCOPO', message: `o certificado da unidade não assina ${tipo}` };
    const { prefixo, bytes } = DIGEST_INFO[algoritmo];
    const hash = Buffer.from(digestB64, 'base64');
    if (hash.length !== bytes) throw new Error(`dfe_a1_digest: o hash ${algoritmo} tem ${hash.length} bytes, esperados ${bytes}`);
    const assinatura = privateEncrypt({ key: this.#chave, padding: constants.RSA_PKCS1_PADDING }, Buffer.concat([prefixo, hash]));
    return { ok: true, signatureValueB64: assinatura.toString('base64'), assinadoEm: new Date().toISOString() };
  }
}
