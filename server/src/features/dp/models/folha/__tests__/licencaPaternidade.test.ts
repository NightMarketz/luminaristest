/**
 * BE-INCR-DP-PATERNIDADE PR-2 itens 8 a 14 — a licença no cadastro, com os dias da carga real: contagem da data do fato,
 * acréscimo encostado no principal, o que não é conferido (47, 49, 51, 52 e sobrevivente) e a estabilidade da sequência.
 */
import path from 'path';
import { legalParamsSeedRows } from '@test/helpers/legalParams';
import type { AppError } from '@/lib/errors';
import { regrasPaternidade } from '../../regrasFolha';
import { conferirPaternidade, estabilidadeAte, leituraPaternidade, periodoPaternidade, type AfastamentoPaternidade } from '../licencaPaternidade';

const LINHAS = legalParamsSeedRows(path.resolve(__dirname, '../../../../../../prisma/data/legal_parameters_dp_paternidade_v1.sql'));
const regras = (dataFato: string) => regrasPaternidade(LINHAS, dataFato);
const FATO = '2027-02-10';
const a = (motivo: string, inicio: string, fim: string | null, extra: Partial<AfastamentoPaternidade> = {}): AfastamentoPaternidade => ({
  motivo,
  inicio,
  fim,
  dataFato: FATO,
  responsavelSobrevivente: motivo === '48' ? false : null,
  ...extra,
});
const confere = (x: AfastamentoPaternidade, outros: AfastamentoPaternidade[] = []) => conferirPaternidade(x, outros, regras);
function codigo(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    return (e as AppError).errorCode;
  }
  throw new Error('não lançou');
}
const DURACAO = 'DP_PATERNIDADE_DURACAO_INVALIDA';
const ler = (x: AfastamentoPaternidade, seq: AfastamentoPaternidade[] = [x], meses: number | null = 1, termino: string | null = null) => {
  const l = leituraPaternidade(x, seq, meses, termino);
  return { ate: l.estabilidadeAte, avisos: l.avisos.map((v) => v.codigo) };
};

describe('DP-PATERNIDADE PR-2 — licencaPaternidade', () => {
  it('R2/R5 — conta do dia do fato e atravessa o mês e o ano', () => {
    expect(periodoPaternidade(FATO, 10)).toEqual({ inicio: FATO, fim: '2027-02-19' });
    expect(confere(a('46', '2027-12-28', null, { dataFato: '2027-12-28' }))).toBe('2028-01-06');
    expect(confere(a('46', '2028-02-20', null, { dataFato: '2028-02-20' }))).toBe('2028-03-05'); // 15 dias, ano bissexto
  });

  it('itens 10 e 11 — 46 e 48 de adoção: vazio preenche, exato passa; início ou fim diferente ⇒ 400; sem parâmetro ⇒ 400', () => {
    for (const m of ['46', '48']) {
      expect(confere(a(m, FATO, null))).toBe('2027-02-19');
      expect(confere(a(m, FATO, '2027-02-19'))).toBe('2027-02-19');
      for (const [i, f] of [[FATO, '2027-02-18'], [FATO, '2027-02-20'], ['2027-02-11', '2027-02-20'], ['2027-02-11', null]] as const) expect(codigo(() => confere(a(m, i, f)))).toBe(DURACAO);
    }
    expect(codigo(() => confere(a('46', '2029-01-01', null, { dataFato: '2029-01-01' })))).toBe('PARAMETRO_LEGAL_AUSENTE');
  });

  it('item 8 e F-PAT-11 — campo exigido onde vale e recusado nos demais', () => {
    for (const m of ['46', '47', '48', '49', '50', '51', '52']) expect(codigo(() => confere(a(m, FATO, null, { dataFato: null })))).toBe('DP_PATERNIDADE_DATA_FATO_OBRIGATORIA');
    expect(codigo(() => confere(a('48', FATO, null, { responsavelSobrevivente: null })))).toBe('DP_PATERNIDADE_SOBREVIVENTE_OBRIGATORIO');
    expect(() => confere(a('01', FATO, null))).toThrow('dataFato só vale nos motivos 46 a 52');
    for (const v of [true, false]) expect(() => confere(a('46', FATO, null, { responsavelSobrevivente: v }))).toThrow('responsavelSobrevivente só vale no motivo 48');
    expect(confere(a('01', '2026-03-01', null, { dataFato: null }))).toBeNull();
  });

  it('item 11 — o 50 encosta no principal da mesma dataFato, com os dias do acréscimo', () => {
    const principal = a('46', FATO, '2027-02-19');
    expect(confere(a('50', '2027-02-20', null), [principal])).toBe('2027-02-23');
    expect(codigo(() => confere(a('50', '2027-02-20', '2027-02-22'), [principal]))).toBe(DURACAO);
    expect(codigo(() => confere(a('50', '2027-02-21', null), [principal]))).toBe(DURACAO);
    expect(codigo(() => confere(a('50', '2027-02-20', null), [a('46', FATO, '2027-02-19', { dataFato: '2027-02-09' })]))).toBe(DURACAO);
    // O principal sem duração conferida não diz onde o acréscimo começa.
    for (const p of [a('48', '2027-02-14', '2027-02-23', { responsavelSobrevivente: true }), a('51', FATO, null)]) {
      expect(confere(a('50', '2027-03-01', null), [p])).toBeNull();
      expect(ler(a('50', '2027-03-01', '2027-03-04'), [p, a('50', '2027-03-01', '2027-03-04')]).avisos).toContain('DURACAO_NAO_CONFERIDA');
    }
  });

  it('F-PAT-4, F-PAT-9 e R22 — 47, 49, 51, 52 e sobrevivente: nada é conferido nem preenchido, nem a carga é lida; sai o aviso', () => {
    const semCarga = () => {
      throw new Error('carga lida');
    };
    for (const x of [a('47', '2027-02-25', null), a('49', '2027-03-01', null), a('51', FATO, null), a('52', FATO, null), a('48', '2027-02-14', null, { responsavelSobrevivente: true })]) {
      expect(conferirPaternidade(x, [], semCarga)).toBeNull();
      expect(conferirPaternidade({ ...x, fim: '2027-04-30' }, [], semCarga)).toBe('2027-04-30');
      expect(ler({ ...x, fim: '2027-04-30' }).avisos[0]).toBe('DURACAO_NAO_CONFERIDA');
    }
  });

  it('R8 e F-PAT-6 — estabilidade conta do último dia da sequência; fim de mês rola para o 1º seguinte', () => {
    expect([estabilidadeAte('2027-02-19', 1), estabilidadeAte('2027-01-31', 1), estabilidadeAte('2027-12-31', 1)]).toEqual(['2027-03-19', '2027-03-01', '2028-01-31']);
    const p = a('46', FATO, '2027-02-19');
    const seq = [p, a('50', '2027-02-20', '2027-02-23'), a('47', '2027-02-24', '2027-03-10')];
    expect(ler(p)).toEqual({ ate: '2027-03-19', avisos: [] });
    expect(seq.map((x) => ler(x, seq).ate)).toEqual(['2027-04-10', '2027-04-10', '2027-04-10']);
    // Outra licença do mesmo vínculo não entra na conta.
    expect(ler(p, [p, a('46', '2027-12-01', '2027-12-10', { dataFato: '2027-12-01' })]).ate).toBe('2027-03-19');
  });

  it('F-PAT-12 — 51 e 52 sem data, com aviso; sobrevivente com 1 mês', () => {
    for (const m of ['51', '52']) expect(ler(a(m, FATO, '2027-06-09'))).toEqual({ ate: null, avisos: ['DURACAO_NAO_CONFERIDA', 'ESTABILIDADE_DA_MATERNIDADE'] });
    expect(ler(a('48', '2027-02-14', '2027-02-23', { responsavelSobrevivente: true }))).toEqual({ ate: '2027-03-23', avisos: ['DURACAO_NAO_CONFERIDA'] });
  });

  it('a leitura não lança: fim em aberto, sem dataFato ou sem parâmetro ⇒ null com aviso; outro motivo ⇒ nada', () => {
    const p = a('46', FATO, '2027-02-19');
    expect(ler(p, [p, a('49', '2027-02-20', null)])).toEqual({ ate: null, avisos: ['ESTABILIDADE_SEM_DATA'] });
    expect(ler(p, [p], null)).toEqual({ ate: null, avisos: ['ESTABILIDADE_SEM_DATA'] });
    expect(ler({ ...p, dataFato: null }).avisos).toContain('ESTABILIDADE_SEM_DATA');
    expect(ler(a('01', FATO, null, { dataFato: null }))).toEqual({ ate: null, avisos: [] });
  });

  it('item 11 — o 50 volta a "não conferida" quando o principal muda ou some depois dele', () => {
    const x = a('50', '2027-02-20', '2027-02-23');
    expect(ler(x, [a('46', FATO, '2027-02-19'), x]).avisos).toEqual([]);
    expect(ler(x, [x]).avisos).toEqual(['DURACAO_NAO_CONFERIDA']);
  });

  it('F-PAT-7 — término do vínculo dentro da estabilidade avisa; antes do gozo ou depois do fim, não', () => {
    const p = a('46', FATO, '2027-02-19');
    const t = (termino: string) => ler(p, [p], 1, termino).avisos;
    expect([t(FATO), t('2027-03-19')]).toEqual([['TERMINO_NA_ESTABILIDADE'], ['TERMINO_NA_ESTABILIDADE']]);
    expect([t('2027-02-09'), t('2027-03-20')]).toEqual([[], []]);
  });
});
