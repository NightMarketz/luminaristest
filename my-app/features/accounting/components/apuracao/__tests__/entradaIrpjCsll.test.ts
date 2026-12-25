import { describe, expect, it } from 'vitest';
import { comTipo, deducaoDaSugestao, deducaoVazia, formDaEntrada, periodosDaForma, toEntrada, type EntradaForm, type EntradaIrpjCsll } from '../entradaIrpjCsll';

const form = (extra: Partial<EntradaForm> = {}): EntradaForm => ({ modoMensal: '', deducoes: [], estimativas: {}, ...extra });
const irrf = { ...deducaoVazia(), valor: '1.234,56' };

describe('entrada da apuração de IRPJ/CSLL', () => {
  it('períodos: trimestral (inclusive sem forma no perfil) e anual com o ajuste por último', () => {
    expect(periodosDaForma(null)).toEqual(['T01', 'T02', 'T03', 'T04']);
    expect(periodosDaForma('TRIMESTRAL')).toEqual(['T01', 'T02', 'T03', 'T04']);
    expect(periodosDaForma('ANUAL')).toHaveLength(13);
    expect(periodosDaForma('ANUAL').at(-1)).toBe('A00');
  });

  it('trimestre: deduções em centavos; campos vazios não vão no corpo', () => {
    expect(toEntrada(form({ deducoes: [irrf] }), 'T01')).toEqual({
      ok: true, entrada: { deducoes: [{ tributo: 'IRPJ', tipo: 'IRRF', valorCents: '123456' }] },
    });
  });

  it('valor que não é número recusa — nunca vira zero em silêncio', () => {
    for (const valor of ['abc', '', '0', '0,00', '-5,00', '12.34', '99999999999999999999']) {
      expect(toEntrada(form({ deducoes: [{ ...irrf, valor }] }), 'T01')).toEqual({ ok: false, erro: 'valorInvalido', campo: 'deducao-0-valor' });
    }
  });

  it('"outra" pede documento e a CSLL retida pede quem reteve', () => {
    const outra = comTipo(irrf, 'OUTRA');
    expect(toEntrada(form({ deducoes: [irrf, outra] }), 'T01')).toMatchObject({ erro: 'documentoObrigatorio', campo: 'deducao-1-documento' });
    expect(toEntrada(form({ deducoes: [{ ...outra, documento: '   ' }] }), 'T01')).toMatchObject({ erro: 'documentoObrigatorio' });
    const retida = comTipo(irrf, 'CSLL_RETIDA');
    expect(retida.tributo).toBe('CSLL');
    expect(toEntrada(form({ deducoes: [retida] }), 'T01')).toMatchObject({ erro: 'retentorObrigatorio', campo: 'deducao-0-retentor' });
  });

  it('trocar o tipo conserta o tributo e tira o retentor que o servidor recusaria', () => {
    const retida = { ...comTipo(irrf, 'CSLL_RETIDA'), retentor: 'PJ_PRIVADA' as const };
    expect(comTipo(retida, 'IRRF')).toMatchObject({ tributo: 'IRPJ', retentor: 'PJ_PRIVADA' });
    expect(comTipo(retida, 'OUTRA')).toMatchObject({ tributo: 'CSLL', retentor: '' });
  });

  it('mês: o modo é obrigatório; no trimestre e no ajuste ele não vai no corpo', () => {
    expect(toEntrada(form(), 'A03')).toEqual({ ok: false, erro: 'modoObrigatorio', campo: 'modo' });
    expect(toEntrada(form({ modoMensal: 'BALANCETE' }), 'A03')).toEqual({ ok: true, entrada: { deducoes: [], modoMensal: 'BALANCETE' } });
    expect(toEntrada(form({ modoMensal: 'BALANCETE' }), 'A00')).toEqual({ ok: true, entrada: { deducoes: [] } });
  });

  it('ajuste anual: em branco não vai; zero vai (o mês não foi pago); inválido recusa', () => {
    const f = form({ estimativas: { 'A01-IRPJ': '100,00', 'A02-CSLL': '0', 'A03-IRPJ': '  ' } });
    expect(toEntrada(f, 'A00')).toEqual({
      ok: true,
      entrada: { deducoes: [], estimativasPagas: [{ periodo: 'A01', tributo: 'IRPJ', valorCents: '10000' }, { periodo: 'A02', tributo: 'CSLL', valorCents: '0' }] },
    });
    expect(toEntrada(form({ estimativas: { 'A05-CSLL': 'x' } }), 'A00')).toEqual({ ok: false, erro: 'estimativaInvalida', campo: 'estimativa-A05-CSLL' });
    expect(toEntrada(f, 'T01')).toEqual({ ok: true, entrada: { deducoes: [] } });
  });

  it('o que foi informado volta igual depois de abrir e salvar', () => {
    const mes: EntradaIrpjCsll = {
      modoMensal: 'RECEITA_BRUTA',
      deducoes: [
        { tributo: 'CSLL', tipo: 'CSLL_RETIDA', valorCents: '100000001', retentor: 'ORGAO_FEDERAL' },
        { tributo: 'IRPJ', tipo: 'OUTRA', valorCents: '5', documento: 'Processo 10' },
      ],
    };
    expect(toEntrada(formDaEntrada(mes), 'A03')).toEqual({ ok: true, entrada: mes });
    const ajuste: EntradaIrpjCsll = { deducoes: [], estimativasPagas: [{ periodo: 'A12', tributo: 'CSLL', valorCents: '0' }] };
    expect(toEntrada(formDaEntrada(ajuste), 'A00')).toEqual({ ok: true, entrada: ajuste });
    expect(formDaEntrada(null)).toEqual(form());
  });

  it('a retenção sugerida entra como linha a conferir, sem inventar quem reteve', () => {
    const linha = deducaoDaSugestao({ tributo: 'CSLL', tipo: 'CSLL_RETIDA', valorCents: '4500', jaDeduzidoCents: '0', ids: ['r1'] });
    expect(linha).toEqual({ tipo: 'CSLL_RETIDA', tributo: 'CSLL', valor: '45,00', documento: '', retentor: '' });
    expect(toEntrada(form({ deducoes: [linha] }), 'T02')).toMatchObject({ erro: 'retentorObrigatorio' });
  });
});
