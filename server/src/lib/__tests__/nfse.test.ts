/**
 * BE-INCR-DFE-MANUAL — PR-1: leitor da NFS-e autorizada (item 2), assinatura (item 4, F-MAN-1 a) e releitura (itens 3
 * e 5). Caminhos e regras: `docs/accounting/fontes-oficiais/TRANSCRICAO-NFSe-infNFSe-E0010-evento-v1.01-2026-09-27.md`.
 * A fixture é fictícia e assinada na hora com a chave de teste (F-SIG-4 b: nenhum bypass de verificação).
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { parseNfseAutorizada } from '../nfse';
import { compareNfseWithDps, toReleituraJson, type DpsEnviada } from '../nfseReadback';
import { ValidationError } from '../errors';
import { signNfseForTest, NFSE_TEST_SIGNER_CNPJ } from '@test/helpers/nfeSignature';

const RAW = readFileSync(join(__dirname, 'fixtures', 'nfse', 'nfse-autorizada-web.SYNTHETIC.xml'), 'utf8');
const SIGNED = signNfseForTest(RAW);

/** A DPS que o Luminaris "enviou" (modo manual: sem id/serie/nDPS — F-MAN-4 a) e que a fixture autorizou igual. */
function enviada(): DpsEnviada {
  return {
    infDPS: {
      dCompet: '2026-09-15',
      prest: { CNPJ: '11222333000181' },
      toma: { CPF: '12345678909' },
      serv: { locPrest: { cLocPrestacao: '3550308' }, cServ: { cTribNac: '060101', cNBS: '126021000' } },
      valores: {
        vServPrest: { vServ: '150.00' },
        vDescCondIncond: { vDescIncond: '15.00' },
        trib: { tribMun: { tpRetISSQN: 1 } },
      },
    },
  };
}

describe('parseNfseAutorizada — item 2', () => {
  it('lê identidade, valores e a DPS embutida pelos caminhos da transcrição', () => {
    const n = parseNfseAutorizada(SIGNED);
    expect(n.chaveAcesso).toBe('35503082211222333000181000000000004226091234567890');
    expect(n.chaveAcesso).toHaveLength(50);
    expect(n).toMatchObject({ nNFSe: '42', ambGer: '2', procEmi: '2', cStat: '100', dhProc: '2026-09-15T14:32:10-03:00', emitDoc: '11222333000181' });
    expect(n.valores).toEqual({ baseIssCents: '13500', aliqIssBp: 500, vIssCents: '675', vLiqCents: '13500' });
    expect(n.dps).toEqual({
      serie: '70001',
      nDPS: '15',
      dCompet: '2026-09-15',
      prestCnpj: '11222333000181',
      toma: { tipo: 'CPF', valor: '12345678909' },
      cLocPrestacao: '3550308',
      cTribNac: '060101',
      cNBS: '126021000',
      vServCents: '15000',
      vDescIncondCents: '1500',
      vDescCondCents: undefined,
      tpRetISSQN: '1',
      pAliqBp: undefined,
    });
  });

  it('rejeita documento com DTD (XXE)', () => {
    expect(() => parseNfseAutorizada(`<!DOCTYPE x [<!ENTITY a "b">]>${SIGNED}`)).toThrow(/DTD/);
  });

  it('rejeita XML que não é NFS-e (sem <NFSe>)', () => {
    expect(() => parseNfseAutorizada('<?xml version="1.0"?><NFe/>')).toThrow(ValidationError);
  });
});

describe('verifyNfseSignature (via parseNfseAutorizada) — item 4, F-MAN-1 a', () => {
  it('nota sem assinatura é recusada (E1630)', () => {
    expect(() => parseNfseAutorizada(RAW)).toThrow(/nfse_assinatura_invalida: ausente/);
  });

  it('valor alterado DEPOIS de assinar é recusado (digest não confere)', () => {
    const adulterada = SIGNED.replace('<vServ>150.00</vServ>', '<vServ>1500.00</vServ>');
    expect(() => parseNfseAutorizada(adulterada)).toThrow(/não confere/);
  });

  it('o titular NÃO precisa ser o prestador — quem assina é o sistema gerador (transcrição §6)', () => {
    expect(NFSE_TEST_SIGNER_CNPJ).not.toBe('11222333000181');
    expect(() => parseNfseAutorizada(SIGNED)).not.toThrow();
  });

  it('certificado sem OtherName de CNPJ/CPF é recusado (E1634)', () => {
    const semTitular = signNfseForTest(RAW, { cnpj: undefined });
    expect(() => parseNfseAutorizada(semTitular)).toThrow(/E1634/);
  });

  it('certificado vencido no processamento é recusado (E1632, validade)', () => {
    const vencido = signNfseForTest(RAW, { notBefore: '2020-01-01', notAfter: '2025-12-31' });
    expect(() => parseNfseAutorizada(vencido)).toThrow(/E1632/);
  });
});

describe('compareNfseWithDps + toReleituraJson — itens 3 e 5', () => {
  const autorizada = parseNfseAutorizada(SIGNED);

  it('DPS igual à autorizada → nenhuma divergência, releitura IGUAL', () => {
    const d = compareNfseWithDps(enviada(), autorizada);
    expect(d).toEqual([]);
    expect(toReleituraJson(d).releitura.status).toBe('IGUAL');
  });

  const mutacoes: Array<[string, (e: ReturnType<typeof enviada>) => void, string]> = [
    ['prest.CNPJ', (e) => { e.infDPS.prest.CNPJ = '11444777000161'; }, 'identidade'],
    ['cTribNac', (e) => { e.infDPS.serv.cServ.cTribNac = '060201'; }, 'conteudo'],
    ['dCompet', (e) => { e.infDPS.dCompet = '2026-09-14'; }, 'conteudo'],
    ['vServ', (e) => { e.infDPS.valores.vServPrest.vServ = '150.01'; }, 'conteudo'],
    ['vDescIncond', (e) => { e.infDPS.valores.vDescCondIncond = { vDescIncond: '15.10' }; }, 'conteudo'],
    ['tpRetISSQN', (e) => { e.infDPS.valores.trib.tribMun.tpRetISSQN = 2; }, 'conteudo'],
    ['cLocPrestacao', (e) => { e.infDPS.serv.locPrest.cLocPrestacao = '3304557'; }, 'conteudo'],
    ['toma.doc', (e) => { e.infDPS.toma = { CPF: '98765432100' }; }, 'conteudo'],
  ];
  it.each(mutacoes)('um campo mutado (%s) → exatamente 1 divergência, do grupo certo', (campo, mutar, grupo) => {
    const e = enviada();
    mutar(e);
    const d = compareNfseWithDps(e, autorizada);
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ campo, grupo, tipo: 'diferente' });
  });

  it('campo presente só de um lado (cNBS) → divergência "ausente", nunca silêncio', () => {
    const e = enviada();
    delete e.infDPS.serv.cServ.cNBS;
    expect(compareNfseWithDps(e, autorizada)).toEqual([
      { campo: 'cNBS', grupo: 'conteudo', tipo: 'ausente', enviado: null, autorizado: '126021000' },
    ]);
  });

  it('pAliq só é comparada quando o Luminaris a enviou', () => {
    const e = enviada();
    e.infDPS.valores.trib.tribMun.pAliq = '5.00'; // a DPS autorizada da fixture não tem pAliq (município conveniado)
    expect(compareNfseWithDps(e, autorizada)).toEqual([
      { campo: 'pAliq', grupo: 'conteudo', tipo: 'ausente', enviado: '500', autorizado: null },
    ]);
  });

  it('item 5 — divergência de CPF grava só o nome do campo: o CPF não aparece no resultJson', () => {
    const e = enviada();
    e.infDPS.toma = { CPF: '98765432100' };
    const json = JSON.stringify(toReleituraJson(compareNfseWithDps(e, autorizada)));
    expect(json).toContain('"toma.doc"');
    expect(json).toContain('DIVERGENTE');
    expect(json).not.toContain('98765432100');
    expect(json).not.toContain('12345678909');
  });
});

/**
 * NT 009 (item 2.16) — CST e cClassTrib saíram de `IBSCBS/valores/trib/gIBSCBS` e foram para `IBSCBS/valores/trib`;
 * `gIBSCBS` virou irmão opcional. XMLs fictícios montados pelos XSDs oficiais (`TCRTCInfoTributosIBSCBS` no leiaute
 * antigo, `TCRTCInfoTribIBSCBS` no novo) — NÃO são notas reais do portal.
 */
describe('IBS/CBS nos dois leiautes (NT 009)', () => {
  const FIM_VALORES_DPS = /(<\/valores>)(\s*<\/infDPS>)/;
  const direto = (cst: string, cClassTrib: string) => `<CST>${cst}</CST><cClassTrib>${cClassTrib}</cClassTrib>`;
  const REGULAR = '<gTribRegular><CSTReg>000</CSTReg><cClassTribReg>000001</cClassTribReg></gTribRegular>';

  /** Antigo: `finNFSe` dentro de `IBSCBS`. */
  const antigo = (trib: string) =>
    RAW.replace(
      FIM_VALORES_DPS,
      `$1<IBSCBS><finNFSe>0</finNFSe><cIndOp>030101</cIndOp><indDest>0</indDest><valores><trib>${trib}</trib></valores></IBSCBS>$2`,
    );
  /** Novo: `finNFSe` sobe para `infDPS`, antes de `cLocEmi`; `cNBS` passa para antes de `xDescServ`. */
  const novo = (trib: string) =>
    RAW.replace('<cLocEmi>', '<finNFSe>0</finNFSe><cLocEmi>')
      .replace(/(<xDescServ>.*<\/xDescServ>)\s*(<cNBS>.*<\/cNBS>)/, '$2$1')
      .replace(
        FIM_VALORES_DPS,
        `$1<IBSCBS><cIndOp>030101</cIndOp><indDest>0</indDest><valores><trib>${trib}</trib></valores></IBSCBS>$2`,
      );

  const comparar = (xml: string, cst = '000', cClassTrib = '000001') => {
    const e = enviada();
    e.infDPS.IBSCBS = { valores: { trib: { gIBSCBS: { CST: cst, cClassTrib } } } };
    return compareNfseWithDps(e, parseNfseAutorizada(signNfseForTest(xml)));
  };

  const leiautes: Array<[string, (cst: string, cClassTrib: string) => string]> = [
    ['antigo (dentro de gIBSCBS)', (c, k) => antigo(`<gIBSCBS>${direto(c, k)}</gIBSCBS>`)],
    ['novo, com gIBSCBS irmão', (c, k) => novo(`${direto(c, k)}<gIBSCBS>${REGULAR}</gIBSCBS>`)],
    ['novo, sem gIBSCBS', (c, k) => novo(direto(c, k))],
  ];

  describe.each(leiautes)('%s', (_nome, xml) => {
    it('igual ao enviado → nenhuma divergência', () => {
      expect(comparar(xml('000', '000001'))).toEqual([]);
    });

    it('CST realmente diferente → só a divergência do CST', () => {
      expect(comparar(xml('200', '000001'))).toEqual([
        { campo: 'IBSCBS.CST', grupo: 'conteudo', tipo: 'diferente', enviado: '000', autorizado: '200' },
      ]);
    });

    it('cClassTrib realmente diferente → só a divergência do cClassTrib', () => {
      expect(comparar(xml('000', '000002'))).toEqual([
        { campo: 'IBSCBS.cClassTrib', grupo: 'conteudo', tipo: 'diferente', enviado: '000001', autorizado: '000002' },
      ]);
    });
  });

  // Nenhum dos dois XSDs aceita os campos nos dois lugares: é defesa contra nota fora do esquema.
  it('os dois lugares preenchidos e IGUAIS → nenhuma divergência', () => {
    expect(comparar(novo(`${direto('000', '000001')}<gIBSCBS>${direto('000', '000001')}</gIBSCBS>`))).toEqual([]);
  });

  it.each([
    ['o novo bate com o enviado', '000', '200'],
    ['o antigo bate com o enviado', '200', '000'],
  ])('os dois lugares DIFERENTES (%s) → divergência com os dois valores, sem escolher um', (_n, noTrib, noGrupo) => {
    expect(comparar(novo(`${direto(noTrib, '000001')}<gIBSCBS>${direto(noGrupo, '000001')}</gIBSCBS>`))).toEqual([
      { campo: 'IBSCBS.CST', grupo: 'conteudo', tipo: 'diferente', enviado: '000', autorizado: `trib=${noTrib} | gIBSCBS=${noGrupo}` },
    ]);
  });

  it('cClassTrib diferente entre os dois lugares → divergência com os dois valores', () => {
    expect(comparar(novo(`${direto('000', '000001')}<gIBSCBS>${direto('000', '000002')}</gIBSCBS>`))).toEqual([
      { campo: 'IBSCBS.cClassTrib', grupo: 'conteudo', tipo: 'diferente', enviado: '000001', autorizado: 'trib=000001 | gIBSCBS=000002' },
    ]);
  });

  it('nota sem IBSCBS: sem leitura; enviado → "ausente" nos dois campos; não enviado → nada', () => {
    const nota = parseNfseAutorizada(SIGNED);
    expect(nota.dps).not.toHaveProperty('ibsCbs');
    expect(compareNfseWithDps(enviada(), nota)).toEqual([]);
    expect(comparar(RAW)).toEqual([
      { campo: 'IBSCBS.CST', grupo: 'conteudo', tipo: 'ausente', enviado: '000', autorizado: null },
      { campo: 'IBSCBS.cClassTrib', grupo: 'conteudo', tipo: 'ausente', enviado: '000001', autorizado: null },
    ]);
  });
});
