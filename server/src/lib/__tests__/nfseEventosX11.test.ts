/**
 * BE-INCR-DFE-EVENTOS (nó X11, PR-1) — leitores: item 10 (`subst` na NFS-e autorizada, Anexo I [113]–[116]) e item 8
 * (XML de `e105102` no cancelamento manual). Fixtures fictícias assinadas na hora com a chave de teste.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { parseNfseAutorizada } from '../nfse';
import { parseEventoCancelamento, parseEventoNfseManual } from '../nfseEvento';
import { signNfseEventoForTest, signNfseForTest } from '@test/helpers/nfeSignature';

const RAW = readFileSync(join(__dirname, 'fixtures', 'nfse', 'nfse-autorizada-web.SYNTHETIC.xml'), 'utf8');
const CH_ORIGINAL = '3550308221122233300018100000000000' + '4126091234567890';

/** CNPJ alfanumérico fictício (exemplo da IN RFB 2.119, Anexo XV); a posição 21 da chave é a letra "E". */
const CH_ALFA = '35503082212ABC34501DE35000000000004226091234567890';
/** Letra nas posições 7, 8 e 9, minúscula, 49 e 51 posições. */
/** Layout 1.02: código aleatório (46 a 49) com letra, com CNPJ alfanumérico e com CNPJ numérico. */
const CH_V102 = ['35503082212ABC34501DE350000000000000261200001A1B27', '355030822112223330001810000000000000261200001A1B27'];
const CH_RUINS = [
  ...[7, 8, 9].map((p) => CH_ALFA.slice(0, p - 1) + 'A' + CH_ALFA.slice(p)),
  CH_ALFA.toLowerCase(),
  CH_ALFA.slice(0, -1),
  `${CH_ALFA}0`,
];

function comSubst(raw: string, subst: string): string {
  return raw.replace('<cLocEmi>3550308</cLocEmi>', `<cLocEmi>3550308</cLocEmi>${subst}`);
}

describe('item 10 — ParsedNfse.dps.subst', () => {
  it('sem o grupo: subst ausente', () => {
    expect(parseNfseAutorizada(signNfseForTest(RAW)).dps.subst).toBeUndefined();
  });

  it('com o grupo: chSubstda, cMotivo (string de 2) e xMotivo lidos de infDPS/subst', () => {
    const xml = comSubst(
      RAW,
      `<subst><chSubstda>${CH_ORIGINAL}</chSubstda><cMotivo>99</cMotivo><xMotivo>valor do servico corrigido</xMotivo></subst>`,
    );
    expect(parseNfseAutorizada(signNfseForTest(xml)).dps.subst).toEqual({
      chSubstda: CH_ORIGINAL,
      cMotivo: '99',
      xMotivo: 'valor do servico corrigido',
    });
  });

  it('com o grupo sem xMotivo (0-1): só chave e motivo', () => {
    const xml = comSubst(RAW, `<subst><chSubstda>${CH_ORIGINAL}</chSubstda><cMotivo>01</cMotivo></subst>`);
    expect(parseNfseAutorizada(signNfseForTest(xml)).dps.subst).toEqual({ chSubstda: CH_ORIGINAL, cMotivo: '01' });
  });

  it('chSubstda com CNPJ alfanumérico → lida; fora do formato → nfse_invalida', () => {
    const ler = (ch: string) =>
      parseNfseAutorizada(signNfseForTest(comSubst(RAW, `<subst><chSubstda>${ch}</chSubstda><cMotivo>01</cMotivo></subst>`)));
    for (const ch of [CH_ALFA, ...CH_V102]) expect(ler(ch).dps.subst).toEqual({ chSubstda: ch, cMotivo: '01' });
    for (const ch of CH_RUINS) expect(() => ler(ch)).toThrow(/chSubstda .* fora do formato/);
  });

  it('cMotivo fora do TSCodJustSubst → nfse_invalida', () => {
    const xml = comSubst(RAW, `<subst><chSubstda>${CH_ORIGINAL}</chSubstda><cMotivo>1</cMotivo></subst>`);
    expect(() => parseNfseAutorizada(signNfseForTest(xml))).toThrow(/TSCodJustSubst/);
  });
});

describe('infNFSe/@Id com CNPJ alfanumérico', () => {
  const ler = (ch: string) => parseNfseAutorizada(signNfseForTest(RAW.replace(/Id="NFS\d{50}"/, `Id="NFS${ch}"`)));

  it('a chave sai inteira, com as letras', () => {
    for (const ch of [CH_ALFA, ...CH_V102]) expect(ler(ch).chaveAcesso).toBe(ch);
  });

  it('fora do formato → nfse_invalida', () => {
    for (const ch of CH_RUINS) expect(() => ler(ch)).toThrow(/infNFSe\/@Id .* fora do formato/);
    const semNfs = RAW.replace(/Id="NFS\d{50}"/, `Id="DPS${CH_ALFA}"`);
    expect(() => parseNfseAutorizada(signNfseForTest(semNfs))).toThrow(/infNFSe\/@Id .* fora do formato/);
  });
});

describe('chNFSe do evento com CNPJ alfanumérico', () => {
  const evento = (ch: string) =>
    signNfseEventoForTest(
      '<?xml version="1.0" encoding="UTF-8"?><evento xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.01">' +
        `<infEvento Id="EVT${ch}101101001"><verAplic>SefinNac</verAplic><ambGer>2</ambGer><nSeqEvento>001</nSeqEvento>` +
        '<dhProc>2026-09-16T10:00:00-03:00</dhProc><nDFSe>88</nDFSe><pedRegEvento versao="1.01">' +
        `<infPedReg Id="PRE${ch}101101"><tpAmb>1</tpAmb><verAplic>SefinNac</verAplic>` +
        `<dhEvento>2026-09-16T09:59:00-03:00</dhEvento><CNPJAutor>12ABC34501DE35</CNPJAutor><chNFSe>${ch}</chNFSe>` +
        '<e101101><xDesc>Cancelamento de NFS-e</xDesc><cMotivo>1</cMotivo><xMotivo>erro na emissao da nota</xMotivo></e101101>' +
        '</infPedReg></pedRegEvento></infEvento></evento>',
    );

  it.each([
    ['parseEventoCancelamento', parseEventoCancelamento],
    ['parseEventoNfseManual', parseEventoNfseManual],
  ] as const)('%s: chave lida com as letras; fora do formato → recusa', (_nome, ler) => {
    for (const ch of [CH_ALFA, ...CH_V102]) expect(ler(evento(ch)).chNFSe).toBe(ch);
    for (const ch of CH_RUINS) expect(() => ler(evento(ch))).toThrow(/chNFSe .* fora do formato/);
  });
});

describe('item 8 — XML de e105102 no cancelamento manual', () => {
  const evento = (grupo: string) =>
    signNfseEventoForTest(
      '<?xml version="1.0" encoding="UTF-8"?><evento xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.01">' +
        `<infEvento Id="EVT${'1'.repeat(59)}"><verAplic>SefinNac</verAplic><ambGer>2</ambGer><nSeqEvento>001</nSeqEvento>` +
        '<dhProc>2026-09-16T10:00:00-03:00</dhProc><nDFSe>88</nDFSe><pedRegEvento versao="1.01">' +
        `<infPedReg Id="PRE${'2'.repeat(56)}"><tpAmb>1</tpAmb><verAplic>SefinNac</verAplic>` +
        `<dhEvento>2026-09-16T09:59:00-03:00</dhEvento><CNPJAutor>11222333000181</CNPJAutor><chNFSe>${CH_ORIGINAL}</chNFSe>` +
        `${grupo}</infPedReg></pedRegEvento></infEvento></evento>`,
    );

  it('e105102 (sem e101101) → mensagem "registre pela substituição"', () => {
    const xml = evento(
      `<e105102><xDesc>Cancelamento de NFS-e por Substituicao</xDesc><cMotivo>01</cMotivo><chSubstituta>${'9'.repeat(50)}</chSubstituta></e105102>`,
    );
    expect(() => parseEventoCancelamento(xml)).toThrow('é um cancelamento por substituição (e105102) — registre pela substituição');
  });

  it('nenhum dos dois → a mensagem antiga continua', () => {
    expect(() => parseEventoCancelamento(evento('<e999999/>'))).toThrow(/não é um cancelamento \(e101101 ausente\)/);
  });
});

describe('X11 PR-3 (item 20) — parseEventoNfseManual: e101101 | e101103 | e105104 | e105105 (XSD 1.01 tiposEventos)', () => {
  const evento = (grupo: string) =>
    signNfseEventoForTest(
      '<?xml version="1.0" encoding="UTF-8"?><evento xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.01">' +
        `<infEvento Id="EVT${'1'.repeat(59)}"><verAplic>SefinNac</verAplic><ambGer>2</ambGer><nSeqEvento>001</nSeqEvento>` +
        '<dhProc>2026-11-06T16:00:00-03:00</dhProc><nDFSe>88</nDFSe><pedRegEvento versao="1.01">' +
        `<infPedReg Id="PRE${'2'.repeat(56)}"><tpAmb>1</tpAmb><verAplic>SefinNac</verAplic>` +
        `<dhEvento>2026-11-06T15:59:00-03:00</dhEvento><CNPJAutor>11222333000181</CNPJAutor><chNFSe>${CH_ORIGINAL}</chNFSe>` +
        `${grupo}</infPedReg></pedRegEvento></infEvento></evento>`,
    );
  const MOTIVO = 'servico nao foi prestado ao cliente';
  const resposta = (tipo: string, cMotivo: string) =>
    `<${tipo}><xDesc>x</xDesc><CPFAgTrib>12345678909</CPFAgTrib><nProcAdm>2026000123</nProcAdm><cMotivo>${cMotivo}</cMotivo><xMotivo>${MOTIVO}</xMotivo></${tipo}>`;

  it('e101103: cMotivo 1|2|9 (TSCodJustAnaliseFiscalCanc) e xMotivo', () => {
    expect(parseEventoNfseManual(evento(`<e101103><xDesc>x</xDesc><cMotivo>2</cMotivo><xMotivo>${MOTIVO}</xMotivo></e101103>`))).toEqual({
      tipo: 'e101103', chNFSe: CH_ORIGINAL, cMotivo: 2, xMotivo: MOTIVO, dhProc: '2026-11-06T16:00:00-03:00',
    });
  });

  it('e105104: cMotivo 1; o CPFAgTrib e o nProcAdm não saem do leitor (PII)', () => {
    const r = parseEventoNfseManual(evento(resposta('e105104', '1')));
    expect(r).toEqual({ tipo: 'e105104', chNFSe: CH_ORIGINAL, cMotivo: 1, xMotivo: MOTIVO, dhProc: '2026-11-06T16:00:00-03:00' });
    expect(JSON.stringify(r)).not.toContain('12345678909');
  });

  it('e105105: cMotivo 1 indeferido | 2 sem análise de mérito', () => {
    expect(parseEventoNfseManual(evento(resposta('e105105', '2')))).toMatchObject({ tipo: 'e105105', cMotivo: 2 });
  });

  it.each([
    ['e105104', '2'],
    ['e105105', '9'],
    ['e101103', '3'],
  ])('%s com cMotivo %s fora do domínio do XSD → nfse_evento_invalido', (tipo, c) => {
    const grupo = tipo === 'e101103' ? `<e101103><xDesc>x</xDesc><cMotivo>${c}</cMotivo><xMotivo>${MOTIVO}</xMotivo></e101103>` : resposta(tipo, c);
    expect(() => parseEventoNfseManual(evento(grupo))).toThrow(new RegExp(`cMotivo "${c}" do ${tipo}`));
  });

  it('e101101 segue lido como antes', () => {
    expect(parseEventoNfseManual(evento(`<e101101><xDesc>x</xDesc><cMotivo>9</cMotivo><xMotivo>${MOTIVO}</xMotivo></e101101>`))).toMatchObject({ tipo: 'e101101', cMotivo: 9 });
  });

  it('e105102 → "registre pela substituição"; grupo desconhecido → mensagem com os 4 esperados', () => {
    expect(() => parseEventoNfseManual(evento('<e105102><xDesc>x</xDesc></e105102>'))).toThrow(/registre pela substituição/);
    expect(() => parseEventoNfseManual(evento('<e999999/>'))).toThrow(/e101101 \| e101103 \| e105104 \| e105105/);
  });
});
