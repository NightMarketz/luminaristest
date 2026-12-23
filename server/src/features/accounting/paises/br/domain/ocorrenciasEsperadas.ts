import { datasDeVencimento } from '../../../../../lib/ibsCbsApuracao';
import { linhaLegalVigente, ParametroLegalAusenteError } from '../../../../legalParameters/public/legalParameter';
import type { LinhaLegal } from '../../../../legalParameters/public/legalParameter.types';
import type { ExpectedOccurrence } from '../../../models/complianceCycle';
import { vencimentoIbsCbsDe } from '../../../models/ibsCbsParams';
import { resolverObrigacoes, type LinhaMatriz } from '../../../models/obrigacoesPorRegime';
import { mesesEmAtividade } from '../../../models/taxAssessmentCalcAnual';
import { REGRAS_PRAZO, type ModalidadePrazo, type ObrigacaoComPrazo, type PerfilDoAno, type RegraPrazo } from '../models/cicloFiscal';
import { periodosIrpjCsll } from '../models/periodosEsperados';
import { dataDaLinha, ultimoDiaDoPeriodo, vencimentoDe } from '../models/prazoObrigacao';

/**
 * BRIEF item 4 — o que a lei espera da PJ no `ano`, por vencimento. As guias vêm do regime; as declarações, da matriz
 * `OBRIGACAO_REGIME` vigente em 31/12 do ano (`matriz`): `OBRIGATORIA` entra, `CONDICIONAL` entra com a pergunta pendente,
 * `FACULTATIVA` e `NAO_SE_APLICA` ficam fora. `prazos` = fotografia de `PRAZO_OBRIGACAO` + `IBS_CBS`. O DAS do MEI não
 * entra: o prazo dele ainda não foi lido na lei (BRIEF §9 item 2).
 */
export function ocorrenciasEsperadas(
  perfil: PerfilDoAno,
  matriz: readonly LinhaMatriz[],
  prazos: readonly LinhaLegal[],
  feriados: readonly LinhaLegal[],
  ano: number,
): ExpectedOccurrence[] {
  const meses = mesesEmAtividade(ano, perfil.inicioAtividadeEm, perfil.encerramentoAtividadeEm);
  if (meses.length === 0) return [];
  const competencias = meses.map((m) => `${ano}-${String(m).padStart(2, '0')}`);
  const trimestres = [...new Set(meses.map((m) => `${ano}-T0${Math.ceil(m / 3)}`))];
  const esperadas: ExpectedOccurrence[] = [];

  const incluir = (obrigacao: ObrigacaoComPrazo, modalidade: ModalidadePrazo, periodos: readonly string[], pergunta?: string): void => {
    for (const periodo of periodos) {
      const linha = linhaDePrazo(prazos, obrigacao, modalidade, periodo, perfil.codMun);
      if (!linha) continue; // a obrigação não existe nesse período (ex.: PIS/COFINS a partir de 2027)
      const regra = regraDaLinha(linha);
      esperadas.push({
        obligation: obrigacao,
        period: periodo,
        dueDate: vencimentoDe(regra, periodo, feriados, perfil.codMun, linha),
        dueRule: regra,
        dueSource: linha.fonte,
        dueRuleParameterId: linha.id,
        ...(pergunta ? { pendingQuestion: pergunta } : {}),
      });
    }
  };

  const lucro = periodosIrpjCsll(perfil, ano);
  if (lucro) {
    const ativos = lucro.periodos.filter((p) => p.ativo).map((p) => p.periodo);
    for (const obrigacao of ['DARF_IRPJ', 'DARF_CSLL'] as const) {
      for (const p of ativos) incluir(obrigacao, p === 'A00' ? 'AJUSTE_ANUAL' : lucro.forma === 'ANUAL' ? 'ESTIMATIVA' : 'TRIMESTRAL', [`${ano}-${p}`]);
    }
    incluir('PIS', 'MENSAL', competencias);
    incluir('COFINS', 'MENSAL', competencias);
  }
  if (perfil.regime === 'SIMPLES') incluir('DAS', 'MENSAL', competencias);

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
        incluir(o.obrigacao, 'ANUAL', [String(ano)], o.perguntaPendente ?? perguntaDeEncerramento(perfil, ano));
        break;
      case 'PGDAS_D': // o mensal é a ocorrência DAS; aqui só o bloco anual
        incluir('PGDAS_D_ANUAL', 'ANUAL', [String(ano)], o.perguntaPendente ?? perguntaDeEncerramento(perfil, ano));
        break;
      case 'IBS_CBS_APURACAO':
        esperadas.push(...guiasIbsCbs(competencias, prazos, feriados, perfil.codMun));
        break;
      case 'LIVRO_CAIXA': // não se entrega
      case 'RECEITAS_ANTERIORES_OPCAO': // fora do BRIEF (criada depois dele); o prazo está na própria linha da matriz
        break;
    }
  }
  return esperadas.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.obligation.localeCompare(b.obligation) || a.period.localeCompare(b.period));
}

/** A DCTFWeb anual só se entrega com valor a declarar (IN RFB 2.237/2024 art. 7º § 2º), e o sistema não sabe se houve 13º. */
const PERGUNTA_DO_13 = 'A empresa pagou 13º salário a empregado neste ano? Se pagou, transmita a DCTFWeb do 13º até este prazo; se não, dispense com esse motivo.';

/** CBS e IBS: só com a linha de vencimento publicada para a competência. */
function guiasIbsCbs(competencias: readonly string[], prazos: readonly LinhaLegal[], feriados: readonly LinhaLegal[], codMun: string | null): ExpectedOccurrence[] {
  return (['CBS', 'IBS'] as const).flatMap((tributo) => competencias.flatMap((competencia): ExpectedOccurrence[] => {
    const v = vencimentoIbsCbsDe(prazos, tributo, competencia);
    if (!v) return [];
    if (v.regra === null) throw new Error(`IBS_CBS ${v.linhaId}: regra de vencimento desconhecida '${v.valor}'.`);
    const { vencimento } = datasDeVencimento(v.regra, Number(competencia.slice(0, 4)), Number(competencia.slice(5)), feriados, codMun);
    return [{ obligation: tributo, period: competencia, dueDate: vencimento, dueRule: v.regra, dueSource: v.fonte, dueRuleParameterId: v.linhaId }];
  }));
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

/**
 * Empresa encerrada no ano: a declaração tem prazo próprio, mais cedo (IN RFB 2.003 art. 5º § 3º e IN RFB 2.004 art. 3º
 * § 2º), que esta tabela ainda não calcula. A ocorrência leva a pergunta para não mostrar o prazo normal como certo.
 */
function perguntaDeEncerramento(perfil: PerfilDoAno, ano: number): string | undefined {
  if (!perfil.encerramentoAtividadeEm?.startsWith(`${ano}-`)) return undefined;
  return `A empresa encerrou a atividade em ${perfil.encerramentoAtividadeEm}. Houve extinção? O prazo de situação especial vence antes deste.`;
}
