import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppError } from '../../../../../../lib/errors';
import logger from '../../../../../../lib/logger';
import { PscAssinador } from '../../../../adapters/dfe/psc/PscAssinador';
import { SefazNfeEmissor } from '../../../../adapters/dfe/sefaz/SefazNfeEmissor';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import { inputNfce } from '../../../../models/__tests__/nfeMontagem.fixture';
import { emContingencia } from '../../../../models/nfceContingencia';
import { montarNfe, numerarNfe } from '../../../../models/nfeMontagem';
import { DfeTransporteIndisponivelError, type DfeCallContext } from '../../../../ports/DfeEmissorPort';
import { DfeAssinaturaResolver } from '../../../../services/DfeAssinaturaResolver';
import { FakeSefaz, makeTlsPki } from '@test/helpers/fakeSefaz';
import { makeA1Aberto, makeTestCa } from '@test/helpers/fiscalCertificate';
import { CertificadoA1DaUnidade } from '../CertificadoA1DaUnidade';

/**
 * EMISSAO-NATIVA-A1 EN-7 — duas unidades com certificados distintos no mesmo processo e um só emissor: em cada webservice a SEFAZ
 * falsa vê o certificado da unidade do documento, e a assinatura é da mesma chave.
 */
const pki = makeTlsPki();
const ac = makeTestCa('AC DAS UNIDADES');
const CNPJ = { a: '11222333000181', b: '11444777000161' } as const;
type Unidade = keyof typeof CNPJ;
const a1 = { a: makeA1Aberto({ cnpj: CNPJ.a, ac }), b: makeA1Aberto({ cnpj: CNPJ.b, ac }) };
const scope = (unitId: string): AccountingScope => ({ ownerUserId: 'dono', actorUserId: 'dono', unitId, ledgerCode: 'DEFAULT', baseCurrencyCode: 'BRL', timeZone: 'America/Sao_Paulo' });
const semPsc = { resolveForEmission: jest.fn(), registrarConsumo: jest.fn() };

describe('emissão com o A1 da unidade', () => {
  const sefaz = new FakeSefaz(pki, [ac.certPem]);
  const pasta = mkdtempSync(join(tmpdir(), 'a1-emissao-'));
  const emissor = new SefazNfeEmissor({ ambiente: 'homologacao', endpoint: sefaz.endpoint });
  let resolver: DfeAssinaturaResolver;
  let seq = 0;

  beforeAll(async () => {
    await sefaz.start();
    const arquivo = join(pasta, 'cadeia.pem');
    writeFileSync(arquivo, pki.caPem);
    const certificados = new CertificadoA1DaUnidade(
      { abrirParaUso: async (s) => a1[s.unitId as Unidade] },
      async (s) => CNPJ[s.unitId as Unidade],
      undefined,
      { DFE_SEFAZ_CA_FILE: arquivo } as unknown as NodeJS.ProcessEnv,
    );
    resolver = new DfeAssinaturaResolver(semPsc, new PscAssinador(), undefined, certificados);
  });
  afterAll(async () => {
    await sefaz.stop();
    rmSync(pasta, { recursive: true, force: true });
  });
  afterEach(() => jest.restoreAllMocks());

  const ctxDe = async (u: Unidade): Promise<DfeCallContext> => ({ ambiente: 'homologacao', assinatura: await resolver.exigir(scope(u), emissor) });
  const nota = (u: Unidade, contingencia = false) => {
    const nNF = 500 + ++seq;
    const input = inputNfce({ ambiente: 'homologacao' });
    const base = montarNfe({ ...input, emit: { ...input.emit, cnpj: CNPJ[u] } });
    return numerarNfe(contingencia ? emContingencia(base, { dhEmi: base.infNFe.ide.dhEmi, dhCont: base.infNFe.ide.dhEmi, xJust: 'Falha de comunicacao com a SEFAZ' }) : base, nNF, String(48151623 + nNF));
  };
  const emitir = async (u: Unidade, payload = nota(u)) => {
    const r = await emissor.emitir({ kind: 'NFCE', ref: 'd:1', ambiente: 'homologacao', cnpjEmitente: CNPJ[u], partnerAccountRef: null, payload, ctx: await ctxDe(u) });
    expect(r.status).toBe('AUTHORIZED');
    return { payload, chave: payload.infNFe.Id.slice(3) };
  };

  it.each(['a', 'b'] as const)('unidade %s: autorizar, consultar, cancelar, substituir e inutilizar saem todos com o certificado dela', async (u) => {
    const inicio = sefaz.certificados.length;
    const primeira = await emitir(u);
    expect((await emissor.consultar(primeira.chave, { ...(await ctxDe(u)), payload: primeira.payload })).status).toBe('AUTHORIZED');
    expect((await emissor.cancelar(primeira.chave, { kind: 'NFCE', xJust: 'Cancelamento de teste pelo operador' }, await ctxDe(u))).status).toBe('CANCELLED');
    const normal = await emitir(u);
    const offline = await emitir(u, nota(u, true)); // a SEFAZ falsa confere a assinatura do QR Code off-line
    expect(await emissor.cancelarPorSubstituicao(normal.chave, { xJust: 'Nota normal substituida pela de contingencia', chNFeRef: offline.chave }, await ctxDe(u))).toEqual({ status: 'CANCELLED', errors: [] });
    expect((await emissor.inutilizar({ kind: 'NFCE', ambiente: 'homologacao', cnpjEmitente: CNPJ[u], partnerAccountRef: null, ano: 2026, serie: 1, nIni: 10n, nFin: 12n, xJust: 'Falha de sistema na numeracao', uf: 'SP', ctx: await ctxDe(u) })).status).toBe('HOMOLOGATED');

    const chamadas = sefaz.certificados.slice(inicio);
    expect(new Set(chamadas.map((c) => c.servico))).toEqual(new Set(['NFeAutorizacao4', 'NFeConsultaProtocolo4', 'NFeRecepcaoEvento4', 'NFeInutilizacao4']));
    expect(new Set(chamadas.map((c) => c.fingerprintSha256))).toEqual(new Set([a1[u].fingerprintSha256]));
  });

  it('as duas ao mesmo tempo ⇒ cada nota chega com o certificado da própria unidade', async () => {
    const inicio = sefaz.controle.chamadas.length;
    await Promise.all((['a', 'b', 'a', 'b'] as const).map((u) => emitir(u)));
    const pares = sefaz.controle.chamadas.slice(inicio).map((c, i) => [/<emit><CNPJ>(\d{14})/.exec(c.corpo)?.[1], sefaz.certificados[inicio + i].fingerprintSha256]);
    expect(pares).toHaveLength(4);
    for (const [cnpj, digital] of pares) expect(digital).toBe(cnpj === CNPJ.a ? a1.a.fingerprintSha256 : a1.b.fingerprintSha256);
  });

  it('EN-9: cada assinatura e cada transmissão deixam um evento de uso, sem a chave em nenhum log', async () => {
    const eventos = jest.spyOn(logger, 'event').mockImplementation(() => undefined);
    await emitir('a');
    const usos = eventos.mock.calls.filter((c) => c[1] === 'dfe.certificate_used').map((c) => c[3]);
    expect(usos).toEqual([
      { unitId: 'a', fingerprintSha256: a1.a.fingerprintSha256, finalidade: 'assinatura', tipo: 'NFCE' },
      { unitId: 'a', fingerprintSha256: a1.a.fingerprintSha256, finalidade: 'transmissao', servico: 'NFeAutorizacao4' },
    ]);
    const saida = JSON.stringify(eventos.mock.calls);
    expect(saida).not.toContain('PRIVATE KEY');
    expect(saida).not.toContain(a1.a.chavePrivadaPem.split('\n')[1]);
    expect(semPsc.resolveForEmission).not.toHaveBeenCalled();
    expect(semPsc.registrarConsumo).not.toHaveBeenCalled();
  });

  it('sem o certificado da unidade a consulta não sai: falha adiável, sem usar o de outra', async () => {
    const antes = sefaz.controle.chamadas.length;
    await expect(emissor.consultar(nota('a').infNFe.Id.slice(3), { ambiente: 'homologacao' })).rejects.toBeInstanceOf(DfeTransporteIndisponivelError);
    expect(sefaz.controle.chamadas).toHaveLength(antes);
  });

  it('EN-9: pendência ⇒ 400 com os faltantes; instância sem chaveiro ⇒ o próprio 503', async () => {
    const com = (r: object) => new DfeAssinaturaResolver(semPsc, new PscAssinador(), undefined, { resolver: async () => r as never });
    await expect(com({ ok: false, faltantes: ['certificado X'] }).exigir(scope('a'), emissor)).rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(/^emissao_bloqueada: 1/) });
    const indisponivel = new AppError('sem chaveiro', 503, 'dfe_cert_key_missing');
    await expect(com({ ok: false, faltantes: ['chaveiro'], indisponivel }).exigir(scope('a'), emissor)).rejects.toBe(indisponivel);
    await expect(new DfeAssinaturaResolver(semPsc, new PscAssinador()).exigir(scope('a'), emissor)).rejects.toMatchObject({ statusCode: 400 });
  });
});
