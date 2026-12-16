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

const socio = (over: Partial<EntradaElegibilidade['socios'][number]> = {}): EntradaElegibilidade['socios'][number] => ({
  id: 's1', nome: 'Sócio', tipoPessoa: 'PF', residenteBrasil: true, outrasParticipacoes: [], vigente: true, ...over,
});

const base = (over: Partial<EntradaElegibilidade> = {}): EntradaElegibilidade => ({
  ano: 2026,
  regimeAtual: 'REAL',
  inicioAtividade: '2015-03',
  receitaMensalPj: new Map(receita(2026, 1, 12, 100_000)),
  competenciaCorte: '2026-12',
  linhas: LINHAS,
  socios: [socio()],
  locacaoImovelProprio: false,
  tetoPresumido: { situacao: 'DENTRO', receitaUsadaCents: 0n, limiteCents: 0n, mesesConsiderados: 12, fonte: 'RAZAO', avisos: [] } as unknown as EntradaElegibilidade['tetoPresumido'],
  lucroRealObrigatorioDeclarado: null,
  declaracaoVedacoes: tudoNao(CODIGOS_VEDACAO_SIMPLES),
  declaracaoObrigacaoReal: tudoNao(CODIGOS_OBRIGACAO_REAL),
  ...over,
});
const teto = (situacao: EntradaElegibilidade['tetoPresumido']['situacao']) => ({ ...base().tetoPresumido, situacao });
const regime = (e: EntradaElegibilidade, r: 'SIMPLES' | 'PRESUMIDO' | 'REAL') => elegibilidadeRegimeAno(e).regimes.find((x) => x.regime === r)!;
const outra = { cnpj: '11222333000181', participacaoBp: 5000, empresaNoSimples: false, beneficiadaLc123: false, administrador: false, receitaBrutaAnualCents: 400_000_000 };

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
    ['sócio de outra ME/EPP', { outrasParticipacoes: [{ ...outra, empresaNoSimples: true, beneficiadaLc123: true }] }, 'VEDACAO_SIMPLES_SOCIO_EMPRESARIO_OUTRA_ME_EPP'],
    ['administrador de outra PJ', { outrasParticipacoes: [{ ...outra, participacaoBp: 0, administrador: true }] }, 'VEDACAO_SIMPLES_SOCIO_ADMINISTRADOR_OUTRA_PJ'],
  ])('%s: BARRED', (_n, over, code) => {
    const r = regime(base({ socios: [socio(over)] }), 'SIMPLES');
    expect(r.state).toBe('BARRED');
    expect(r.reasons.map((x) => x.code)).toEqual([code]);
  });

  it('sócio que já saiu não veda', () => {
    expect(regime(base({ socios: [socio(), socio({ id: 's2', tipoPessoa: 'PJ', vigente: false })] }), 'SIMPLES').state).toBe('ELIGIBLE');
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

  describe('inciso V: o cadastro não prova que a outra empresa está fora das exceções do § 1º', () => {
    const V = 'VEDACAO_SIMPLES_SOCIO_MAIS_DE_10PCT_OUTRA_EMPRESA';
    const socios = [socio({ outrasParticipacoes: [outra] })];
    it.each(['REAL', 'SIMPLES'])('só o cadastro, no %s: UNVERIFIED, com a exceção no detalhe', (regimeAtual) => {
      const r = regime(base({ regimeAtual, socios, declaracaoVedacoes: { ...tudoNao(CODIGOS_VEDACAO_SIMPLES) } }), 'SIMPLES');
      expect(r).toMatchObject({ state: 'UNVERIFIED', reasons: [{ code: V }] });
      expect(r.reasons[0].detail).toContain('art. 15 § 1º');
    });
    it('declarado SIM: BARRED', () => {
      const r = regime(base({ socios, declaracaoVedacoes: { ...tudoNao(CODIGOS_VEDACAO_SIMPLES), [V]: 'SIM' } }), 'SIMPLES');
      expect(r).toMatchObject({ state: 'BARRED', reasons: [{ code: V }] });
    });
  });

  it.each([
    ['nenhum sócio', []],
    ['só sócio que já saiu', [socio({ vigente: false })]],
    ['sócio sem resposta sobre outras empresas', [socio({ outrasParticipacoes: null })]],
  ])('%s: falta de dado é UNVERIFIED, salvo para quem já está no Simples', (_n, socios) => {
    expect(regime(base({ socios }), 'SIMPLES')).toMatchObject({ state: 'UNVERIFIED', reasons: [{ code: 'QUADRO_SOCIETARIO_NAO_INFORMADO' }] });
    expect(regime(base({ socios, regimeAtual: 'SIMPLES' }), 'SIMPLES').state).toBe('ELIGIBLE');
  });

  it.each([
    ['só as empresas de sócios diferentes, juntas, passam: não conferido', ['s1', 's2'], 'UNVERIFIED'],
    ['o mesmo sócio soma todas as empresas dele', ['s1', 's1'], 'BARRED'],
  ])('receita bruta global: %s', (_n, ids, estado) => {
    // 1,2 mi da empresa + 2,0 mi de cada outra: uma não passa de 4,8 mi; as duas passam.
    const de = (cnpj: string) => ({ ...outra, cnpj, empresaNoSimples: true, beneficiadaLc123: true, receitaBrutaAnualCents: 200_000_000 });
    const outras = [de('11222333000181'), de('11444777000161')];
    const socios = ids[0] === ids[1] ? [socio({ outrasParticipacoes: outras })] : ids.map((id, i) => socio({ id, outrasParticipacoes: [outras[i]] }));
    expect(regime(base({ socios }), 'SIMPLES').state).toBe(estado);
  });

  describe('empresa do sócio fora do Simples: a LC 123 fala em beneficiada, optante ou não (inciso IV do art. 15)', () => {
    const IV = 'VEDACAO_SIMPLES_SOCIO_EMPRESARIO_OUTRA_ME_EPP';
    const V = 'VEDACAO_SIMPLES_SOCIO_MAIS_DE_10PCT_OUTRA_EMPRESA';
    const VI = 'VEDACAO_SIMPLES_SOCIO_ADMINISTRADOR_OUTRA_PJ';
    const estados = (...participacoes: Array<Partial<typeof outra> & { beneficiadaLc123?: boolean }>) => {
      const socios = [socio({ outrasParticipacoes: participacoes.map((p) => ({ ...outra, ...p })) })];
      const r = regime(base({ socios }), 'SIMPLES');
      return { state: r.state, ...Object.fromEntries(r.reasons.map((x) => [x.code, x.state])) };
    };
    const semResposta = { beneficiadaLc123: undefined };

    it('ME/EPP não optante, com qualquer percentual: BARRED pelo inciso IV, e só por ele', () => {
      expect(estados({ participacaoBp: 500, beneficiadaLc123: true })).toEqual({ state: 'BARRED', [IV]: 'BARRED' });
      expect(estados({ participacaoBp: 5000, beneficiadaLc123: true })).toEqual({ state: 'BARRED', [IV]: 'BARRED' });
    });

    it('não beneficiada com até 10%: ELIGIBLE', () => {
      expect(estados({ participacaoBp: 1000, beneficiadaLc123: false })).toEqual({ state: 'ELIGIBLE' });
    });

    it('cadastro sem a resposta: UNVERIFIED, nunca BARRED nem ELIGIBLE', () => {
      expect(estados({ ...semResposta, participacaoBp: 500 })).toEqual({ state: 'UNVERIFIED', [IV]: 'UNVERIFIED' });
      expect(estados({ ...semResposta, participacaoBp: 5000 })).toEqual({ state: 'UNVERIFIED', [IV]: 'UNVERIFIED', [V]: 'UNVERIFIED' });
    });

    it.each([0, 1, 1000, 1001, 10000].flatMap((bp) => [[bp, 'PF', false], [bp, 'PF', true], [bp, 'PJ', false], [bp, 'PJ', true]] as const))(
      '%d bp, sócio %s, administrador %s: se a resposta muda o resultado, sem ela nunca é ELIGIBLE',
      (participacaoBp, tipoPessoa, administrador) => {
        // A PJ no capital já barra sozinha: compara os motivos, não só o estado do regime.
        const de = (beneficiadaLc123?: boolean) => {
          const r = regime(base({ socios: [socio({ tipoPessoa, outrasParticipacoes: [{ ...outra, participacaoBp, administrador, beneficiadaLc123 }] })] }), 'SIMPLES');
          return { state: r.state, motivos: r.reasons.filter((x) => ([IV, V] as string[]).includes(x.code)).map((x) => `${x.code}:${x.state}`) };
        };
        const [sim, nao, sem] = [de(true), de(false), de()];
        if (sim.state !== nao.state) expect(sem.state).not.toBe('ELIGIBLE');
        if (sim.motivos.join() !== nao.motivos.join()) expect(sem.motivos).not.toEqual([]);
      },
    );

    it('0% sem a resposta: UNVERIFIED; com ela, BARRED', () => {
      expect(estados({ ...semResposta, participacaoBp: 0 })).toEqual({ state: 'UNVERIFIED', [IV]: 'UNVERIFIED' });
      expect(estados({ participacaoBp: 0, beneficiadaLc123: true })).toEqual({ state: 'BARRED', [IV]: 'BARRED' });
    });

    it('sem a resposta, mas a conta não passa do limite com ela: ELIGIBLE', () => {
      expect(estados({ ...semResposta, participacaoBp: 500, receitaBrutaAnualCents: 100_000_000 })).toEqual({ state: 'ELIGIBLE' });
    });

    it('sem a resposta, a vedação provada por administrador não prova o inciso IV', () => {
      expect(estados({ ...semResposta, participacaoBp: 500, administrador: true })).toEqual({ state: 'BARRED', [IV]: 'UNVERIFIED', [VI]: 'BARRED' });
    });

    it('a receita da empresa sem resposta não prova a vedação de outra participação', () => {
      const optante = { cnpj: '11444777000161', empresaNoSimples: true, beneficiadaLc123: true, receitaBrutaAnualCents: 10_000_000 };
      expect(estados(optante, { ...semResposta, participacaoBp: 500 })).toEqual({ state: 'UNVERIFIED', [IV]: 'UNVERIFIED' });
    });

    it('dois sócios, cada um com empresa sem resposta: só juntas passam do limite, UNVERIFIED', () => {
      const de = (id: string, cnpj: string) => socio({ id, outrasParticipacoes: [{ ...outra, ...semResposta, cnpj, participacaoBp: 500, receitaBrutaAnualCents: 200_000_000 }] });
      expect(regime(base({ socios: [de('s1', '11222333000181'), de('s2', '11444777000161')] }), 'SIMPLES').state).toBe('UNVERIFIED');
    });
  });

  describe('receita de participação que pode ser exceção do § 1º não prova outro inciso, mas também não some', () => {
    const III = 'VEDACAO_SIMPLES_SOCIO_EMPRESARIO_OUTRA_ME_EPP';
    const V = 'VEDACAO_SIMPLES_SOCIO_MAIS_DE_10PCT_OUTRA_EMPRESA';
    const VI = 'VEDACAO_SIMPLES_SOCIO_ADMINISTRADOR_OUTRA_PJ';
    const duvidosa = (reais: number) => ({ ...outra, receitaBrutaAnualCents: reais * 100 });
    const optante = (reais: number | null) => ({ ...outra, cnpj: '11444777000161', empresaNoSimples: true, beneficiadaLc123: true, receitaBrutaAnualCents: reais === null ? null : reais * 100 });
    const administrada = (reais: number) => ({ ...outra, cnpj: '11444777000161', participacaoBp: 0, administrador: true, receitaBrutaAnualCents: reais * 100 });
    const estados = (...socios: EntradaElegibilidade['socios'][number][]) => {
      const r = regime(base({ socios }), 'SIMPLES');
      return { state: r.state, ...Object.fromEntries(r.reasons.map((x) => [x.code, x.state])) };
    };

    // A empresa fatura 1,2 mi; o limite é 4,8 mi.
    it('administrador: só passa do limite com a duvidosa, UNVERIFIED', () => {
      expect(estados(socio({ outrasParticipacoes: [duvidosa(4_500_000), administrada(100_000)] }))).toEqual({ state: 'UNVERIFIED', [V]: 'UNVERIFIED', [VI]: 'UNVERIFIED' });
    });

    it('inciso III: só passa do limite com a duvidosa, UNVERIFIED; sem ela, ELIGIBLE', () => {
      expect(estados(socio({ outrasParticipacoes: [optante(100_000), duvidosa(9_000_000)] }))).toEqual({ state: 'UNVERIFIED', [III]: 'UNVERIFIED', [V]: 'UNVERIFIED' });
      expect(estados(socio({ outrasParticipacoes: [optante(100_000)] }))).toEqual({ state: 'ELIGIBLE' });
    });

    it.each([
      ['administrador', administrada(4_000_000), VI],
      ['inciso III', optante(4_000_000), III],
    ])('%s: sem a duvidosa já passa do limite, BARRED', (_n, certa, codigo) => {
      expect(estados(socio({ outrasParticipacoes: [certa, duvidosa(100_000)] }))).toEqual({ state: 'BARRED', [codigo]: 'BARRED', [V]: 'UNVERIFIED' });
    });

    it('mais de 10% e administrador na mesma empresa: o inciso VI não tem exceção, BARRED', () => {
      expect(estados(socio({ outrasParticipacoes: [{ ...duvidosa(4_000_000), administrador: true }] }))).toEqual({ state: 'BARRED', [V]: 'UNVERIFIED', [VI]: 'BARRED' });
    });

    it('a barra provada de um sócio vence a dúvida de outro, em qualquer ordem', () => {
      const provado = socio({ id: 's1', outrasParticipacoes: [optante(4_000_000)] });
      const emDuvida = socio({ id: 's2', outrasParticipacoes: [{ ...optante(null), cnpj: '11222333000181' }] });
      expect(estados(provado, emDuvida)).toEqual({ state: 'BARRED', [III]: 'BARRED' });
      expect(estados(emDuvida, provado)).toEqual({ state: 'BARRED', [III]: 'BARRED' });
    });
  });

  it('F-MU-16: no Simples, declaração ausente conta como conferida; a vedação derivável não', () => {
    const e = base({ regimeAtual: 'SIMPLES', declaracaoVedacoes: null, locacaoImovelProprio: null });
    expect(regime(e, 'SIMPLES').state).toBe('ELIGIBLE');
    expect(regime({ ...e, socios: [socio({ tipoPessoa: 'PJ' })] }, 'SIMPLES').state).toBe('BARRED');
  });
});

describe('elegibilidadeRegimeAno: vigência das vedações ao Simples (LC 214/2025 e Res. CGSN 183/2025)', () => {
  const noAno = (ano: number, over: Partial<EntradaElegibilidade>) => regime(base({ ano, receitaMensalPj: new Map(), competenciaCorte: `${ano}-12`, ...over }), 'SIMPLES');
  const XXVII = 'VEDACAO_SIMPLES_FILIAL_NO_EXTERIOR';

  it.each([[2024, 'ELIGIBLE'], [2025, 'UNVERIFIED'], [2026, 'BARRED']])('filial no exterior em %i: %s', (ano, estado) => {
    const r = noAno(ano, { declaracaoVedacoes: { ...tudoNao(CODIGOS_VEDACAO_SIMPLES), [XXVII]: 'SIM' } });
    expect(r.state).toBe(estado);
    if (ano === 2025) expect(r.reasons[0].detail).toContain('13/10');
  });

  it('filial no exterior não declarada: até 2024 nem é perguntada', () => {
    const codigos = (ano: number) => noAno(ano, { declaracaoVedacoes: null }).reasons.map((x) => x.code);
    expect(codigos(2024)).not.toContain(XXVII);
    expect(codigos(2025)).toContain(XXVII);
  });

  it.each([[2024, 'UNVERIFIED', 'tributados pelo ISS'], [2025, 'UNVERIFIED', '13/10'], [2026, 'BARRED', 'Locação de imóveis próprios']])(
    'locação de imóvel próprio em %i: %s', (ano, estado, trecho) => {
      const r = noAno(ano, { locacaoImovelProprio: true });
      expect(r.state).toBe(estado);
      expect(r.reasons[0].detail).toContain(trecho);
    });

  it('o detalhe usa a redação do ano', () => {
    const detalhe = (ano: number) => noAno(ano, { socios: [socio({ residenteBrasil: false })] }).reasons[0].detail;
    expect(detalhe(2024)).toBe('Sócio domiciliado no exterior: Sócio');
    expect(detalhe(2025)).toBe('Titular ou sócio domiciliado no exterior: Sócio');
  });

  it('vedação por atividade não declarada mostra a exceção; declarada SIM, não', () => {
    const codigo = 'VEDACAO_SIMPLES_CESSAO_DE_MAO_DE_OBRA';
    const falta = noAno(2026, { declaracaoVedacoes: null }).reasons.find((x) => x.code === codigo)!;
    expect(falta.detail).toContain('art. 15 § 2º');
    expect(falta.detail).toContain('art. 15 § 3º II');
    expect(noAno(2026, { declaracaoVedacoes: { ...tudoNao(CODIGOS_VEDACAO_SIMPLES), [codigo]: 'SIM' } }).reasons[0].detail).toBe('Cessão ou locação de mão de obra');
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

  // O campo do perfil só escolhe o código do DARF: `false` não responde os incisos (o V obriga quem pagou estimativa no ano).
  it.each([null, false])('lucroRealObrigatorioDeclarado = %s não dispensa a declaração por inciso', (lucroRealObrigatorioDeclarado) => {
    const umFaltando = { ...tudoNao(CODIGOS_OBRIGACAO_REAL), OBRIGACAO_REAL_ESTIMATIVA_MENSAL_PAGA: undefined };
    for (const declaracaoObrigacaoReal of [null, umFaltando]) {
      const e = base({ lucroRealObrigatorioDeclarado, declaracaoObrigacaoReal });
      expect(regime(e, 'PRESUMIDO')).toMatchObject({ state: 'UNVERIFIED', reasons: [{ code: 'OBRIGACAO_REAL_NAO_DECLARADA' }] });
      expect(regime({ ...e, regimeAtual: 'PRESUMIDO' }, 'PRESUMIDO').state).toBe('ELIGIBLE');
    }
    expect(regime(base({ lucroRealObrigatorioDeclarado }), 'PRESUMIDO').state).toBe('ELIGIBLE');
  });

  it('lucroRealObrigatorioDeclarado = true: BARRED mesmo sem a declaração por inciso', () => {
    const r = regime(base({ lucroRealObrigatorioDeclarado: true, declaracaoObrigacaoReal: null }), 'PRESUMIDO');
    expect(r).toMatchObject({ state: 'BARRED', reasons: [{ code: 'OBRIGACAO_REAL_DECLARADA' }] });
  });

  it('art. 14 II a VII sem declaração: UNVERIFIED, salvo para quem já está no Presumido', () => {
    const e = base({ declaracaoObrigacaoReal: null });
    expect(regime(e, 'PRESUMIDO')).toMatchObject({ state: 'UNVERIFIED', reasons: [{ code: 'OBRIGACAO_REAL_NAO_DECLARADA' }] });
    expect(regime({ ...e, regimeAtual: 'PRESUMIDO' }, 'PRESUMIDO').state).toBe('ELIGIBLE');
    expect(regime(e, 'REAL').state).toBe('ELIGIBLE');
  });
});
