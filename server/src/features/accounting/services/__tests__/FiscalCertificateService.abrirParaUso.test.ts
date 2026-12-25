/**
 * BE-INCR-EMISSAO-NATIVA-A1 EN-1 e EN-2 — `FiscalCertificateService.abrirParaUso`, o único leitor do A1 guardado: sem chaveiro
 * nada é lido, sem linha ou vencido o erro é nomeado, o ciphertext é da própria linha e a chave não sai em log.
 */
import { X509Certificate, createPrivateKey, randomBytes, sign, verify } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { FiscalCertificate } from 'generated/prisma';
import { FiscalCertificateService } from '../FiscalCertificateService';
import type { IFiscalCertificateRepository } from '../../repositories/IFiscalCertificateRepository';
import type { IAccountingPolicy } from '../../policies/IAccountingPolicy';
import type { AuditService } from '../../../platform/public/audit';
import type { AccountingScope } from '../../../platform/public/accountingScope.types';
import { makeTestCa, makeTestPfx } from '@test/helpers/fiscalCertificate';

const CNPJ = '11444777000161';
const SENHA = 'senha-FIXTURE-abrir-4410';
const escopo = (unitId: string): AccountingScope => ({
  ownerUserId: 'dono',
  actorUserId: 'dono',
  unitId,
  ledgerCode: 'DEFAULT',
  baseCurrencyCode: 'BRL',
  timeZone: 'America/Sao_Paulo',
});

/** Repositório em memória: uma linha viva por unidade. */
class MemRepo {
  rows: FiscalCertificate[] = [];
  findLive = jest.fn(async (s: AccountingScope) => this.rows.find((r) => r.userId === s.ownerUserId && r.unitId === s.unitId && !r.deletedAt) ?? null);
  createShell = async (s: AccountingScope, data: object) => {
    const row = { id: `cert-${this.rows.length + 1}`, userId: s.ownerUserId, unitId: s.unitId, setAt: new Date(), deletedAt: null, ...data } as unknown as FiscalCertificate;
    this.rows.push(row);
    return row;
  };
  writeSecret = async (id: string, data: object) => Object.assign(this.rows.find((r) => r.id === id)!, data);
  softDelete = async (id: string) => Object.assign(this.rows.find((r) => r.id === id)!, { deletedAt: new Date(), keyCiphertext: null, certCiphertext: null, chainCiphertext: null });
  runTransaction = async <T>(fn: (tx: never) => Promise<T>) => fn({} as never);
}

function montar(agora = '2026-12-23T12:00:00Z') {
  const repo = new MemRepo();
  const env = { DFE_CERT_KEYS: `1:${randomBytes(32).toString('base64')}`, DFE_CERT_KEY_ACTIVE: '1' } as unknown as NodeJS.ProcessEnv;
  const policy = { canManageFiscalCertificate: jest.fn(() => true) };
  const relogio = { agora: new Date(agora) };
  const svc = new FiscalCertificateService(
    repo as unknown as IFiscalCertificateRepository,
    { append: jest.fn() } as unknown as AuditService,
    policy as unknown as IAccountingPolicy,
    async () => CNPJ,
    () => relogio.agora,
    env,
  );
  return { repo, env, policy, relogio, svc };
}

describe('FiscalCertificateService.abrirParaUso (EN-1)', () => {
  let pfx: Buffer;
  beforeAll(() => {
    pfx = makeTestPfx({ cnpj: CNPJ, password: SENHA, notAfter: '2027-06-30' });
  });

  it('ida e volta: a chave devolvida assina e o certificado devolvido confere', async () => {
    const { svc, policy } = montar();
    const view = await svc.upload(escopo('u1'), { pfx, senha: SENHA });
    policy.canManageFiscalCertificate.mockClear();

    const a1 = await svc.abrirParaUso(escopo('u1'));
    expect(a1).toMatchObject({ cnpj: CNPJ, notAfter: '2027-06-30', fingerprintSha256: view.fingerprintSha256 });
    const desafio = randomBytes(32);
    const assinatura = sign('sha256', desafio, createPrivateKey(a1.chavePrivadaPem));
    const cert = new X509Certificate(a1.certificadoPem);
    expect(verify('sha256', desafio, cert.publicKey, assinatura)).toBe(true);
    expect(cert.fingerprint256.replace(/:/g, '').toLowerCase()).toBe(a1.fingerprintSha256);
    // Quem autoriza é o caso de uso que chama: o job de consulta não tem usuário.
    expect(policy.canManageFiscalCertificate).not.toHaveBeenCalled();
  });

  it('sem chaveiro ⇒ 503 dfe_cert_key_missing antes de ler o banco', async () => {
    const { svc, repo, env } = montar();
    await svc.upload(escopo('u1'), { pfx, senha: SENHA });
    repo.findLive.mockClear();
    delete env.DFE_CERT_KEYS;
    await expect(svc.abrirParaUso(escopo('u1'))).rejects.toMatchObject({ statusCode: 503, errorCode: 'dfe_cert_key_missing' });
    expect(repo.findLive).not.toHaveBeenCalled();
  });

  it('sem linha viva ⇒ 404: outra unidade, outro dono e certificado removido', async () => {
    const { svc } = montar();
    await svc.upload(escopo('u1'), { pfx, senha: SENHA });
    await expect(svc.abrirParaUso(escopo('u2'))).rejects.toMatchObject({ statusCode: 404 });
    await expect(svc.abrirParaUso({ ...escopo('u1'), ownerUserId: 'outro' })).rejects.toMatchObject({ statusCode: 404 });
    await svc.remove(escopo('u1'));
    await expect(svc.abrirParaUso(escopo('u1'))).rejects.toMatchObject({ statusCode: 404 });
  });

  it('vencido depois do envio ⇒ 422 certificado_vencido (o dia do vencimento já conta)', async () => {
    const { svc, relogio } = montar();
    await svc.upload(escopo('u1'), { pfx, senha: SENHA });
    relogio.agora = new Date('2027-06-29T12:00:00Z');
    await expect(svc.abrirParaUso(escopo('u1'))).resolves.toBeDefined();
    relogio.agora = new Date('2027-06-30T12:00:00Z');
    await expect(svc.abrirParaUso(escopo('u1'))).rejects.toMatchObject({ statusCode: 422, errorCode: 'certificado_vencido' });
  });

  it('ciphertext copiado de outra linha não decifra', async () => {
    const { svc, repo } = montar();
    await svc.upload(escopo('u1'), { pfx, senha: SENHA });
    await svc.upload(escopo('u2'), { pfx, senha: SENHA });
    repo.rows[1].keyCiphertext = repo.rows[0].keyCiphertext;
    await expect(svc.abrirParaUso(escopo('u2'))).rejects.toThrow();
  });

  describe('EN-2 — cadeia do .pfx', () => {
    const raiz = makeTestCa('AC RAIZ TESTE');
    const ac1 = makeTestCa('AC NIVEL 1 TESTE', raiz);
    const ac2 = makeTestCa('AC NIVEL 2 TESTE', ac1);
    const alheia = makeTestCa('AC DE OUTRA CADEIA');
    const homonima = makeTestCa('AC NIVEL 2 TESTE', ac1); // mesmo nome, outra chave (AC renovada)
    const der = (pem: string) => new X509Certificate(pem).fingerprint256;
    const abrir = async (noArquivo: string[]) => {
      const m = montar();
      await m.svc.upload(escopo('u1'), { pfx: makeTestPfx({ cnpj: CNPJ, password: SENHA, cadeia: { emissor: ac2, noArquivo } }), senha: SENHA });
      return { ...m, a1: await m.svc.abrirParaUso(escopo('u1')) };
    };

    it('devolve os intermediários na ordem, sem raiz, sem certificado alheio e sem a AC homônima', async () => {
      const { a1 } = await abrir([raiz, alheia, homonima, ac1, ac2].map((c) => c.certPem));
      expect(a1.cadeiaPem.map(der)).toEqual([ac2, ac1].map((c) => der(c.certPem)));
      expect(new X509Certificate(a1.certificadoPem).verify(new X509Certificate(a1.cadeiaPem[0]).publicKey)).toBe(true);
    });

    it('arquivo só com parte da cadeia ⇒ fica o trecho ligado ao certificado', async () => {
      expect((await abrir([ac2.certPem])).a1.cadeiaPem.map(der)).toEqual([der(ac2.certPem)]);
      expect((await abrir([ac1.certPem])).a1.cadeiaPem).toEqual([]);
    });

    it('linha antiga (sem a coluna preenchida) ⇒ cadeia vazia, sem erro', async () => {
      const { svc, repo } = await abrir([ac2.certPem]);
      repo.rows[0].chainCiphertext = null;
      expect((await svc.abrirParaUso(escopo('u1'))).cadeiaPem).toEqual([]);
    });
  });

  it('nada da chave, do certificado ou da senha sai em log, nem no uso nem na falha', async () => {
    const linhas: string[] = [];
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      jest.spyOn(console, m).mockImplementation((...args: unknown[]) => { linhas.push(JSON.stringify(args)); }),
    );
    try {
      const { svc, repo } = montar();
      await svc.upload(escopo('u1'), { pfx, senha: SENHA });
      const a1 = await svc.abrirParaUso(escopo('u1'));
      repo.rows[0].keyCiphertext = Buffer.alloc(64);
      const erro = await svc.abrirParaUso(escopo('u1')).catch((e: Error) => e);
      const saida = `${linhas.join('\n')}\n${String(erro)}`;
      expect(saida).not.toContain('PRIVATE KEY');
      expect(saida).not.toContain(a1.chavePrivadaPem.split('\n')[1]);
      expect(saida).not.toContain(SENHA);
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });

  it('o código tem um leitor só: o keyring do A1 não é usado fora do serviço', () => {
    const src = join(__dirname, '../../../..');
    const usam = (readdirSync(src, { recursive: true }) as string[])
      .filter((f) => f.endsWith('.ts') && !f.includes('__tests__'))
      .filter((f) => /\bDFE_CERT_KEYRING\b|\.(keyCiphertext|certCiphertext|chainCiphertext)\b/.test(readFileSync(join(src, f), 'utf8')))
      .map((f) => relative(src, join(src, f)).split(sep).join('/'))
      .sort();
    expect(usam).toEqual([
      'features/accounting/models/FiscalCertificate.model.ts',
      'features/accounting/repositories/FiscalCertificateRepository.ts',
      'features/accounting/services/FiscalCertificateService.ts',
    ]);
  });
});
