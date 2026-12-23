import { diaUtilEmOuAntes, diaUtilEmOuDepois } from '../../../../../lib/diaUtil';
import { prazoReinfIsentos, prazoReinfMensal } from '../../../../../lib/prazoReinf';
import { ultimoDiaUtilFederalDoMesSeguinte } from '../../../../../lib/vencimentoRetencao';
import type { LinhaLegal } from '../../../../legalParameters/public/legalParameter.types';
import { fimDoMes } from '../../../models/taxAssessmentCalcAnual';
import type { RegraPrazo } from './cicloFiscal';

/**
 * BE-INCR-CICLO-FISCAL PR-0 (BRIEF item 2) — o vencimento de uma obrigação pela regra da linha `PRAZO_OBRIGACAO`, puro.
 * Fontes e textos literais: dossiê `pesquisas-legais/ciclo-fiscal-prazos` §1 e §2.
 *
 * Feriado do município (`codMun`) só entra onde a norma fala em expediente bancário (DAS, PIS/COFINS): o banco do lugar é
 * que fecha (BRIEF §9 item 1). DARF de IRPJ/CSLL e entrega de declaração usam só o calendário federal, como
 * `vencimentoQuotaUnica` e `prazoReinfMensal`, para o mesmo prazo não ter duas respostas.
 */
export function vencimentoDe(regra: RegraPrazo, periodo: string, feriados: readonly LinhaLegal[], codMun: string | null, linha?: LinhaLegal): string {
  const { ano, mes } = fimDoPeriodo(periodo);
  switch (regra) {
    case 'DIA_20_ADIA':
      return diaUtilEmOuDepois(diaDoMesSeguinte(ano, mes, 20), feriados, codMun);
    case 'DIA_25_ANTECIPA':
      return diaUtilEmOuAntes(diaDoMesSeguinte(ano, mes, 25), feriados, codMun);
    case 'DIA_15_ADIA':
      return prazoReinfMensal(competencia(ano, mes), feriados);
    case 'DIA_15_2O_MES_POS_TRIMESTRE_ADIA':
      return prazoReinfIsentos(competencia(ano, mes), feriados);
    case 'ULTIMO_DIA_UTIL_MES_SEGUINTE': // entrega: o último dia útil do ano serve
      return diaUtilEmOuAntes(fimDoMes(mes === 12 ? ano + 1 : ano, (mes % 12) + 1), feriados, null);
    case 'ULTIMO_DIA_UTIL_BANCARIO_MES_SEGUINTE': // pagamento: o último dia útil do ano não serve
      return ultimoDiaUtilFederalDoMesSeguinte(ano, mes, feriados, null);
    case 'ULTIMO_DIA_UTIL_MARCO_ANO_SEGUINTE':
      return ultimoDiaUtilFederalDoMesSeguinte(ano + 1, 2, feriados, null);
    case 'ULTIMO_DIA_UTIL_JUNHO_ANO_SEGUINTE':
      return diaUtilEmOuAntes(fimDoMes(ano + 1, 6), feriados, null);
    case 'ULTIMO_DIA_UTIL_JULHO_ANO_SEGUINTE':
      return diaUtilEmOuAntes(fimDoMes(ano + 1, 7), feriados, null);
    case 'DIA_20_DEZEMBRO_ANTECIPA': // a DCTFWeb do 13º vence dentro do próprio ano
      return diaUtilEmOuAntes(`${ano}-12-20`, feriados, null);
    // Situação especial: o prazo sai do mês do evento. Em `fimDoMes`, os meses 13 a 15 são os primeiros do ano seguinte.
    case 'ULTIMO_DIA_UTIL_JUNHO_OU_MES_SEGUINTE':
      return diaUtilEmOuAntes(fimDoMes(ano, mes <= 5 ? 6 : mes + 1), feriados, null);
    case 'ULTIMO_DIA_UTIL_JULHO_OU_3O_MES_SEGUINTE':
      return diaUtilEmOuAntes(fimDoMes(ano, mes <= 4 ? 7 : mes + 3), feriados, null);
    // Data fixa: a norma não traz regra de dia não útil, então o prazo não muda (BRIEF §9 item 4).
    case 'DATA_FIXA_31_MARCO_ANO_SEGUINTE':
    case 'JANELA_JAN_MAR': // o fim da janela
      return `${ano + 1}-03-31`;
    case 'DATA_FIXA_ULTIMO_DIA_MAIO':
      return `${ano + 1}-05-31`;
    case 'DATA_FIXA_30_JUNHO_OU_FIM_DO_MES_SEGUINTE':
      return fimDoMes(ano, mes <= 4 ? 6 : mes + 1);
    case 'DATA_DA_LINHA': {
      const data = linha && dataDaLinha(linha);
      if (!data) throw new Error(`PRAZO_OBRIGACAO ${linha?.id ?? 'sem linha'}: regra DATA_DA_LINHA sem valorJson.data.`);
      return data;
    }
  }
}

/** A data de uma linha de prorrogação (`valorJson = {"data":"AAAA-MM-DD"}`); `null` se a linha não é de prorrogação. */
export function dataDaLinha(linha: Pick<LinhaLegal, 'valorJson'>): string | null {
  if (linha.valorJson === null) return null;
  const { data } = JSON.parse(linha.valorJson) as { data?: unknown };
  return typeof data === 'string' ? data : null;
}

/** Último dia (date-only) do período — a data em que a vigência da linha é consultada. */
export function ultimoDiaDoPeriodo(periodo: string): string {
  const { ano, mes } = fimDoPeriodo(periodo);
  if (periodo.endsWith('-13')) return `${ano}-12-01`;
  return periodo.length === 10 ? periodo : fimDoMes(ano, mes);
}

/** Primeiro dia (date-only) do período. */
export function primeiroDiaDoPeriodo(periodo: string): string {
  const { ano, mes } = fimDoPeriodo(periodo);
  const anual = periodo.length === 4 || periodo.length === 10 || /-(A00|13)$/.test(periodo);
  return `${ano}-${pad2(anual ? 1 : periodo.includes('-T') ? mes - 2 : mes)}-01`;
}

/**
 * Ano e último mês do período: `2026-11` · `2026-T03` · `2026-A05` · `2026-A00` e `2026` (o ano inteiro) · `2026-13` (o 13º,
 * no código do eSocial) · `2026-03-20` (situação especial: do começo do ano ao dia do evento). O 13º conta
 * como acabado em 1º/12: vence em 20/12, só se marca período já acabado, e quem acompanha desde dezembro ainda o entrega.
 */
function fimDoPeriodo(periodo: string): { ano: number; mes: number } {
  if (/^\d{4}-13$/.test(periodo)) return { ano: Number(periodo.slice(0, 4)), mes: 12 };
  const m = /^(\d{4})(?:-(?:(0[1-9]|1[0-2])(?:-\d{2})?|T0([1-4])|A(0\d|1[0-2])))?$/.exec(periodo);
  if (!m) throw new Error(`período inválido: '${periodo}' (esperado AAAA, AAAA-MM, AAAA-MM-DD, AAAA-13, AAAA-T0n ou AAAA-Ann)`);
  return { ano: Number(m[1]), mes: Number(m[2] ?? (m[3] ? Number(m[3]) * 3 : m[4])) || 12 };
}

const pad2 = (n: number): string => String(n).padStart(2, '0');
const competencia = (ano: number, mes: number): string => `${ano}-${pad2(mes)}`;
const diaDoMesSeguinte = (ano: number, mes: number, dia: number): string => (mes === 12 ? `${ano + 1}-01-${dia}` : `${ano}-${pad2(mes + 1)}-${dia}`);
