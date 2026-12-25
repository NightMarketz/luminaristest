import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect } from 'node:util';
import { AppError, NotFoundError } from '../../../../../../lib/errors';
import { CERTIFICADO_VENCIDO, type CertificadoParaUso } from '../../../../models/FiscalCertificate.model';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import { makeA1Aberto } from '@test/helpers/fiscalCertificate';
import { CertificadoA1DaUnidade } from '../CertificadoA1DaUnidade';

/** EMISSAO-NATIVA-A1 EN-9 — cada pendência do certificado volta com o próprio nome, antes de existir número. */
const CNPJ = '11222333000181';
const scope: AccountingScope = { ownerUserId: 'dono', actorUserId: 'dono', unitId: 'u1', ledgerCode: 'DEFAULT', baseCurrencyCode: 'BRL', timeZone: 'America/Sao_Paulo' };
const bom = makeA1Aberto({ cnpj: CNPJ, notAfter: '2027-06-30' });

const montar = (a1: CertificadoParaUso | Error, over: { cnpjDaUnidade?: string | null; agora?: string; env?: Record<string, string> } = {}) =>
  new CertificadoA1DaUnidade(
    { abrirParaUso: async () => { if (a1 instanceof Error) throw a1; return a1; } },
    async () => (over.cnpjDaUnidade === undefined ? CNPJ : over.cnpjDaUnidade),
    () => new Date(over.agora ?? '2026-12-23T12:00:00Z'),
    (over.env ?? {}) as unknown as NodeJS.ProcessEnv,
  );

describe('CertificadoA1DaUnidade', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'a1-'));
  afterAll(() => rmSync(pasta, { recursive: true, force: true }));

  it('tudo certo ⇒ assinador, transporte e só a parte pública na credencial; a chave não sai por JSON nem inspect', async () => {
    const r = await montar(bom).resolver(scope);
    if (!r.ok) throw new Error(r.faltantes.join());
    expect(r.assinatura.credencial).toEqual({ titularCnpj: CNPJ, certificadoPem: bom.certificadoPem, escopo: ['NFE', 'NFCE'] });
    expect(r.avisos).toEqual([]);
    const linha = bom.chavePrivadaPem.split('\n')[1];
    for (const saida of [JSON.stringify(r), inspect(r, { depth: 9, showHidden: true })]) {
      expect(saida).not.toContain('PRIVATE KEY');
      expect(saida).not.toContain(linha);
    }
  });

  it.each([
    ['sem cadastro', montar(new NotFoundError('Certificado')), /não cadastrado$/],
    ['vencido', montar(new AppError('Certificado vencido em 2026-12-01.', 422, CERTIFICADO_VENCIDO)), /vencido em 2026-12-01/],
    ['CNPJ de outra empresa', montar(bom, { cnpjDaUnidade: '11444777000161' }), /CNPJ do certificado é diferente do CNPJ do emitente$/],
    ['unidade sem CNPJ', montar(bom, { cnpjDaUnidade: null }), /CNPJ do certificado é diferente/],
    ['sem o uso de cliente', montar(makeA1Aberto({ cnpj: CNPJ, eku: ['1.3.6.1.5.5.7.3.4'] })), /sem o uso "autenticação de cliente"/],
    ['cadeia da SEFAZ ilegível', montar(bom, { env: { DFE_SEFAZ_CA_FILE: join(pasta, 'nao-existe.pem') } }), /DFE_SEFAZ_CA_FILE não pôde ser lido$/],
  ])('%s ⇒ um faltante nomeado', async (_nome, certificado, texto) => {
    expect(await certificado.resolver(scope)).toEqual({ ok: false, faltantes: [expect.stringMatching(texto)] });
  });

  it('pendências somam na mesma resposta', async () => {
    const r = await montar(makeA1Aberto({ cnpj: '11444777000161', eku: [] })).resolver(scope);
    expect(r).toMatchObject({ ok: false, faltantes: { length: 2 } });
  });

  it('sem chaveiro ⇒ falha da instância (503), não pendência da unidade; erro desconhecido sobe', async () => {
    const semChaveiro = new AppError('sem chaveiro', 503, 'dfe_cert_key_missing');
    expect(await montar(semChaveiro).resolver(scope)).toEqual({ ok: false, faltantes: [expect.stringMatching(/chaveiro/)], indisponivel: semChaveiro });
    await expect(montar(new Error('banco caiu')).resolver(scope)).rejects.toThrow('banco caiu');
  });

  it.each([
    ['2027-05-30T00:00:00Z', 0], // 31 dias
    ['2027-05-31T00:00:00Z', 1], // 30 dias
    ['2027-06-29T12:00:00Z', 1],
  ])('em %s ⇒ %i aviso de vencimento, sem bloquear', async (agora, n) => {
    const r = await montar(bom, { agora }).resolver(scope);
    if (!r.ok) throw new Error(r.faltantes.join());
    expect(r.avisos).toHaveLength(n);
    if (n) expect(r.avisos[0]).toContain('2027-06-30');
  });

  it('arquivo da cadeia legível ⇒ sem pendência', async () => {
    const arquivo = join(pasta, 'cadeia.pem');
    writeFileSync(arquivo, bom.certificadoPem);
    expect((await montar(bom, { env: { DFE_SEFAZ_CA_FILE: arquivo } }).resolver(scope)).ok).toBe(true);
  });
});
