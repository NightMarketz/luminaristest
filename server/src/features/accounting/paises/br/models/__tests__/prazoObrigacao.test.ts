import { FERIADOS_SEMENTE } from '@test/helpers/legalParams';
import { vencimentoQuotaUnica } from '../../../../models/taxAssessmentMemoExport';
import type { RegraPrazo } from '../cicloFiscal';
import { LALUR_MESES } from '../Lalur.model';
import { ultimoDiaDoPeriodo, vencimentoDe } from '../prazoObrigacao';

const SP = '3550308';
const v = (regra: RegraPrazo, periodo: string, codMun: string | null = null) => vencimentoDe(regra, periodo, FERIADOS_SEMENTE, codMun);

describe('vencimentoDe (CICLO-FISCAL PR-0, BRIEF item 2)', () => {
  it.each<[RegraPrazo, string, string, string]>([
    ['DIA_20_ADIA', '2026-11', '2026-12-21', '20/12 é domingo: adia'],
    ['DIA_20_ADIA', '2026-10', '2026-11-23', '20/11 é feriado nacional, sexta: adia para segunda'],
    ['DIA_20_ADIA', '2026-12', '2027-01-20', 'dezembro vence no ano seguinte'],
    ['DIA_25_ANTECIPA', '2026-09', '2026-10-23', '25/10 é domingo: antecipa'],
    ['DIA_25_ANTECIPA', '2026-11', '2026-12-24', '25/12 é Natal: antecipa'],
    ['DIA_15_ADIA', '2026-07', '2026-08-17', '15/08 é sábado: adia'],
    ['DIA_15_2O_MES_POS_TRIMESTRE_ADIA', '2026-T03', '2026-11-16', '15/11 é domingo e feriado: adia'],
    ['DIA_15_2O_MES_POS_TRIMESTRE_ADIA', '2026-T04', '2027-02-15', 'o 4º trimestre vence no ano seguinte'],
    ['ULTIMO_DIA_UTIL_MARCO_ANO_SEGUINTE', '2026-A00', '2027-03-31', 'ajuste anual'],
    ['ULTIMO_DIA_UTIL_JUNHO_ANO_SEGUINTE', '2026', '2027-06-30', 'ECD'],
    ['ULTIMO_DIA_UTIL_JULHO_ANO_SEGUINTE', '2026', '2027-07-30', 'ECF: 31/07 é sábado'],
    ['DATA_FIXA_31_MARCO_ANO_SEGUINTE', '2026', '2027-03-31', 'DEFIS'],
    ['DATA_FIXA_ULTIMO_DIA_MAIO', '2026', '2027-05-31', 'DASN-SIMEI'],
    ['JANELA_JAN_MAR', '2027', '2028-03-31', 'fim da janela do bloco anual'],
    ['DIA_20_DEZEMBRO_ANTECIPA', '2025-13', '2025-12-19', 'DCTFWeb do 13º: 20/12 é sábado, antecipa'],
    ['DIA_20_DEZEMBRO_ANTECIPA', '2026-13', '2026-12-18', '20/12 é domingo: antecipa'],
    ['DIA_20_DEZEMBRO_ANTECIPA', '2027-13', '2027-12-20', '20/12 é segunda'],
    ['ULTIMO_DIA_UTIL_JUNHO_OU_MES_SEGUINTE', '2026-05-31', '2026-06-30', 'ECD: evento até maio, junho do mesmo ano'],
    ['ULTIMO_DIA_UTIL_JUNHO_OU_MES_SEGUINTE', '2026-06-01', '2026-07-31', 'evento em junho: o mês seguinte'],
    ['ULTIMO_DIA_UTIL_JUNHO_OU_MES_SEGUINTE', '2029-01-15', '2029-06-29', '30/06 é sábado: antecipa'],
    ['ULTIMO_DIA_UTIL_JUNHO_OU_MES_SEGUINTE', '2026-12-10', '2027-01-29', 'dezembro vence no ano seguinte; 31/01 é domingo'],
    ['ULTIMO_DIA_UTIL_JULHO_OU_3O_MES_SEGUINTE', '2026-04-30', '2026-07-31', 'ECF: evento até abril, julho do mesmo ano'],
    ['ULTIMO_DIA_UTIL_JULHO_OU_3O_MES_SEGUINTE', '2026-05-01', '2026-08-31', 'evento em maio: o 3º mês seguinte'],
    ['ULTIMO_DIA_UTIL_JULHO_OU_3O_MES_SEGUINTE', '2026-10-05', '2027-01-29', 'outubro já vence no ano seguinte'],
    ['ULTIMO_DIA_UTIL_JULHO_OU_3O_MES_SEGUINTE', '2028-12-10', '2029-03-29', '31/03 é sábado e 30/03 é Sexta-feira Santa'],
    ['DATA_FIXA_30_JUNHO_OU_FIM_DO_MES_SEGUINTE', '2026-04-30', '2026-06-30', 'DEFIS: 1º quadrimestre'],
    ['DATA_FIXA_30_JUNHO_OU_FIM_DO_MES_SEGUINTE', '2026-05-01', '2026-06-30', 'maio: o fim do mês seguinte dá a mesma data'],
    ['DATA_FIXA_30_JUNHO_OU_FIM_DO_MES_SEGUINTE', '2026-06-01', '2026-07-31', 'junho'],
    ['DATA_FIXA_30_JUNHO_OU_FIM_DO_MES_SEGUINTE', '2029-02-10', '2029-06-30', '30/06 é sábado: a data não muda'],
    ['DATA_FIXA_30_JUNHO_OU_FIM_DO_MES_SEGUINTE', '2026-12-10', '2027-01-31', 'domingo: a data não muda'],
    ['DIA_20_ADIA', '2027-05-10', '2027-06-21', 'PGDAS-D do mês do evento: 20/06 é domingo'],
  ])('%s de %s vence em %s (%s)', (regra, periodo, esperado) => {
    expect(v(regra, periodo)).toBe(esperado);
  });

  it('novembro separa pagar de entregar: DARF em 30/12/2025 e DCTFWeb em 31/12/2025 (Agenda Tributária da RFB)', () => {
    expect(v('ULTIMO_DIA_UTIL_BANCARIO_MES_SEGUINTE', '2025-A11')).toBe('2025-12-30');
    expect(v('ULTIMO_DIA_UTIL_MES_SEGUINTE', '2025-11')).toBe('2025-12-31');
  });

  it('o DARF de IRPJ/CSLL dá a mesma data da memória de apuração, em todos os períodos de 2025 a 2030', () => {
    for (let ano = 2025; ano <= 2030; ano++) {
      for (const p of ['T01', 'T02', 'T03', 'T04', ...LALUR_MESES] as const) {
        expect([ano, p, v('ULTIMO_DIA_UTIL_BANCARIO_MES_SEGUINTE', `${ano}-${p}`)]).toEqual([ano, p, vencimentoQuotaUnica(ano, p, FERIADOS_SEMENTE)]);
      }
      expect(v('ULTIMO_DIA_UTIL_MARCO_ANO_SEGUINTE', `${ano}-A00`)).toBe(vencimentoQuotaUnica(ano, 'A00', FERIADOS_SEMENTE));
    }
  });

  it('o feriado do município muda o prazo que depende de banco e não o da declaração', () => {
    // 25/01/2027 é segunda e aniversário de São Paulo.
    expect([v('DIA_25_ANTECIPA', '2026-12'), v('DIA_25_ANTECIPA', '2026-12', SP)]).toEqual(['2027-01-25', '2027-01-22']);
    for (let mes = 1; mes <= 12; mes++) {
      const c = `2026-${String(mes).padStart(2, '0')}`;
      expect(v('ULTIMO_DIA_UTIL_MES_SEGUINTE', c, SP)).toBe(v('ULTIMO_DIA_UTIL_MES_SEGUINTE', c));
    }
  });

  it('o feriado do município adia o DAS: o dia 20 sem expediente bancário na cidade passa para o dia útil seguinte (CGSN 140 art. 40)', () => {
    const local = FERIADOS_SEMENTE.find((f) => f.tabela === 'FERIADO_LOCAL' && f.discriminador === SP);
    if (!local) throw new Error('semente sem feriado de São Paulo');
    // 20/01/2027 é quarta-feira e dia do padroeiro do Rio de Janeiro.
    const feriados = [...FERIADOS_SEMENTE, { ...local, id: 'rio-20-01', chave: '01-20', discriminador: '3304557' }];
    expect(['3304557', SP, null].map((codMun) => vencimentoDe('DIA_20_ADIA', '2026-12', feriados, codMun))).toEqual(['2027-01-21', '2027-01-20', '2027-01-20']);
  });

  it('a vigência é consultada no último dia do período; período malformado é recusado', () => {
    expect(['2026-02', '2026-T02', '2026-A05', '2026-A00', '2026', '2026-13', '2026-03-20'].map(ultimoDiaDoPeriodo)).toEqual(['2026-02-28', '2026-06-30', '2026-05-31', '2026-12-31', '2026-12-31', '2026-12-01', '2026-03-20']);
    for (const ruim of ['2026-14', '2026-A14', '2026-00', '2026-T05', '2026-T00', '2026-A13', '26-01', '2026-1', '2026-13-01', '2026-03-1', '']) expect(() => ultimoDiaDoPeriodo(ruim)).toThrow('período inválido');
  });

  it('DATA_DA_LINHA sem a data é erro, nunca uma data inventada', () => {
    expect(() => v('DATA_DA_LINHA', '2026')).toThrow('sem valorJson.data');
  });
});
