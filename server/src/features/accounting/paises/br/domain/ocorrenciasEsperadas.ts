import { datasDeVencimento } from '../../../../../lib/ibsCbsApuracao';
import { linhaLegalVigente, ParametroLegalAusenteError } from '../../../../legalParameters/public/legalParameter';
import type { LinhaLegal } from '../../../../legalParameters/public/legalParameter.types';
import type { ExpectedOccurrence, ExpectedYear } from '../../../models/complianceCycle';
import { vencimentoIbsCbsDe } from '../../../models/ibsCbsParams';
import { resolverObrigacoes, type LinhaMatriz } from '../../../models/obrigacoesPorRegime';
import { mesesEmAtividade } from '../../../models/taxAssessmentCalcAnual';
import { REGRAS_PRAZO, type ModalidadePrazo, type ObrigacaoComPrazo, type PerfilDoAno, type RegraPrazo } from '../models/cicloFiscal';
import { ehDoSimples, fimDasObrigacoes, periodosIrpjCsll } from '../models/periodosEsperados';
import { dataDaLinha, primeiroDiaDoPeriodo, ultimoDiaDoPeriodo, vencimentoDe } from '../models/prazoObrigacao';

/**
 * BRIEF item 4 — o que a lei espera da PJ no `ano`, por vencimento. As guias vêm do regime; as declarações, da matriz
 * `OBRIGACAO_REGIME` vigente em 31/12 do ano (`matriz`): `OBRIGATORIA` entra, `CONDICIONAL` entra com a pergunta pendente,
 * `FACULTATIVA` e `NAO_SE_APLICA` ficam fora. `prazos` = fotografia de `PRAZO_OBRIGACAO` + `IBS_CBS`.
 */
export function ocorrenciasEsperadas(
  perfil: PerfilDoAno,
  matriz: readonly LinhaMatriz[],
  prazos: readonly LinhaLegal[],
  feriados: readonly LinhaLegal[],
  ano: number,
): ExpectedYear {
  const fimDaEmpresa = fimDasObrigacoes(perfil);
  const meses = mesesEmAtividade(ano, perfil.inicioAtividadeEm, fimDaEmpresa);
  if (meses.length === 0) return { occurrences: [], failures: [] };
  const competencias = meses.map((m) => `${ano}-${String(m).padStart(2, '0')}`);
  const trimestres = [...new Set(meses.map((m) => `${ano}-T0${Math.ceil(m / 3)}`))];
  const esperadas: ExpectedOccurrence[] = [];
  const falhas = new Map<string, unknown>();
  /** Um prazo com defeito tira do ano a obrigação dele, inteira, e só ela. */
  const isolar = (obrigacao: string, montar: () => void): void => {
    try {
      montar();
    } catch (error) {
      falhas.set(obrigacao, error);
    }
  };

  const prazo = (obrigacao: ObrigacaoComPrazo, modalidade: ModalidadePrazo, periodo: string): Pick<ExpectedOccurrence, 'dueDate' | 'dueRule' | 'dueSource' | 'dueRuleParameterId'> | null => {
    const linha = linhaDePrazo(prazos, obrigacao, modalidade, periodo, perfil.codMun);
    if (!linha) return null; // a obrigação não existe nesse período (ex.: PIS/COFINS a partir de 2027)
    const regra = regraDaLinha(linha);
    return { dueDate: vencimentoDe(regra, periodo, feriados, perfil.codMun, linha), dueRule: regra, dueSource: linha.fonte, dueRuleParameterId: linha.id };
  };
  const incluir = (obrigacao: ObrigacaoComPrazo, modalidade: ModalidadePrazo, periodos: readonly string[], pergunta?: string): void =>
    isolar(obrigacao, () => {
      for (const periodo of periodos) {
        const p = prazo(obrigacao, modalidade, periodo);
        if (p) esperadas.push({ obligation: obrigacao, period: periodo, ...p, ...(pergunta ? { pendingQuestion: pergunta } : {}) });
      }
    });
  const fim = fimDaEmpresa?.startsWith(`${ano}-`) ? fimDaEmpresa : null;
  /**
   * O último IRPJ e a última CSLL da empresa encerrada (o trimestre do evento, ou o ajuste do ano) vencem no fim do mês seguinte
   * ao evento, em quota única. O período não muda, porque é por ele que a apuração se liga à ocorrência.
   */
  const incluirDarf = (obrigacao: 'DARF_IRPJ' | 'DARF_CSLL', modalidade: ModalidadePrazo, periodo: string, ultimo: boolean): void =>
    isolar(obrigacao, () => {
      const normal = prazo(obrigacao, modalidade, periodo);
      const especial = fim && ultimo ? prazo(obrigacao, 'SITUACAO_ESPECIAL', fim) : null;
      if (!fim || !normal || !especial || especial.dueDate === normal.dueDate) return incluir(obrigacao, modalidade, [periodo]);
      esperadas.push({ obligation: obrigacao, period: periodo, ...especial, pendingQuestion: perguntaDeEncerramento(obrigacao, fim, normal.dueDate) });
    });
  /**
   * Empresa encerrada no ano: a declaração anual aparece no prazo de situação especial, que vence antes (entregar antes não dá
   * multa). No lucro o sistema sabe que a atividade parou, não se houve extinção: pergunta e diz o prazo normal. No Simples e no
   * MEI, o encerramento é a baixa, e não há o que perguntar.
   */
  const incluirAnual = (obrigacao: DeclaracaoAnual, pergunta?: string): void =>
    isolar(obrigacao, () => {
      if (!fim) return incluir(obrigacao, 'ANUAL', [String(ano)], pergunta);
      const normal = prazo(obrigacao, 'ANUAL', String(ano))?.dueDate;
      const aviso = ehDoSimples(perfil.regime) ? avisoDeBaixa(obrigacao, fim) : perguntaDeEncerramento(obrigacao, fim, normal);
      incluir(obrigacao, 'SITUACAO_ESPECIAL', [fim], [pergunta, aviso].filter(Boolean).join(' '));
    });

  const lucro = periodosIrpjCsll(perfil, ano);
  if (lucro) {
    const ativos = lucro.periodos.filter((p) => p.ativo).map((p) => p.periodo);
    for (const obrigacao of ['DARF_IRPJ', 'DARF_CSLL'] as const) {
      for (const p of ativos) incluirDarf(obrigacao, p === 'A00' ? 'AJUSTE_ANUAL' : lucro.forma === 'ANUAL' ? 'ESTIMATIVA' : 'TRIMESTRAL', `${ano}-${p}`, p === ativos.at(-1));
    }
    incluir('PIS', 'MENSAL', competencias);
    incluir('COFINS', 'MENSAL', competencias);
  }
  if (perfil.regime === 'SIMPLES') incluir('DAS', 'MENSAL', competencias);
  if (perfil.regime === 'MEI') incluir('DAS', 'MENSAL_MEI', competencias);

  for (const o of resolverObrigacoes(perfil, matriz)) {
    if (o.status !== 'OBRIGATORIA' && o.status !== 'CONDICIONAL') continue;
    switch (o.obrigacao) {
      case 'DCTFWEB':
        incluir('DCTFWEB', 'MENSAL', competencias, o.perguntaPendente);
        // Encerrada antes de dezembro, o 13º saiu na rescisão e vai na DCTFWeb do mês dela (Decreto 3.048/1999 art. 216 § 3º).
        if (meses.includes(12)) incluir('DCTFWEB', 'ANUAL', [`${ano}-13`], PERGUNTA_DO_13);
        break;
      case 'REINF':
        incluir('REINF', 'MENSAL', competencias, o.perguntaPendente);
        incluir('REINF', 'ISENTOS_TRIMESTRAL', trimestres, o.perguntaPendente);
        break;
      case 'ECD':
      case 'ECF':
      case 'DEFIS':
      case 'DASN_SIMEI':
        incluirAnual(o.obrigacao, o.perguntaPendente);
        break;
      case 'PGDAS_D': // o mensal é a ocorrência DAS; aqui só o bloco anual
        incluirAnual('PGDAS_D_ANUAL', o.perguntaPendente);
        break;
      case 'IBS_CBS_APURACAO':
        for (const tributo of ['CBS', 'IBS'] as const) isolar(tributo, () => esperadas.push(...guiasIbsCbs(tributo, competencias, prazos, feriados, perfil.codMun)));
        break;
      case 'LIVRO_CAIXA': // não se entrega
      case 'RECEITAS_ANTERIORES_OPCAO': // fora do BRIEF (criada depois dele); o prazo está na própria linha da matriz
        break;
    }
  }
  const parouEm = ehDoSimples(perfil.regime) && !perfil.baixaCnpjEm ? perfil.encerramentoAtividadeEm : null;
  if (parouEm) {
    for (const o of esperadas) {
      const depoisDaParada = primeiroDiaDoPeriodo(o.period) > parouEm || (o.period === String(ano) && ultimoDiaDoPeriodo(o.period) > parouEm);
      if (depoisDaParada) o.pendingQuestion = [o.pendingQuestion, perguntaDaBaixa(parouEm)].filter(Boolean).join(' ');
    }
  }
  return {
    occurrences: esperadas
      .filter((o) => !falhas.has(o.obligation))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.obligation.localeCompare(b.obligation) || a.period.localeCompare(b.period)),
    failures: [...falhas].map(([obligation, error]) => ({ obligation, error })),
  };
}

/** A DCTFWeb anual só se entrega com valor a declarar (IN RFB 2.237/2024 art. 7º § 2º), e o sistema não sabe se houve 13º. */
const PERGUNTA_DO_13 = 'A empresa pagou 13º salário a empregado neste ano? Se pagou, transmita a DCTFWeb do 13º até este prazo; se não, dispense com esse motivo.';

/** CBS e IBS: só com a linha de vencimento publicada para a competência. */
function guiasIbsCbs(tributo: 'CBS' | 'IBS', competencias: readonly string[], prazos: readonly LinhaLegal[], feriados: readonly LinhaLegal[], codMun: string | null): ExpectedOccurrence[] {
  return competencias.flatMap((competencia): ExpectedOccurrence[] => {
    const v = vencimentoIbsCbsDe(prazos, tributo, competencia);
    if (!v) return [];
    if (v.regra === null) throw new Error(`IBS_CBS ${v.linhaId}: regra de vencimento desconhecida '${v.valor}'.`);
    const { vencimento } = datasDeVencimento(v.regra, Number(competencia.slice(0, 4)), Number(competencia.slice(5)), feriados, codMun);
    return [{ obligation: tributo, period: competencia, dueDate: vencimento, dueRule: v.regra, dueSource: v.fonte, dueRuleParameterId: v.linhaId }];
  });
}

/**
 * BRIEF item 3 — a linha que rege o período, consultada no último dia dele: a exceção do município (`<modalidade>@<IBGE>`)
 * vence a geral, e entre as gerais vale a de `vigenteDesde` mais recente (a prorrogação é uma linha de vigência estreita).
 * `null` = o prazo existe, mas não para esse período. Nenhuma linha publicada do par ⇒ `ParametroLegalAusenteError`: a
 * obrigação não some do calendário por falta de cadastro.
 */
function linhaDePrazo(prazos: readonly LinhaLegal[], obrigacao: string, modalidade: string, periodo: string, codMun: string | null): LinhaLegal | null {
  const data = ultimoDiaDoPeriodo(periodo);
  const vigente = (disc: string): LinhaLegal | undefined => linhaLegalVigente(prazos, 'PRAZO_OBRIGACAO', obrigacao, data, disc);
  const linha = (codMun && vigente(`${modalidade}@${codMun}`)) || vigente(modalidade);
  if (linha) return linha;
  const publicada = prazos.some((l) => l.tabela === 'PRAZO_OBRIGACAO' && l.chave === obrigacao && l.discriminador === modalidade && l.status === 'PUBLISHED');
  if (!publicada) throw new ParametroLegalAusenteError('PRAZO_OBRIGACAO', data, `${obrigacao}/${modalidade}`);
  return null;
}

function regraDaLinha(linha: LinhaLegal): RegraPrazo {
  if (dataDaLinha(linha)) return 'DATA_DA_LINHA';
  const regra = REGRAS_PRAZO.find((r) => r === linha.valorTexto);
  if (!regra) throw new Error(`PRAZO_OBRIGACAO ${linha.id}: regra desconhecida '${linha.valorTexto ?? '∅'}'.`);
  return regra;
}

type DeclaracaoAnual = 'ECD' | 'ECF' | 'DEFIS' | 'PGDAS_D_ANUAL' | 'DASN_SIMEI';

/** O que muda na entrega quando houve situação especial. Os geradores de ECD e ECF montam sempre janeiro a dezembro. */
const COMO_NA_SITUACAO_ESPECIAL: Readonly<Record<DeclaracaoAnual | 'DARF_IRPJ' | 'DARF_CSLL', string>> = {
  DARF_IRPJ: 'o imposto é pago em quota única',
  DARF_CSLL: 'a contribuição é paga em quota única',
  ECD: 'o arquivo é o de situação especial, que o sistema não gera: faça no programa da Receita',
  ECF: 'o arquivo é o de situação especial, que o sistema não gera: faça no programa da Receita',
  DEFIS: 'a declaração é a de situação especial',
  PGDAS_D_ANUAL: 'as informações vão no PGDAS-D do mês em que aconteceu', // Res. CGSN 140/2018 art. 38-B § 2º
  DASN_SIMEI: 'a declaração é a de situação especial',
};

const br = (dia: string): string => dia.split('-').reverse().join('/');

const avisoDeBaixa = (obrigacao: DeclaracaoAnual, baixa: string): string => `O CNPJ foi baixado em ${br(baixa)}, e ${COMO_NA_SITUACAO_ESPECIAL[obrigacao]}.`;

const perguntaDaBaixa = (parouEm: string): string =>
  `A atividade parou em ${br(parouEm)}, e o perfil fiscal não tem a data da baixa do CNPJ. Até a baixa, as obrigações continuam. ` +
  'Se ela já saiu, informe a data: a declaração anual passa a vencer antes.';

function perguntaDeEncerramento(obrigacao: keyof typeof COMO_NA_SITUACAO_ESPECIAL, fim: string, prazoNormal: string | undefined): string {
  const seNao = prazoNormal ? ` Se não, o prazo é ${br(prazoNormal)}${obrigacao === 'ECD' || obrigacao === 'ECF' ? ', com o arquivo do ano inteiro, pela tela do SPED' : ''}.` : '';
  return `A empresa encerrou a atividade em ${br(fim)}. Houve extinção (baixa do CNPJ), cisão, fusão ou incorporação? Se sim, o prazo é este, e ${COMO_NA_SITUACAO_ESPECIAL[obrigacao]}.${seNao}`;
}
