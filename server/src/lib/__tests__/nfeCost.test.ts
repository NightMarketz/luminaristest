import { readFileSync } from 'fs';
import { join } from 'path';
import { parseNfe } from '../nfe';
import { acquisitionCost, custoBrutoCents, rateio, type CostRegime } from '../nfeCost';

import { LEGAIS_SEMENTE } from '@test/helpers/legalParams';
/**
 * BE-INCR-NFE-COST-REGIME (nó X6) — itens 7, 8, 9, 10, 11 + EMENDA 2026-09-15 (F-X6-3 b, F-X6-7 a).
 * Fixture `purchase-pis-cofins.SYNTHETIC.xml`: emitente CRT=3; item 1 NCM 6302.60.00 CST 01 (TRIBUTADO),
 * item 2 NCM 3305.90.00 CST 01 (MONOFÁSICO pela Lei 10.147 — a tabela manda), item 3 CST 04 (a nota manda).
 * Totais: vProd 183,33 · vDesc 10,00 · vFrete 15,00 · vIPI 5,00 · vICMS 33,00 (18+9+6) → bruto 19333 = vNF.
 *
 * Números esperados calculados À MÃO (oráculo independente do código):
 *   rateio de vDesc 1000 por vProd [10000,5000,3333]: floor(1000·10000/18333)=545, floor(1000·5000/18333)=272, resto 183
 *   rateio de vFrete 1500: 818, 409, 273
 *   base item 1 (defaults: ICMS fora, IPI fora) = 10000 − 545 + 818 − 1800 = 8473
 *   crédito item 1 = round(8473·1,65%)=140 + round(8473·7,6%)=644 → 784
 *   ICMS recuperável do contribuinte = 1800 + 900 + 600 = 3300
 */
const read = (f: string) => readFileSync(join(__dirname, 'fixtures/nfe', f), 'utf8');
const NFE = parseNfe(read('purchase-pis-cofins.SYNTHETIC.xml'), LEGAIS_SEMENTE, { allowHomologacao: true });
const ITENS = NFE.itens.filter((it) => it.indTot !== '0');

const regime = (over: Partial<CostRegime> = {}): CostRegime => ({
  icmsContribuinte: false,
  pisCofinsRegime: 'CUMULATIVO',
  pisCofinsCreditExcludesIcms: true,
  pisCofinsCreditIncludesIpi: false,
  pisCofinsCreditFromSimplesSupplier: false,
  // Lacuna c516: o helper fica com a chave DESLIGADA para os casos do item 7 sem crédito; o DTO liga por padrão (dono 21/11).
  pisCofinsCreditMonofasicoInsumo: false,
  ...over,
});

describe('acquisitionCost — X6 por regime', () => {
  it('parser lê os grupos por item (N, O, Q/S) e emit/CRT', () => {
    expect(NFE.emit.crt).toBe('3');
    expect(ITENS.map((it) => it.vICMSCents)).toEqual([1800, 900, 600]);
    expect(ITENS.map((it) => it.vIPICents)).toEqual([300, 150, 50]);
    expect(ITENS.map((it) => it.cstPis)).toEqual(['01', '01', '04']);
    expect(ITENS.map((it) => it.cstCofins)).toEqual(['01', '01', '04']);
  });

  it('item 7 — não-contribuinte + CUMULATIVO: fórmula de hoje intacta (19333), zero crédito', () => {
    const c = acquisitionCost(NFE, ITENS, regime(), undefined, LEGAIS_SEMENTE);
    expect(c.custoBrutoCents).toBe(19333);
    expect(c.custoEstoqueCents).toBe(19333);
    expect([c.creditoIcmsCents, c.creditoPisCofinsCents]).toEqual([0, 0]);
    expect([c.regimeAplicado, c.pisCofinsAplicado]).toEqual(['NAO_CONTRIBUINTE', 'SEM_CREDITO']);
    expect(c.itens.map((i) => i.classe)).toEqual(['SEM_REGIME', 'SEM_REGIME', 'SEM_REGIME']);
  });

  it('item 8 — contribuinte de ICMS: sai a Σ vICMS dos itens (3300), bruto continua 19333 (passivo)', () => {
    const c = acquisitionCost(NFE, ITENS, regime({ icmsContribuinte: true }), undefined, LEGAIS_SEMENTE);
    expect(c.custoBrutoCents).toBe(19333);
    expect(c.creditoIcmsCents).toBe(3300);
    expect(c.custoEstoqueCents).toBe(16033);
    expect(c.regimeAplicado).toBe('CONTRIBUINTE_ICMS');
  });

  it('item 10/11 — NAO_CUMULATIVO com defaults: crédito só no item TRIBUTADO (784 sobre base 8473); monofásico pela tabela e CST 04 pela nota ficam de fora', () => {
    const c = acquisitionCost(NFE, ITENS, regime({ pisCofinsRegime: 'NAO_CUMULATIVO' }), undefined, LEGAIS_SEMENTE);
    expect(c.pisCofinsAplicado).toBe('NAO_CUMULATIVO');
    expect(c.itens.map((i) => i.classe)).toEqual(['TRIBUTADO', 'MONOFASICO', 'MONOFASICO']);
    expect(c.itens[0].basePisCofinsCents).toBe(8473);
    expect(c.itens[0].creditoPisCofinsCents).toBe(784);
    expect(c.baseCreditoPisCofinsCents).toBe(8473);
    expect(c.creditoPisCofinsCents).toBe(784);
    expect(c.custoEstoqueCents).toBe(19333 - 784);
  });

  // ERRATA 2026-09-25 (triagem P1, STJ Tema 1.373): IPI saiu da base como regra fixa — a flag de IPI não soma mais.
  it('a flag de ICMS muda a base de forma determinística (+1800); a de IPI não soma (regra fixa)', () => {
    const c = acquisitionCost(NFE, ITENS, regime({ pisCofinsRegime: 'NAO_CUMULATIVO', pisCofinsCreditExcludesIcms: false, pisCofinsCreditIncludesIpi: true }), undefined, LEGAIS_SEMENTE);
    expect(c.itens[0].basePisCofinsCents).toBe(8473 + 1800);
  });

  it('fornecedor do Simples (CRT=1) com a flag OFF: crédito 0 + warning; com a flag ON: crédito normal', () => {
    const simples = { ...NFE, emit: { ...NFE.emit, crt: '1' } };
    const off = acquisitionCost(simples, ITENS, regime({ pisCofinsRegime: 'NAO_CUMULATIVO' }), undefined, LEGAIS_SEMENTE);
    expect(off.creditoPisCofinsCents).toBe(0);
    expect(off.pisCofinsAplicado).toBe('SEM_CREDITO');
    expect(off.warnings.join(' ')).toMatch(/Simples Nacional/);
    const on = acquisitionCost(simples, ITENS, regime({ pisCofinsRegime: 'NAO_CUMULATIVO', pisCofinsCreditFromSimplesSupplier: true }), undefined, LEGAIS_SEMENTE);
    expect(on.creditoPisCofinsCents).toBe(784);
  });

  it('item sem grupo Q/S → UNKNOWN: sem crédito e warning nomeando o item (default conservador)', () => {
    const semQ = ITENS.map((it, i) => (i === 0 ? { ...it, cstPis: null, cstCofins: null } : it));
    const c = acquisitionCost(NFE, semQ, regime({ pisCofinsRegime: 'NAO_CUMULATIVO' }), undefined, LEGAIS_SEMENTE);
    expect(c.itens[0].classe).toBe('UNKNOWN');
    expect(c.creditoPisCofinsCents).toBe(0);
    expect(c.warnings.some((w) => /item 1 .*CST ausente/.test(w))).toBe(true);
  });

  it('item 9 — invariante do rateio: Σ custoLiquido_item === custoEstoqueCents e Σ bruto_item === bruto, nos 3 regimes', () => {
    for (const r of [regime(), regime({ icmsContribuinte: true }), regime({ icmsContribuinte: true, pisCofinsRegime: 'NAO_CUMULATIVO' })]) {
      const c = acquisitionCost(NFE, ITENS, r, undefined, LEGAIS_SEMENTE);
      expect(c.itens.reduce((a, i) => a + i.custoLiquidoCents, 0)).toBe(c.custoEstoqueCents);
      expect(c.itens.reduce((a, i) => a + i.custoBrutoCents, 0)).toBe(c.custoBrutoCents);
    }
  });

  // ── Teste-guarda da Fase 1 (RACIOCINIO-ORDEM-POS-CONTADOR-2026-09-23): instrumentado em 25/09 (#379), verde desde a
  // correção de 25/09 (F-PC-1 → b, F-PC-2 → a). Fonte do esperado: TRIAGEM-RESPOSTA-CONTADOR-2026-09-23.md.
  // Base/crédito esperados = o oráculo à mão do cabeçalho (8473 / 784).
  const naoCumul = regime({ pisCofinsRegime: 'NAO_CUMULATIVO' });
  const comCstNoItem1 = (cst: string) => ITENS.map((it, i) => (i === 0 ? { ...it, cstPis: cst, cstCofins: cst } : it));

  it('GAP C-1 — NCM fora da tabela + CST 04 na nota: o NCM decide → TRIBUTADO (crédito 784) + alerta de CST divergente (triagem P5)', () => {
    const c = acquisitionCost(NFE, comCstNoItem1('04'), naoCumul, undefined, LEGAIS_SEMENTE);
    expect({ classe: c.itens[0].classe, credito: c.itens[0].creditoPisCofinsCents, alertaCst04: c.warnings.some((w) => /item 1\b.*CST 04/.test(w)) })
      .toEqual({ classe: 'TRIBUTADO', credito: 784, alertaCst04: true });
  });

  it('GAP C-3 — NCM comum + CST 02: crédito 1,65% + 7,6% sobre base sem ICMS e sem IPI (8473 → 784), alerta mantido (triagem item 8)', () => {
    const c = acquisitionCost(NFE, comCstNoItem1('02'), naoCumul, undefined, LEGAIS_SEMENTE);
    expect({ base: c.itens[0].basePisCofinsCents, credito: c.itens[0].creditoPisCofinsCents, alertaCst02: c.warnings.some((w) => /item 1\b.*CST 02/.test(w)) })
      .toEqual({ base: 8473, credito: 784, alertaCst02: true });
  });

  it('GAP IPI-BASE — vIPI > 0: IPI fora da base do crédito como regra FIXA, mesmo com a flag ligada (STJ Tema 1.373, triagem P1)', () => {
    const c = acquisitionCost(NFE, ITENS, regime({ pisCofinsRegime: 'NAO_CUMULATIVO', pisCofinsCreditIncludesIpi: true }), undefined, LEGAIS_SEMENTE);
    expect(c.itens[0].basePisCofinsCents).toBe(8473);
  });

  it('custoBrutoCents e rateio — helpers puros', () => {
    expect(custoBrutoCents(NFE.totais)).toBe(19333);
    expect(rateio(1000, [10000, 5000, 3333])).toEqual([545, 272, 183]);
    expect(rateio(1500, [10000, 5000, 3333])).toEqual([818, 409, 273]);
    expect(rateio(7, [0, 0])).toEqual([0, 7]);
  });
});

/**
 * ITEM-DESTINATION (BRIEF itens 4–8 + EMENDA 29/09 item 21). Mesmo fixture: item 1 TRIBUTADO (vICMS 1800,
 * crédito PIS/COFINS 784 sobre base 8473), item 2 MONOFÁSICO pela tabela de NCM (CST 01), item 3 CST 04.
 */
describe('acquisitionCost — destinação por item (ITEM-DESTINATION)', () => {
  const real = regime({ icmsContribuinte: true, pisCofinsRegime: 'NAO_CUMULATIVO' });
  const dest = (m: Record<number, 'REVENDA' | 'INSUMO_SERVICO' | 'IMOBILIZADO'>) => new Map(Object.entries(m).map(([k, v]) => [Number(k), v]));

  it('item 4 — destinos todo REVENDA dá saída IDÊNTICA à chamada sem destinos (igualdade profunda), nos 3 regimes', () => {
    for (const r of [regime(), regime({ icmsContribuinte: true }), real]) {
      expect(acquisitionCost(NFE, ITENS, r, dest({ 1: 'REVENDA', 2: 'REVENDA', 3: 'REVENDA' }), LEGAIS_SEMENTE)).toEqual(acquisitionCost(NFE, ITENS, r, undefined, LEGAIS_SEMENTE));
    }
    const c = acquisitionCost(NFE, ITENS, real, undefined, LEGAIS_SEMENTE);
    expect(c.itens.map((i) => i.destination)).toEqual(['REVENDA', 'REVENDA', 'REVENDA']);
    expect(c.custoInsumoCents).toBe(0);
  });

  it('item 5 — contribuinte: INSUMO_SERVICO não credita o vICMS (fica no custo); a mesma nota como REVENDA credita', () => {
    const r = regime({ icmsContribuinte: true });
    const revenda = acquisitionCost(NFE, ITENS, r, undefined, LEGAIS_SEMENTE);
    const insumo = acquisitionCost(NFE, ITENS, r, dest({ 1: 'INSUMO_SERVICO' }), LEGAIS_SEMENTE);
    expect(revenda.itens[0].creditoIcmsCents).toBe(1800);
    expect(insumo.itens[0].creditoIcmsCents).toBe(0);
    expect(insumo.itens[0].custoLiquidoCents - revenda.itens[0].custoLiquidoCents).toBe(1800);
    expect(insumo.creditoIcmsCents).toBe(3300 - 1800);
    expect(insumo.custoInsumoCents).toBe(insumo.itens[0].custoLiquidoCents);
  });

  it('item 6 — PIS/COFINS de insumo TRIBUTADO: mesma base e mesmo crédito da REVENDA (784 sobre 8473)', () => {
    const r = regime({ pisCofinsRegime: 'NAO_CUMULATIVO' });
    const insumo = acquisitionCost(NFE, ITENS, r, dest({ 1: 'INSUMO_SERVICO' }), LEGAIS_SEMENTE);
    expect(insumo.itens[0].basePisCofinsCents).toBe(8473);
    expect(insumo.itens[0].creditoPisCofinsCents).toBe(784);
    expect(insumo.itens[0].creditoPisCofinsCents).toBe(acquisitionCost(NFE, ITENS, r, undefined, LEGAIS_SEMENTE).itens[0].creditoPisCofinsCents);
  });

  it('item 7, chave c516 desligada — insumo MONOFÁSICO: crédito 0 + warning que cita a chave e o art. 178; REVENDA monofásica segue 0 sem esse warning', () => {
    const r = regime({ pisCofinsRegime: 'NAO_CUMULATIVO' });
    const insumo = acquisitionCost(NFE, ITENS, r, dest({ 2: 'INSUMO_SERVICO', 3: 'INSUMO_SERVICO' }), LEGAIS_SEMENTE);
    expect(insumo.itens[1].classe).toBe('MONOFASICO');
    expect([insumo.itens[1].creditoPisCofinsCents, insumo.itens[2].creditoPisCofinsCents]).toEqual([0, 0]);
    expect(insumo.warnings.filter((w) => /insumo monofásico/.test(w))).toHaveLength(2);
    expect(insumo.warnings.join(' ')).toMatch(/item 2 \(.+\): insumo monofásico .*chave do perfil fiscal está desligada.*art\. 178/);
    const revenda = acquisitionCost(NFE, ITENS, r, undefined, LEGAIS_SEMENTE);
    expect([revenda.itens[1].creditoPisCofinsCents, revenda.itens[2].creditoPisCofinsCents]).toEqual([0, 0]);
    expect(revenda.warnings.join(' ')).not.toMatch(/insumo monofásico/);
  });

  // Review #461 (achado 3): um `it` por ramo de CST (item 7). Com a chave c516 desligada os três dão crédito 0.
  it('item 7, chave c516 desligada — insumo MONOFÁSICO por NCM com CST 02: crédito 0 + warning', () => {
    const itens = ITENS.map((it) => (it.nItem === 2 ? { ...it, cstPis: '02', cstCofins: '02' } : it));
    const c = acquisitionCost(NFE, itens, regime({ pisCofinsRegime: 'NAO_CUMULATIVO' }), dest({ 2: 'INSUMO_SERVICO' }), LEGAIS_SEMENTE);
    expect(c.itens[1].classe).toBe('MONOFASICO');
    expect(c.itens[1].creditoPisCofinsCents).toBe(0);
    expect(c.warnings.join(' ')).toMatch(/item 2 \(.+\): insumo monofásico/);
  });

  // Lacuna L-20261120-224253-c516 (D-5 de 10/10 reaberta pelo dono em 21/11, padrão LIGADO): IN RFB 2.121/2022 art. 178 —
  // a vedação do art. 160 I não se aplica ao produto do art. 60 (monofásico por NCM) usado como insumo, "desde que em alguma
  // etapa anterior [...] tenha havido o pagamento"; SC Cosit 496/2017 e 16/2024: percentual BÁSICO (1,65% + 7,6%), inclusive
  // na compra do distribuidor (CST 04/06). À mão, item 2 (NCM 3305.90, vProd 5000): base = 5000 − 272 (vDesc) + 409 (vFrete)
  // − 900 (ICMS) = 4237; PIS round(4237·1,65%) = 70; COFINS round(4237·7,6%) = 322 → 392.
  it('lacuna c516 — insumo MONOFÁSICO por NCM (3305.90, CST 04) no não cumulativo com a chave ligada credita 9,25% (392 sobre 4237); desligada 0; cumulativo 0; monofásico só pelo CST da nota segue 0', () => {
    const itens = ITENS.map((it) => (it.nItem === 2 ? { ...it, cstPis: '04', cstCofins: '04' } : it.nItem === 1 ? { ...it, cstPis: '06', cstCofins: '06' } : it));
    const destinos = dest({ 1: 'INSUMO_SERVICO', 2: 'INSUMO_SERVICO' });
    const ligada = acquisitionCost(NFE, itens, regime({ pisCofinsRegime: 'NAO_CUMULATIVO', pisCofinsCreditMonofasicoInsumo: true }), destinos, LEGAIS_SEMENTE);
    const desligada = acquisitionCost(NFE, itens, regime({ pisCofinsRegime: 'NAO_CUMULATIVO', pisCofinsCreditMonofasicoInsumo: false }), destinos, LEGAIS_SEMENTE);
    const presumido = acquisitionCost(NFE, itens, regime({ pisCofinsRegime: 'CUMULATIVO', pisCofinsCreditMonofasicoInsumo: true }), destinos, LEGAIS_SEMENTE);
    expect(ligada.itens[1].classe).toBe('MONOFASICO');
    expect(desligada.itens[1].creditoPisCofinsCents).toBe(0);
    expect(presumido.itens[1].creditoPisCofinsCents).toBe(0);
    // item 1: NCM fora da tabela, MONOFASICO só pelo CST 06 da nota — o art. 178 alcança o produto do art. 60 (NCM), não o CST.
    expect(ligada.itens[0].creditoPisCofinsCents).toBe(0);
    expect(ligada.itens.reduce((a, i) => a + i.custoLiquidoCents, 0)).toBe(ligada.custoEstoqueCents);
    expect({ base: ligada.itens[1].basePisCofinsCents, pis: ligada.itens[1].creditoPisCents, cofins: ligada.itens[1].creditoCofinsCents, total: ligada.itens[1].creditoPisCofinsCents })
      .toEqual({ base: 4237, pis: 70, cofins: 322, total: 392 });
  });

  // Guarda do padrão de produção (chave c516 LIGADA, revisor #1301 A1): o `regime()` do helper nasce com a chave desligada,
  // então sem este caso nada provava que a chave só vale para INSUMO_SERVICO (BRIEF ITEM-DESTINATION item 7: "REVENDA +
  // MONOFASICO segue com crédito 0 em qualquer CST"). Sabotagem: tirar `insumo &&` de `monofasicoNcmInsumo` em nfeCost.ts
  // faz a REVENDA e o IMOBILIZADO creditarem 392 e este teste ficar vermelho.
  it('lacuna c516 — chave LIGADA: monofásico por NCM só credita como INSUMO_SERVICO; REVENDA e IMOBILIZADO (em qualquer CST), cumulativo e Simples seguem 0', () => {
    const ligada = (over: Partial<CostRegime>) => regime({ pisCofinsRegime: 'NAO_CUMULATIVO', pisCofinsCreditMonofasicoInsumo: true, ...over });
    const comCst = (cst: string) => ITENS.map((it) => (it.nItem === 2 ? { ...it, cstPis: cst, cstCofins: cst } : it));
    for (const cst of ['01', '02', '04', '06']) {
      const itens = comCst(cst);
      const insumo = acquisitionCost(NFE, itens, ligada({}), dest({ 2: 'INSUMO_SERVICO' }), LEGAIS_SEMENTE);
      expect([insumo.itens[1].classe, insumo.itens[1].creditoPisCofinsCents]).toEqual(['MONOFASICO', 392]);
      for (const destino of [undefined, dest({ 2: 'REVENDA' }), dest({ 2: 'IMOBILIZADO' })]) {
        const c = acquisitionCost(NFE, itens, ligada({}), destino, LEGAIS_SEMENTE);
        expect([c.itens[1].classe, c.itens[1].creditoPisCofinsCents, c.itens[1].basePisCofinsCents]).toEqual(['MONOFASICO', 0, 0]);
        expect(c.warnings.join(' ')).not.toMatch(/insumo monofásico/);
      }
    }
    for (const r of [ligada({ pisCofinsRegime: 'CUMULATIVO' }), ligada({ pisCofinsRegime: 'SIMPLES' })]) {
      const c = acquisitionCost(NFE, ITENS, r, dest({ 1: 'INSUMO_SERVICO', 2: 'INSUMO_SERVICO', 3: 'INSUMO_SERVICO' }), LEGAIS_SEMENTE);
      expect([c.creditoPisCofinsCents, c.itens[1].creditoPisCofinsCents]).toEqual([0, 0]);
    }
  });

  it('item 8 — Σ custoLiquido === custoEstoqueCents com destinações mistas; no SIMPLES e no CUMULATIVO a destinação não muda crédito', () => {
    const mix = dest({ 1: 'INSUMO_SERVICO', 2: 'REVENDA', 3: 'INSUMO_SERVICO' });
    const c = acquisitionCost(NFE, ITENS, real, mix, LEGAIS_SEMENTE);
    expect(c.itens.reduce((a, i) => a + i.custoLiquidoCents, 0)).toBe(c.custoEstoqueCents);
    expect(c.custoInsumoCents).toBe(c.itens[0].custoLiquidoCents + c.itens[2].custoLiquidoCents);
    for (const r of [regime({ pisCofinsRegime: 'SIMPLES' }), regime({ pisCofinsRegime: 'CUMULATIVO' })]) {
      const m = acquisitionCost(NFE, ITENS, r, mix, LEGAIS_SEMENTE);
      expect([m.creditoIcmsCents, m.creditoPisCofinsCents]).toEqual([0, 0]);
      expect(m.custoEstoqueCents).toBe(acquisitionCost(NFE, ITENS, r, undefined, LEGAIS_SEMENTE).custoEstoqueCents);
    }
  });

  it('EMENDA item 21 (decisão do dono 02/10) — IMOBILIZADO credita como hoje (mesmo ramo da REVENDA); só o rótulo muda', () => {
    const imob = acquisitionCost(NFE, ITENS, real, dest({ 1: 'IMOBILIZADO' }), LEGAIS_SEMENTE);
    const hoje = acquisitionCost(NFE, ITENS, real, undefined, LEGAIS_SEMENTE);
    expect(imob.itens[0]).toEqual({ ...hoje.itens[0], destination: 'IMOBILIZADO' });
    expect(imob.custoInsumoCents).toBe(0);
  });
});

// Verificação legal 17/10 (dossiê verif-2026-10-17-pis-cofins, item 9): a tabela de NCM farmacêutico seguia a TIPI de 2011
// (Lei 10.147 art. 1º). A IN RFB 2.121/2022 art. 452 (vigente) usa a TIPI atual: vacina 3002.41 era TRIBUTADO e creditava.
describe('acquisitionCost — NCM farmacêutico da TIPI vigente (IN RFB 2.121/2022 art. 452)', () => {
  it('NF-e de compra com vacina NCM 3002.41.29 e CST 01 no Real → MONOFASICO, crédito 0 (era 784, crédito indevido)', () => {
    const vacina = ITENS.map((it, i) => (i === 0 ? { ...it, ncm: '30024129', cstPis: '01', cstCofins: '01' } : it));
    const c = acquisitionCost(NFE, vacina, regime({ pisCofinsRegime: 'NAO_CUMULATIVO' }), undefined, LEGAIS_SEMENTE);
    expect({ classe: c.itens[0].classe, credito: c.itens[0].creditoPisCofinsCents, total: c.creditoPisCofinsCents }).toEqual({ classe: 'MONOFASICO', credito: 0, total: 0 });
  });
});
