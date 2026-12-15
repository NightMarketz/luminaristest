import type { LinhaLegal } from '../../../../../legalParameters/public/legalParameter.types';
import { aggregateEligibility } from '../../../../models/regimeEligibility';
import { elegibilidadeRegimeAno } from '../elegibilidadeRegimeAno';
import { CODIGOS_OBRIGACAO_REAL, CODIGOS_VEDACAO_SIMPLES, type EntradaElegibilidade } from '../../models/regimeElegibilidade';

const REAL = 100n;
const linha = (chave: string, valorInt: number): LinhaLegal => ({
  id: chave, tabela: 'SIMPLES_LIMITE', chave, discriminador: null, valorInt, valorTexto: null, valorJson: null,
  fonte: 'LC 123/2006', vigenteDesde: '2018-01-01', vigenteAte: null, status: 'PUBLISHED', supersedesId: null,
});
const LINHAS = [linha('ME', 36_000_000), linha('EPP', 480_000_000), linha('SUBLIMITE', 360_000_000)];

/** Receita igual em cada mês do intervalo, em reais. */
const receita = (ano: number, de: number, ate: number, mensal: number) =>
  Array.from({ length: ate - de + 1 }, (_, i) => [`${ano}-${String(de + i).padStart(2, '0')}`, BigInt(mensal) * REAL] as const);

const tudoNao = <T extends { codigo: string }>(itens: readonly T[]) =>
  Object.fromEntries(itens.map((i) => [i.codigo, 'NAO'])) as Record<T['codigo'], 'NAO'>;

const base = (over: Partial<EntradaElegibilidade> = {}): EntradaElegibilidade => ({
  ano: 2026,
  regimeAtual: 'REAL',
  inicioAtividade: '2015-03',
  receitaMensalPj: new Map(receita(2026, 1, 12, 100_000)),
  competenciaCorte: '2026-12',
  linhas: LINHAS,
  socios: [],
  locacaoImovelProprio: false,
  tetoPresumido: { situacao: 'DENTRO', receitaUsadaCents: 0n, limiteCents: 0n, mesesConsiderados: 12, fonte: 'RAZAO', avisos: [] } as unknown as EntradaElegibilidade['tetoPresumido'],
  lucroRealObrigatorioDeclarado: null,
  declaracaoVedacoes: tudoNao(CODIGOS_VEDACAO_SIMPLES),
  declaracaoObrigacaoReal: tudoNao(CODIGOS_OBRIGACAO_REAL),
  ...over,
});
const teto = (situacao: EntradaElegibilidade['tetoPresumido']['situacao']) => ({ ...base().tetoPresumido, situacao });
const regime = (e: EntradaElegibilidade, r: 'SIMPLES' | 'PRESUMIDO' | 'REAL') => elegibilidadeRegimeAno(e).regimes.find((x) => x.regime === r)!;
const socio = (over: Partial<EntradaElegibilidade['socios'][number]> = {}): EntradaElegibilidade['socios'][number] => ({
  id: 's1', nome: 'Sócio', tipoPessoa: 'PF', residenteBrasil: true, outrasParticipacoes: [], vigente: true, ...over,
});
const outra = { cnpj: '11222333000181', participacaoBp: 5000, empresaNoSimples: false, administrador: false, receitaBrutaAnualCents: 400_000_000 };

describe('aggregateEligibility', () => {
  it('BARRED vence UNVERIFIED, que vence ELIGIBLE; lista vazia é ELIGIBLE', () => {
    expect(aggregateEligibility([])).toBe('ELIGIBLE');
    expect(aggregateEligibility([{ state: 'ELIGIBLE' }, { state: 'UNVERIFIED' }])).toBe('UNVERIFIED');
    expect(aggregateEligibility([{ state: 'UNVERIFIED' }, { state: 'BARRED' }])).toBe('BARRED');
  });
});

describe('elegibilidadeRegimeAno: Simples por receita', () => {
  it('tudo conferido e dentro do limite: os três regimes ELIGIBLE, sem motivo', () => {
    const r = elegibilidadeRegimeAno(base());
    expect(r.year).toBe(2026);
    expect(r.regimes.map((x) => [x.regime, x.state, x.reasons.length])).toEqual([['SIMPLES', 'ELIGIBLE', 0], ['PRESUMIDO', 'ELIGIBLE', 0], ['REAL', 'ELIGIBLE', 0]]);
  });

  it('ano anterior acima da EPP: BARRED desde 1º de janeiro', () => {
    const r = regime(base({ receitaMensalPj: new Map(receita(2025, 1, 12, 400_001)) }), 'SIMPLES');
    expect(r).toMatchObject({ state: 'BARRED', reasons: [{ code: 'LIMITE_EPP_ANO_ANTERIOR', effectiveFrom: '2026-01-01' }] });
  });

  it('ano anterior exatamente no limite não veda', () => {
    expect(regime(base({ receitaMensalPj: new Map(receita(2025, 1, 12, 400_000)) }), 'SIMPLES').state).toBe('ELIGIBLE');
  });

  it('ano anterior de início usa o limite proporcional', () => {
    const e = base({ inicioAtividade: '2025-07', receitaMensalPj: new Map(receita(2025, 7, 12, 400_001)) });
    expect(regime(e, 'SIMPLES').reasons[0].code).toBe('LIMITE_EPP_ANO_ANTERIOR');
  });

  it('excesso acima de 20%: BARRED no mês seguinte ao do excesso', () => {
    // 600 mil/mês: em outubro o acumulado (6,0 mi) passa de 5,76 mi.
    const r = regime(base({ receitaMensalPj: new Map(receita(2026, 1, 12, 600_000)) }), 'SIMPLES');
    expect(r).toMatchObject({ state: 'BARRED', reasons: [{ code: 'EXCESSO_EPP_ACIMA_20', effectiveFrom: '2026-11-01' }] });
  });

  it('excesso acima de 20% só em dezembro: o ano fica ELIGIBLE e o efeito é 1º de janeiro seguinte', () => {
    const r = regime(base({ receitaMensalPj: new Map([['2026-12', 600_000_000n]]) }), 'SIMPLES');
    expect(r).toMatchObject({ state: 'ELIGIBLE', reasons: [{ code: 'EXCESSO_EPP_ACIMA_20', effectiveFrom: '2027-01-01' }] });
  });

  it('excesso de até 20%: ELIGIBLE com exclusão em 1º de janeiro seguinte', () => {
    const r = regime(base({ receitaMensalPj: new Map(receita(2026, 1, 12, 480_000)) }), 'SIMPLES');
    expect(r).toMatchObject({ state: 'ELIGIBLE', reasons: [{ code: 'EXCESSO_EPP_ATE_20', effectiveFrom: '2027-01-01' }] });
  });

  it('receita depois do corte não conta', () => {
    expect(regime(base({ receitaMensalPj: new Map(receita(2026, 1, 12, 600_000)), competenciaCorte: '2026-06' }), 'SIMPLES').reasons).toEqual([]);
  });

  it('ano de início, acima de 20% do proporcional: BARRED retroativo ao início', () => {
    const r = regime(base({ inicioAtividade: '2026-07', receitaMensalPj: new Map(receita(2026, 7, 12, 500_000)) }), 'SIMPLES');
    expect(r).toMatchObject({ state: 'BARRED', reasons: [{ code: 'EXCESSO_INICIO_ATIVIDADE', effectiveFrom: '2026-07-01' }] });
  });

  it('ano de início, até 20% do proporcional: ELIGIBLE, efeito em 1º de janeiro seguinte', () => {
    const r = regime(base({ inicioAtividade: '2026-07', receitaMensalPj: new Map(receita(2026, 7, 12, 480_000)) }), 'SIMPLES');
    expect(r).toMatchObject({ state: 'ELIGIBLE', reasons: [{ code: 'EXCESSO_INICIO_ATIVIDADE', effectiveFrom: '2027-01-01' }] });
  });

  it('sem a linha legal do limite, falha ruidoso', () => {
    expect(() => elegibilidadeRegimeAno(base({ linhas: [] }))).toThrow();
  });
});

describe('elegibilidadeRegimeAno: Simples por cadastro e declaração', () => {
  it.each([
    ['PJ no capital', { tipoPessoa: 'PJ' as const }, 'VEDACAO_SIMPLES_PJ_NO_CAPITAL'],
    ['sócio no exterior', { residenteBrasil: false }, 'VEDACAO_SIMPLES_SOCIO_NO_EXTERIOR'],
    ['participação acima de 10% em empresa fora do Simples', { outrasParticipacoes: [outra] }, 'VEDACAO_SIMPLES_SOCIO_MAIS_DE_10PCT_OUTRA_EMPRESA'],
    ['sócio de outra ME/EPP', { outrasParticipacoes: [{ ...outra, empresaNoSimples: true }] }, 'VEDACAO_SIMPLES_SOCIO_EMPRESARIO_OUTRA_ME_EPP'],
    ['administrador de outra PJ', { outrasParticipacoes: [{ ...outra, participacaoBp: 0, administrador: true }] }, 'VEDACAO_SIMPLES_SOCIO_ADMINISTRADOR_OUTRA_PJ'],
  ])('%s: BARRED', (_n, over, code) => {
    const r = regime(base({ socios: [socio(over)] }), 'SIMPLES');
    expect(r.state).toBe('BARRED');
    expect(r.reasons.map((x) => x.code)).toEqual([code]);
  });

  it('sócio que já saiu não veda', () => {
    expect(regime(base({ socios: [socio({ tipoPessoa: 'PJ', vigente: false })] }), 'SIMPLES').state).toBe('ELIGIBLE');
  });

  it('receita da outra empresa não informada não afirma vedação: UNVERIFIED', () => {
    const r = regime(base({ socios: [socio({ outrasParticipacoes: [{ ...outra, receitaBrutaAnualCents: null }] })] }), 'SIMPLES');
    expect(r.state).toBe('UNVERIFIED');
  });

  it('locação de imóvel próprio: true veda; null fica UNVERIFIED', () => {
    expect(regime(base({ locacaoImovelProprio: true }), 'SIMPLES').state).toBe('BARRED');
    expect(regime(base({ locacaoImovelProprio: null }), 'SIMPLES').state).toBe('UNVERIFIED');
  });

  it('cada vedação por declaração: SIM veda, ausência fica UNVERIFIED', () => {
    for (const v of CODIGOS_VEDACAO_SIMPLES.filter((x) => x.conferencia === 'DECLARACAO')) {
      const sim = regime(base({ declaracaoVedacoes: { ...tudoNao(CODIGOS_VEDACAO_SIMPLES), [v.codigo]: 'SIM' } }), 'SIMPLES');
      expect(sim).toMatchObject({ state: 'BARRED', reasons: [{ code: v.codigo }] });
    }
    expect(regime(base({ declaracaoVedacoes: null }), 'SIMPLES').state).toBe('UNVERIFIED');
  });

  it('F-MU-16: no Simples, declaração ausente conta como conferida; a vedação derivável não', () => {
    const e = base({ regimeAtual: 'SIMPLES', declaracaoVedacoes: null, locacaoImovelProprio: null });
    expect(regime(e, 'SIMPLES').state).toBe('ELIGIBLE');
    expect(regime({ ...e, socios: [socio({ tipoPessoa: 'PJ' })] }, 'SIMPLES').state).toBe('BARRED');
  });
});

describe('elegibilidadeRegimeAno: Presumido e Real', () => {
  it('teto EXCEDIDO: Presumido BARRED e Real obrigatório, sempre ELIGIBLE', () => {
    const e = base({ tetoPresumido: teto('EXCEDIDO') });
    expect(regime(e, 'PRESUMIDO')).toMatchObject({ state: 'BARRED', reasons: [{ code: 'TETO_PRESUMIDO_EXCEDIDO' }] });
    expect(regime(e, 'REAL')).toMatchObject({ state: 'ELIGIBLE', reasons: [{ code: 'OBRIGACAO_REAL_RECEITA_ACIMA_DO_TETO' }] });
  });

  it('teto NAO_CONFERIDO: UNVERIFIED', () => {
    expect(regime(base({ tetoPresumido: teto('NAO_CONFERIDO') }), 'PRESUMIDO')).toMatchObject({ state: 'UNVERIFIED', reasons: [{ code: 'TETO_PRESUMIDO_NAO_CONFERIDO' }] });
  });

  it('Real declarado obrigatório: Presumido BARRED', () => {
    expect(regime(base({ lucroRealObrigatorioDeclarado: true }), 'PRESUMIDO')).toMatchObject({ state: 'BARRED', reasons: [{ code: 'OBRIGACAO_REAL_DECLARADA' }] });
  });

  it('cada inciso II a VII do art. 14 declarado SIM: Presumido BARRED', () => {
    for (const o of CODIGOS_OBRIGACAO_REAL.filter((x) => x.conferencia === 'DECLARACAO')) {
      const e = base({ declaracaoObrigacaoReal: { ...tudoNao(CODIGOS_OBRIGACAO_REAL), [o.codigo]: 'SIM' } });
      expect(regime(e, 'PRESUMIDO')).toMatchObject({ state: 'BARRED', reasons: [{ code: o.codigo }] });
    }
  });

  it('art. 14 II a VII sem declaração: UNVERIFIED, salvo para quem já está no Presumido', () => {
    const e = base({ declaracaoObrigacaoReal: null });
    expect(regime(e, 'PRESUMIDO')).toMatchObject({ state: 'UNVERIFIED', reasons: [{ code: 'OBRIGACAO_REAL_NAO_DECLARADA' }] });
    expect(regime({ ...e, regimeAtual: 'PRESUMIDO' }, 'PRESUMIDO').state).toBe('ELIGIBLE');
    expect(regime(e, 'REAL').state).toBe('ELIGIBLE');
  });
});
