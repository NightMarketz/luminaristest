import { FERIADOS_SEMENTE, legalParamsSeedRows, LEGAL_PARAMS_SEED_FILES, SIMPLES_SEED_FILES } from '@test/helpers/legalParams';
import type { LinhaLegal } from '../../../../../legalParameters/models/legalParameter';
import type { ExpectedOccurrence, ExpectedYear } from '../../../../models/complianceCycle';
import { matrizObrigacoesDe } from '../../../../models/obrigacoesPorRegime';
import { vencimentoQuotaUnica } from '../../../../models/taxAssessmentMemoExport';
import type { PerfilDoAno } from '../../models/cicloFiscal';
import type { LalurPeriodo } from '../../models/Lalur.model';
import { ocorrenciasEsperadas } from '../ocorrenciasEsperadas';

const LINHAS: readonly LinhaLegal[] = legalParamsSeedRows([...LEGAL_PARAMS_SEED_FILES, ...SIMPLES_SEED_FILES]);
const PERFIL: PerfilDoAno = {
  regime: 'PRESUMIDO',
  formaApuracaoIrpjCsll: null,
  inicioAtividadeEm: null,
  encerramentoAtividadeEm: null,
  baixaCnpjEm: null,
  inativa: false,
  condicoes: { aporteInvestidorAnjo: false, livroCaixaSemEscrituracao: false, distribuicaoAcimaBase: false },
  derivadas: { ingressoComReceitasAnteriores: false },
  codMun: null,
};
/** O ano inteiro, com o que falhou. */
const calendario = (p: Partial<PerfilDoAno>, ano: number, linhas = LINHAS): ExpectedYear =>
  ocorrenciasEsperadas({ ...PERFIL, ...p }, matrizObrigacoesDe(linhas, `${ano}-12-31`), linhas, FERIADOS_SEMENTE, ano);
/** As ocorrências de um ano em que nada falhou. */
const esperadas = (p: Partial<PerfilDoAno>, ano: number, linhas = LINHAS): ExpectedOccurrence[] => {
  const { occurrences, failures } = calendario(p, ano, linhas);
  expect(failures).toEqual([]);
  return occurrences;
};
const contagem = (os: readonly ExpectedOccurrence[]): Record<string, number> =>
  os.reduce<Record<string, number>>((acc, o) => ({ ...acc, [o.obligation]: (acc[o.obligation] ?? 0) + 1 }), {});
const uma = (os: readonly ExpectedOccurrence[], obligation: string, period: string) => os.find((o) => o.obligation === obligation && o.period === period);
const linha = (over: Partial<LinhaLegal>): LinhaLegal => ({
  id: 'x', tabela: 'PRAZO_OBRIGACAO', chave: 'ECF', discriminador: 'ANUAL', valorInt: null, valorTexto: null, valorJson: null,
  fonte: 'IN RFB de teste', vigenteDesde: '2026-12-31', vigenteAte: '2026-12-31', status: 'PUBLISHED', supersedesId: null, ...over,
});

describe('ocorrenciasEsperadas (CICLO-FISCAL PR-0, BRIEF itens 3 e 4)', () => {
  it('Simples 2026: 12 DAS e a DEFIS em 31/03/2027; nada de guia do lucro nem do bloco anual novo', () => {
    const os = esperadas({ regime: 'SIMPLES' }, 2026);
    expect(contagem(os)).toEqual({ DAS: 12, DCTFWEB: 13, REINF: 16, DEFIS: 1 });
    expect(uma(os, 'DEFIS', '2026')).toMatchObject({ dueDate: '2027-03-31', dueRuleParameterId: 'prz-defis-anual' });
    expect(uma(os, 'DAS', '2026-11')).toMatchObject({ dueDate: '2026-12-21', dueRule: 'DIA_20_ADIA', dueSource: expect.stringContaining('art. 40') });
  });

  it('Simples 2027: a DEFIS sai e entra o bloco anual do PGDAS-D, até 31/03/2028', () => {
    const os = esperadas({ regime: 'SIMPLES' }, 2027);
    expect(contagem(os)).toEqual({ DAS: 12, DCTFWEB: 13, REINF: 16, PGDAS_D_ANUAL: 1 });
    expect(uma(os, 'PGDAS_D_ANUAL', '2027')?.dueDate).toBe('2028-03-31');
  });

  it('Presumido trimestral 2026: 4×2 DARF, 12 PIS, 12 COFINS, 12 DCTFWeb e a do 13º, ECD e ECF', () => {
    const os = esperadas({}, 2026);
    expect(contagem(os)).toEqual({ DARF_IRPJ: 4, DARF_CSLL: 4, PIS: 12, COFINS: 12, DCTFWEB: 13, REINF: 16, ECD: 1, ECF: 1 });
    expect(uma(os, 'DARF_IRPJ', '2026-T03')?.dueDate).toBe('2026-10-30');
  });

  it('Presumido 2027: PIS e COFINS acabam e CBS e IBS começam, com a regra da linha de vencimento de cada um', () => {
    const os = esperadas({}, 2027);
    expect(contagem(os)).toEqual({ DARF_IRPJ: 4, DARF_CSLL: 4, CBS: 12, IBS: 12, DCTFWEB: 13, REINF: 16, ECD: 1, ECF: 1 });
    expect(uma(os, 'CBS', '2027-01')).toMatchObject({ dueRule: 'ULTIMO_DIA_UTIL_SEGUNDO_MES_SEGUINTE', dueDate: '2027-03-31', dueRuleParameterId: 'ibscbs-cbs-vencimento-2027-ato15-jan-mai' });
  });

  it('a ocorrência do IBS só nasce com a linha de vencimento publicada', () => {
    const semIbs = LINHAS.filter((l) => !(l.tabela === 'IBS_CBS' && l.chave === 'IBS' && l.discriminador === 'VENCIMENTO'));
    expect(contagem(esperadas({}, 2027, semIbs))).toMatchObject({ CBS: 12 });
    expect(contagem(esperadas({}, 2027, semIbs))).not.toHaveProperty('IBS');
  });

  it('Real anual: 12 estimativas e o ajuste (A00) em 31/03 do ano seguinte, para cada tributo', () => {
    const os = esperadas({ regime: 'REAL', formaApuracaoIrpjCsll: 'ANUAL' }, 2026);
    expect(contagem(os)).toMatchObject({ DARF_IRPJ: 13, DARF_CSLL: 13 });
    expect(uma(os, 'DARF_CSLL', '2026-A00')).toMatchObject({ dueRule: 'ULTIMO_DIA_UTIL_MARCO_ANO_SEGUINTE', dueDate: '2027-03-31' });
    expect(uma(os, 'DARF_IRPJ', '2026-A11')?.dueDate).toBe('2026-12-30');
  });

  it('MEI 2026: 12 DAS com a linha de prazo própria e a DASN-SIMEI em 05/2027', () => {
    const os = esperadas({ regime: 'MEI' }, 2026);
    expect(contagem(os)).toEqual({ DAS: 12, DCTFWEB: 13, REINF: 16, DASN_SIMEI: 1 });
    expect(uma(os, 'DASN_SIMEI', '2026')?.dueDate).toBe('2027-05-31');
    // 20/11 é feriado e 20/12 é domingo: adia. Dezembro vence no ano seguinte.
    expect(['2026-10', '2026-11', '2026-12'].map((p) => uma(os, 'DAS', p)?.dueDate)).toEqual(['2026-11-23', '2026-12-21', '2027-01-20']);
    expect(uma(os, 'DAS', '2026-11')).toMatchObject({ dueRule: 'DIA_20_ADIA', dueRuleParameterId: 'prz-das-mensal-mei', dueSource: expect.stringContaining('art. 104 § 2º') });
    expect(esperadas({ regime: 'MEI', inicioAtividadeEm: '2026-03-15', encerramentoAtividadeEm: '2026-04-10', baixaCnpjEm: '2026-05-02' }, 2026).filter((o) => o.obligation === 'DAS').map((o) => o.period)).toEqual(['2026-03', '2026-04', '2026-05']);
  });

  it('CONDICIONAL aparece com a pergunta pendente; sem resposta sobre a ECD, ela aparece e pergunta', () => {
    const os = esperadas({ condicoes: { ...PERFIL.condicoes, aporteInvestidorAnjo: null, livroCaixaSemEscrituracao: true } }, 2026);
    expect(uma(os, 'REINF', '2026-07')?.pendingQuestion).toEqual(expect.any(String));
    expect(uma(os, 'ECD', '2026')?.pendingQuestion).toEqual(expect.any(String));
    expect(uma(os, 'ECF', '2026')).not.toHaveProperty('pendingQuestion');
  });

  it('só os períodos em atividade: início em maio tira os meses de antes; ano sem atividade não espera nada', () => {
    const os = esperadas({ inicioAtividadeEm: '2026-05-10' }, 2026);
    expect(contagem(os)).toEqual({ DARF_IRPJ: 3, DARF_CSLL: 3, PIS: 8, COFINS: 8, DCTFWEB: 8 + 1, REINF: 8 + 3, ECD: 1, ECF: 1 });
    expect(esperadas({ inicioAtividadeEm: '2027-01-01' }, 2026)).toEqual([]);
  });

  it('DCTFWeb do 13º: vence em 20/12 do próprio ano, antecipado, sempre com a pergunta; encerrada antes de dezembro, não aparece', () => {
    const do13 = (p: Partial<PerfilDoAno>, ano = 2026) => uma(esperadas(p, ano), 'DCTFWEB', `${ano}-13`);
    expect(do13({})).toEqual({
      obligation: 'DCTFWEB', period: '2026-13', dueRule: 'DIA_20_DEZEMBRO_ANTECIPA', dueDate: '2026-12-18', dueSource: expect.stringContaining('art. 7º I'),
      dueRuleParameterId: 'prz-dctfweb-anual', pendingQuestion: expect.stringContaining('13º salário'),
    });
    expect([do13({}, 2027)?.dueDate, do13({ regime: 'SIMPLES' })?.dueDate, do13({ regime: 'MEI' })?.dueDate]).toEqual(['2027-12-20', '2026-12-18', '2026-12-18']);
    expect(do13({ encerramentoAtividadeEm: '2026-11-30' })).toBeUndefined();
    expect(do13({ encerramentoAtividadeEm: '2026-12-01' })).toBeDefined();
    expect(uma(esperadas({}, 2026), 'DCTFWEB', '2026-12')).toMatchObject({ dueDate: '2027-01-29' }); // a de dezembro continua
  });

  it('empresa encerrada no ano: a declaração anual vence no prazo de situação especial, com a pergunta e o prazo normal', () => {
    const os = esperadas({ encerramentoAtividadeEm: '2026-03-20' }, 2026);
    expect(contagem(os)).toEqual({ DARF_IRPJ: 1, DARF_CSLL: 1, PIS: 3, COFINS: 3, DCTFWEB: 3, REINF: 3 + 1, ECD: 1, ECF: 1 });
    expect(uma(os, 'ECD', '2026-03-20')).toEqual({
      obligation: 'ECD', period: '2026-03-20', dueRule: 'ULTIMO_DIA_UTIL_JUNHO_OU_MES_SEGUINTE', dueDate: '2026-06-30', dueSource: expect.stringContaining('art. 5º § 3º'),
      dueRuleParameterId: 'prz-ecd-situacao-especial',
      pendingQuestion: 'A empresa encerrou a atividade em 20/03/2026. Houve extinção (baixa do CNPJ), cisão, fusão ou incorporação? Se sim, o prazo é este, e o arquivo é o de situação especial, que o sistema não gera: faça no programa da Receita. Se não, o prazo é 30/06/2027, com o arquivo do ano inteiro, pela tela do SPED.',
    });
    expect(uma(os, 'ECF', '2026-03-20')).toMatchObject({ dueDate: '2026-07-31', pendingQuestion: expect.stringContaining('Se não, o prazo é 30/07/2027') });
  });

  it.each<[string, Partial<PerfilDoAno>, string, string, string]>([
    ['Real: ECF', { regime: 'REAL', formaApuracaoIrpjCsll: 'ANUAL' }, 'ECF', '2026-12-10', '2027-03-31|30/07/2027'],
  ])('encerrada no ano, %s', (_caso, p, obligation, fim, datas) => {
    const [especial, normal] = datas.split('|');
    const os = esperadas({ ...p, encerramentoAtividadeEm: fim }, Number(fim.slice(0, 4))).filter((o) => o.obligation === obligation);
    expect(os).toEqual([expect.objectContaining({ period: fim, dueDate: especial, pendingQuestion: expect.stringContaining(`Se não, o prazo é ${normal}`) })]);
  });

  it.each<[string, PerfilDoAno['regime'], string, string, string, string]>([
    ['Simples até 2026: DEFIS', 'SIMPLES', 'DEFIS', '2026-12-10', '2027-01-31', '2027-03-31'],
    ['Simples desde 2027: no PGDAS-D do mês da baixa', 'SIMPLES', 'PGDAS_D_ANUAL', '2027-03-20', '2027-04-20', '2028-03-31'],
    ['MEI: DASN-SIMEI', 'MEI', 'DASN_SIMEI', '2026-07-04', '2026-08-31', '2027-05-31'],
  ])('%s: com a baixa do CNPJ, vence antes; só parada, fica no prazo de sempre, com a pergunta', (_caso, regime, obligation, dia, especial, normal) => {
    const ano = Number(dia.slice(0, 4));
    const anual = (p: Partial<PerfilDoAno>) => esperadas({ regime, encerramentoAtividadeEm: dia, ...p }, ano).filter((o) => o.obligation === obligation);
    const br = dia.split('-').reverse().join('/');
    expect(anual({ baixaCnpjEm: dia })).toEqual([expect.objectContaining({ period: dia, dueDate: especial, pendingQuestion: expect.stringContaining(`O CNPJ foi baixado em ${br}, e `) })]);
    expect(anual({})).toEqual([expect.objectContaining({ period: String(ano), dueDate: normal, pendingQuestion: expect.stringContaining(`A atividade parou em ${br}, e o perfil fiscal não tem a data da baixa`) })]);
  });

  it.each(['SIMPLES', 'MEI'] as const)('%s que parou: o DAS continua até a baixa, e só os meses depois da parada perguntam (L-20261224-095527-4552)', (regime) => {
    const das = (p: Partial<PerfilDoAno>, ano = 2026) => esperadas({ regime, encerramentoAtividadeEm: '2026-09-10', ...p }, ano).filter((o) => o.obligation === 'DAS');
    expect(das({})).toHaveLength(12);
    expect(das({}).filter((o) => o.pendingQuestion).map((o) => o.period)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(das({}, 2027).every((o) => o.pendingQuestion)).toBe(true); // o ano seguinte inteiro, enquanto a baixa não vem
    const baixada = das({ baixaCnpjEm: '2026-11-05' });
    expect(baixada.map((o) => o.period).slice(-2)).toEqual(['2026-10', '2026-11']);
    expect(baixada.some((o) => o.pendingQuestion)).toBe(false);
    expect(das({ baixaCnpjEm: '2026-11-05' }, 2027)).toEqual([]);
  });

  it('encerrada no ano: o último IRPJ e a última CSLL vencem no mês seguinte ao evento, com o período de sempre e a pergunta', () => {
    const os = esperadas({ encerramentoAtividadeEm: '2026-07-10' }, 2026);
    expect(uma(os, 'DARF_IRPJ', '2026-T03')).toEqual({
      obligation: 'DARF_IRPJ', period: '2026-T03', dueRule: 'ULTIMO_DIA_UTIL_BANCARIO_MES_SEGUINTE', dueDate: '2026-08-31', dueSource: expect.stringContaining('art. 5º § 4º'),
      dueRuleParameterId: 'prz-darf-irpj-situacao-especial',
      pendingQuestion: 'A empresa encerrou a atividade em 10/07/2026. Houve extinção (baixa do CNPJ), cisão, fusão ou incorporação? Se sim, o prazo é este, e o imposto é pago em quota única. Se não, o prazo é 30/10/2026.',
    });
    expect(uma(os, 'DARF_CSLL', '2026-T03')).toMatchObject({ dueDate: '2026-08-31', dueRuleParameterId: 'prz-darf-csll-situacao-especial' });
    expect(uma(os, 'DARF_IRPJ', '2026-T02')).toEqual(uma(esperadas({}, 2026), 'DARF_IRPJ', '2026-T02'));
  });

  it('encerrada no ano, Real anual: só o ajuste muda de prazo; as estimativas, inclusive a do mês do evento, ficam como estão', () => {
    const anual: Partial<PerfilDoAno> = { regime: 'REAL', formaApuracaoIrpjCsll: 'ANUAL' };
    const os = esperadas({ ...anual, encerramentoAtividadeEm: '2026-07-10' }, 2026);
    expect(uma(os, 'DARF_IRPJ', '2026-A00')).toMatchObject({ dueDate: '2026-08-31', pendingQuestion: expect.stringContaining('Se não, o prazo é 31/03/2027') });
    for (const p of ['2026-A01', '2026-A07']) expect(uma(os, 'DARF_IRPJ', p)).toEqual(uma(esperadas(anual, 2026), 'DARF_IRPJ', p));
  });

  it('encerrada no último mês do trimestre: o prazo é o mesmo com ou sem extinção, então não há o que perguntar', () => {
    expect(uma(esperadas({ encerramentoAtividadeEm: '2026-09-15' }, 2026), 'DARF_IRPJ', '2026-T03')).toEqual(uma(esperadas({}, 2026), 'DARF_IRPJ', '2026-T03'));
  });

  it('o prazo da empresa encerrada é o mesmo no calendário e na memória de apuração, em qualquer mês', () => {
    for (let mes = 1; mes <= 12; mes++) {
      const fim = `2026-${String(mes).padStart(2, '0')}-10`;
      for (const p of [{}, { regime: 'REAL', formaApuracaoIrpjCsll: 'ANUAL' }] satisfies Partial<PerfilDoAno>[]) {
        for (const o of esperadas({ ...p, encerramentoAtividadeEm: fim }, 2026).filter((x) => x.obligation === 'DARF_IRPJ')) {
          expect([fim, o.period, o.dueDate]).toEqual([fim, o.period, vencimentoQuotaUnica(2026, o.period.slice(5) as LalurPeriodo, FERIADOS_SEMENTE, fim)]);
        }
      }
    }
  });

  it('encerrada no ano: a pergunta que a obrigação já tinha continua; encerrada no ano seguinte, nada muda', () => {
    const anjo = { condicoes: { ...PERFIL.condicoes, aporteInvestidorAnjo: null, livroCaixaSemEscrituracao: true } };
    const antes = uma(esperadas(anjo, 2026), 'ECD', '2026')?.pendingQuestion;
    const pergunta = uma(esperadas({ ...anjo, encerramentoAtividadeEm: '2026-03-20' }, 2026), 'ECD', '2026-03-20')?.pendingQuestion;
    expect(antes).toEqual(expect.any(String));
    expect(pergunta).toMatch(/A empresa encerrou a atividade em 20\/03\/2026/);
    expect(pergunta?.startsWith(`${antes} `)).toBe(true);
    expect(esperadas({ encerramentoAtividadeEm: '2027-01-01' }, 2026)).toEqual(esperadas({}, 2026));
  });

  it('prorrogação: a linha de vigência estreita rege só aquele ano; sem ela, o último dia útil de julho', () => {
    const com = [...LINHAS, linha({ valorJson: '{"data":"2027-08-31"}' })];
    expect(uma(esperadas({}, 2026, com), 'ECF', '2026')).toMatchObject({ dueDate: '2027-08-31', dueRule: 'DATA_DA_LINHA', dueSource: 'IN RFB de teste', dueRuleParameterId: 'x' });
    expect([uma(esperadas({}, 2025, com), 'ECF', '2025')?.dueDate, uma(esperadas({}, 2027, com), 'ECF', '2027')?.dueDate]).toEqual(['2026-07-31', '2028-07-31']);
    expect(uma(esperadas({}, 2026), 'ECF', '2026')?.dueDate).toBe('2027-07-30');
  });

  it('calamidade: a linha do município rege só a empresa dele, só nas competências cobertas', () => {
    const com = [...LINHAS, linha({ chave: 'DAS', discriminador: 'MENSAL@3550308', valorJson: '{"data":"2026-12-30"}', vigenteDesde: '2026-06-01', vigenteAte: '2026-06-30' })];
    const das = (codMun: string | null, periodo: string) => uma(esperadas({ regime: 'SIMPLES', codMun }, 2026, com), 'DAS', periodo)?.dueDate;
    expect([das('3550308', '2026-06'), das('3550308', '2026-07'), das('3304557', '2026-06'), das(null, '2026-06')]).toEqual(['2026-12-30', '2026-08-20', '2026-07-20', '2026-07-20']);
  });

  describe('um prazo com defeito é falha da obrigação dele, e só dela (L-20261224-115136-789f)', () => {
    const menos = (ano: number, ...fora: string[]) => esperadas({}, ano).filter((o) => !fora.includes(o.obligation));

    it('sem nenhuma linha publicada: falha nomeada, não obrigação que some calada; as outras saem iguais', () => {
      const semEcf = LINHAS.filter((l) => !(l.tabela === 'PRAZO_OBRIGACAO' && l.chave === 'ECF'));
      expect(calendario({}, 2026, semEcf)).toEqual({ occurrences: menos(2026, 'ECF'), failures: [{ obligation: 'ECF', error: expect.objectContaining({ errorCode: 'PARAMETRO_LEGAL_AUSENTE' }) }] });
    });

    it('regra que o código não calcula: a falha cita a linha; o defeito de um mês tira a obrigação inteira, não só o mês', () => {
      const ruim = [...LINHAS, linha({ id: 'pis-junho', chave: 'PIS', discriminador: 'MENSAL', valorTexto: 'DIA_99', vigenteDesde: '2026-06-01', vigenteAte: '2026-06-30' })];
      const { occurrences, failures } = calendario({}, 2026, ruim);
      expect(occurrences).toEqual(menos(2026, 'PIS'));
      expect(failures).toEqual([{ obligation: 'PIS', error: new Error("PRAZO_OBRIGACAO pis-junho: regra desconhecida 'DIA_99'.") }]);
    });

    it('empresa encerrada: o prazo de situação especial com defeito tira o IRPJ e deixa a CSLL', () => {
      const semEspecial = LINHAS.filter((l) => !(l.tabela === 'PRAZO_OBRIGACAO' && l.chave === 'DARF_IRPJ' && l.discriminador === 'SITUACAO_ESPECIAL'));
      const { occurrences, failures } = calendario({ encerramentoAtividadeEm: '2026-08-10' }, 2026, semEspecial);
      expect(failures.map((f) => f.obligation)).toEqual(['DARF_IRPJ']);
      expect(contagem(occurrences)).toMatchObject({ DARF_CSLL: 3 });
      expect(contagem(occurrences)).not.toHaveProperty('DARF_IRPJ');
    });

    it('vencimento da CBS com defeito: sai a CBS, fica o IBS', () => {
      const ruim = LINHAS.map((l) => (l.tabela === 'IBS_CBS' && l.chave === 'CBS' && l.discriminador === 'VENCIMENTO' ? { ...l, valorTexto: 'DIA_99' } : l));
      const { occurrences, failures } = calendario({}, 2027, ruim);
      expect(occurrences).toEqual(menos(2027, 'CBS'));
      expect(failures).toEqual([{ obligation: 'CBS', error: expect.objectContaining({ message: expect.stringContaining("'DIA_99'") }) }]);
    });
  });

  it('sai por vencimento, sem repetir obrigação × período', () => {
    const os = esperadas({}, 2026);
    expect(os.map((o) => o.dueDate)).toEqual([...os.map((o) => o.dueDate)].sort());
    expect(new Set(os.map((o) => `${o.obligation}|${o.period}`)).size).toBe(os.length);
  });
});
