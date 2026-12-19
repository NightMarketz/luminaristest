/**
 * LC 239/2026 (DOU extra de 24/11/2026), arts. 4º e 15: o acréscimo nos percentuais de presunção passa de 10% para 20%, no IRPJ
 * desde 01/01/2027 e na CSLL desde 01/03/2027. Conta à mão nos comentários, em reais.
 *
 * CSLL do T01/2027: a taxa muda no meio do trimestre e a lei não diz como repartir. Com parcela excedente o cálculo recusa.
 */
import { LEGAL_PARAMS_SEED_FILE_LC239_ACRESCIMO, legalParamsSeedRows, tabelaApuracaoSemente } from '@test/helpers/legalParams';
import {
  LC224_TAXA_MUDA_NO_TRIMESTRE,
  apurarPresumidoTrimestral,
  type MemoriaAnterior,
  type PerfilApuracaoPresumido,
  type PeriodoTrimestral,
  type TributoApuracao,
} from '../taxAssessmentCalc';
import { parametroVigente, primeiraVigenciaDe, type TabelaApuracao } from '../taxAssessmentParams';

const semente = tabelaApuracaoSemente();
const R = (reais: number): bigint => BigInt(Math.round(reais * 100));
const PERFIL: PerfilApuracaoPresumido = {
  ecfIndAliqCsll: '1',
  ecfIndRecReceita: '2',
  lc224AcrescimoSuspenso: false,
  lc224LiminarReferencia: null,
  inicioAtividadeEm: null,
  encerramentoAtividadeEm: null,
  prestadoraExclusivaServicos: false,
  declaraNaoProfissaoRegulamentada: false,
};
const LIMINAR = { lc224AcrescimoSuspenso: true, lc224LiminarReferencia: 'proc-1' };
type Resultado = ReturnType<typeof apurarPresumidoTrimestral>;
const v = (r: Resultado, codigo: string): string | undefined => r.memoria.find((m) => m.codigo === codigo)?.valorCents;

function apurar(
  tributo: TributoApuracao,
  ano: number,
  periodo: PeriodoTrimestral,
  servico: bigint,
  anteriores: MemoriaAnterior[] = [],
  perfil: Partial<PerfilApuracaoPresumido> = {},
  tabela: TabelaApuracao = semente,
): Resultado {
  return apurarPresumidoTrimestral({ tabela, ano, periodo, tributo, receitaServicoCents: servico, receitaRevendaCents: 0n, perfil: { ...PERFIL, ...perfil }, anteriores, deducoes: [] });
}

/** O ano em sequência: receita de serviço por trimestre; `perfis` troca o perfil de um trimestre. */
function apurarAno(
  tributo: TributoApuracao,
  ano: number,
  receitas: [number, number, number, number],
  tabela: TabelaApuracao = semente,
  perfis: Partial<Record<PeriodoTrimestral, Partial<PerfilApuracaoPresumido>>> = {},
): Record<PeriodoTrimestral, Resultado> {
  const out = {} as Record<PeriodoTrimestral, Resultado>;
  const anteriores: MemoriaAnterior[] = [];
  (['T01', 'T02', 'T03', 'T04'] as const).forEach((periodo, i) => {
    out[periodo] = apurar(tributo, ano, periodo, R(receitas[i]), [...anteriores], perfis[periodo], tabela);
    anteriores.push({ periodo, memoria: out[periodo].memoria });
  });
  return out;
}

function erroDe(f: () => unknown): unknown {
  try {
    f();
  } catch (e) {
    return e;
  }
  return undefined;
}

describe('LC 239/2026: linhas da tabela', () => {
  it('semente com 2 linhas novas, fonte na lei nova; as de 10% não mudam e o marco da CSLL segue em 01/04/2026', () => {
    expect(legalParamsSeedRows(LEGAL_PARAMS_SEED_FILE_LC239_ACRESCIMO).map((l) => [l.chave, l.valorInt, l.vigenteDesde, l.vigenteAte])).toEqual([
      ['LC224_ACRESCIMO_IRPJ', 2000, '2027-01-01', null],
      ['LC224_ACRESCIMO_CSLL', 2000, '2027-03-01', null],
    ]);
    for (const l of legalParamsSeedRows(LEGAL_PARAMS_SEED_FILE_LC239_ACRESCIMO)) expect(l.fonte).toContain('LC 239/2026 art. 4º');
    expect(primeiraVigenciaDe(semente, 'LC224_ACRESCIMO_CSLL')).toBe('2026-04-01');
    expect(primeiraVigenciaDe(semente, 'LC224_ACRESCIMO_IRPJ')).toBe('2026-01-01');
  });

  it.each([
    ['LC224_ACRESCIMO_IRPJ', '2026-12-31', 1000],
    ['LC224_ACRESCIMO_IRPJ', '2027-01-01', 2000],
    ['LC224_ACRESCIMO_CSLL', '2026-12-31', 1000],
    ['LC224_ACRESCIMO_CSLL', '2027-02-28', 1000],
    ['LC224_ACRESCIMO_CSLL', '2027-03-01', 2000],
    ['LC224_LIMITE_TRIMESTRE_CENTS', '2027-12-31', 125_000_000],
  ] as const)('%s em %s = %i', (chave, data, valor) => {
    expect(parametroVigente(semente, chave, data)).toBe(valor);
  });
});

describe('LC 239/2026: viradas com receita de R$ 2.000.000,00 por trimestre (excedente 750.000)', () => {
  it('2026 inteiro a 10%, com a fonte antiga: base 640.000 + 24.000 = 664.000', () => {
    const irpj = apurarAno('IRPJ', 2026, [2_000_000, 2_000_000, 2_000_000, 2_000_000]);
    // 664.000 × 15% = 99.600; (664.000 − 60.000) × 10% = 60.400
    for (const p of ['T01', 'T02', 'T03', 'T04'] as const) expect([irpj[p].baseCents, irpj[p].devidoCents]).toEqual([R(664_000), R(160_000)]);
    const csll = apurarAno('CSLL', 2026, [2_000_000, 2_000_000, 2_000_000, 2_000_000]);
    expect(csll.T01.baseCents).toBe(R(640_000)); // a CSLL só tem a LC 224 desde 01/04/2026
    for (const p of ['T02', 'T03', 'T04'] as const) expect([csll[p].baseCents, csll[p].devidoCents]).toEqual([R(664_000), R(59_760)]);
    const fonte = [irpj.T04, csll.T04].map((r) => r.memoria.find((m) => m.codigo === 'LC224_ACRESCIMO_SERVICO')!.fonte);
    for (const f of fonte) expect(f).not.toContain('LC 239');
  });

  it('IRPJ do T01/2027 a 20%: base 640.000 + 48.000 = 688.000; devido 103.200 + 62.800 = 166.000', () => {
    const r = apurar('IRPJ', 2027, 'T01', R(2_000_000));
    expect([r.baseCents, r.devidoCents]).toEqual([R(688_000), R(166_000)]);
    expect(r.memoria.find((m) => m.codigo === 'LC224_ACRESCIMO_SERVICO')).toMatchObject({ valorCents: String(R(48_000)), fonte: expect.stringContaining('LC 239/2026') });
  });

  it('CSLL do T02/2027 a 20%: 688.000 × 9% = 61.920', () => {
    const t01 = apurar('CSLL', 2027, 'T01', R(1_250_000));
    const r = apurar('CSLL', 2027, 'T02', R(2_000_000), [{ periodo: 'T01', memoria: t01.memoria }]);
    expect([r.baseCents, r.devidoCents]).toEqual([R(688_000), R(61_920)]);
  });
});

describe('LC 239/2026: CSLL do T01/2027 (taxa muda em 01/03, ponto de lei aberto)', () => {
  it('receita igual ao limite apura normal; 1 centavo acima recusa com 400, dizendo o motivo', () => {
    expect(apurar('CSLL', 2027, 'T01', R(1_250_000)).devidoCents).toBe(R(36_000)); // 400.000 × 9%
    const erro = erroDe(() => apurar('CSLL', 2027, 'T01', R(1_250_000) + 1n));
    expect(erro).toMatchObject({ statusCode: 400, errorCode: LC224_TAXA_MUDA_NO_TRIMESTRE });
    const msg = (erro as Error).message;
    // a tela de avaliação de serviços corta a mensagem em 160 caracteres: o motivo tem de caber antes do corte
    expect(msg.slice(0, 160)).toContain('CSLL do T01/2027 não calculada: o acréscimo da presunção passa de 10% para 20% em 01/03/2027, no meio do trimestre, e a lei não diz como dividir');
    expect(msg).toContain('LC 239/2026');
  });

  it('com liminar não há acréscimo e não trava: 640.000 × 9% = 57.600', () => {
    const r = apurar('CSLL', 2027, 'T01', R(2_000_000), [], LIMINAR);
    expect([r.baseCents, r.devidoCents]).toEqual([R(640_000), R(57_600)]);
  });

  it('o corte vem da linha: sem mudança dentro do trimestre (linha em 01/04) o T01 apura a 10%', () => {
    const emAbril: TabelaApuracao = { ...semente, linhas: semente.linhas.map((l) => (l.vigenteDesde === '2027-03-01' ? { ...l, vigenteDesde: '2027-04-01' } : l)) };
    expect(apurar('CSLL', 2027, 'T01', R(2_000_000), [], {}, emAbril).baseCents).toBe(R(664_000));
  });
});

describe('LC 239/2026: acerto do T04/2027 (§ 5º)', () => {
  // T01 1.250.000, T02 e T03 2.000.000, T04 0: acumulada 5.250.000; excedente anual 250.000 < soma 1.500.000 ⇒ ramo II;
  // excedente' de T02 e T03 = 750.000 × 250/1500 = 125.000 ⇒ a 20%, base' = 640.000 + 8.000 = 648.000
  const receitas: [number, number, number, number] = [1_250_000, 2_000_000, 2_000_000, 0];

  it('sem excedente no T01 o acerto sai: CSLL 2 × (61.920 − 58.320) = 7.200; IRPJ 2 × (166.000 − 156.000) = 20.000', () => {
    expect(v(apurarAno('CSLL', 2027, receitas).T04, 'LC224_ACERTO_T04')).toBe(String(R(7_200)));
    expect(v(apurarAno('IRPJ', 2027, receitas).T04, 'LC224_ACERTO_T04')).toBe(String(R(20_000)));
  });

  it('cada trimestre é recalculado com a taxa dele, não a do T04: com 20% só desde 01/07, T02 devolve 1.800 e T03 3.600', () => {
    // T02 a 10%: 59.760 − (640.000 + 4.000) × 9% = 59.760 − 57.960 = 1.800
    const emJulho: TabelaApuracao = { ...semente, linhas: semente.linhas.map((l) => (l.vigenteDesde === '2027-03-01' ? { ...l, vigenteDesde: '2027-07-01' } : l)) };
    expect(v(apurarAno('CSLL', 2027, receitas, emJulho).T04, 'LC224_ACERTO_T04')).toBe(String(R(5_400)));
  });

  it.each([
    ['ramo I (devolveria tudo)', 0],
    ['ramo III (sem acerto)', 5_000_000],
  ])('T01 com excedente sem liminar na memória ⇒ o T04 também recusa: %s', (_caso, t04) => {
    const semente10: TabelaApuracao = { ...semente, linhas: semente.linhas.filter((l) => l.vigenteDesde !== '2027-03-01') };
    const forjada = apurar('CSLL', 2027, 'T01', R(2_000_000), [], {}, semente10); // confirmada por um cálculo sem a linha nova
    const erro = erroDe(() => apurar('CSLL', 2027, 'T04', R(t04), [{ periodo: 'T01', memoria: forjada.memoria }]));
    expect(erro).toMatchObject({ errorCode: LC224_TAXA_MUDA_NO_TRIMESTRE, message: expect.stringContaining('CSLL do T01/2027') });
  });

  it('liminar só no T01: o T04 apura e o T01, suspenso, não entra no acerto', () => {
    // acumulada 6.000.000; excedente anual 1.000.000 < soma 2.250.000 ⇒ excedente' de T02 e T03 = 750.000 × 1000/2250 = 333.333,33;
    // base' = 640.000 + 333.333,33 × 6,4% = 661.333,33; × 9% = 59.520,00; 2 × (61.920 − 59.520) = 4.800
    const r = apurarAno('CSLL', 2027, [2_000_000, 2_000_000, 2_000_000, 0], semente, { T01: LIMINAR });
    expect(v(r.T04, 'LC224_ACERTO_T04')).toBe(String(R(4_800)));
  });
});
