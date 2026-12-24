import { createHash } from 'crypto';
import { dateOnlyFromDayNumber, dayNumberFromDateOnly } from '../features/accounting/models/dates';
import type { RegraVencimentoIbsCbs, TributoConsumo, VencimentoIbsCbs } from '../features/accounting/models/ibsCbsParams';
import type { MemoriaLinha } from '../features/accounting/models/taxAssessmentCalc';
import { fimDoMes } from '../features/accounting/models/taxAssessmentCalcAnual';
import { naoEhDiaUtilFederal, type Feriados } from '../features/packages/models/validity';

/**
 * IBS-CBS-2027 PR-5 (BRIEF `docs/accounting/BE-INCR-IBS-CBS-2027-brief.md` itens 22–23; ADR-INCR-IBS-CBS-2027 D6) — resumo do
 * saldo a recolher de UMA apuração mensal (um tributo) e a porta de envio. Puro: sem I/O, sem Prisma, sem `new Date` (molde
 * `mit.ts`). O Luminaris não emite guia nem transmite a apuração (art. 45 § 6º da LC 214): a porta `EnvioApuracaoIbsCbs` é
 * nomeada e NÃO tem adaptador (R5 — Integra Contador/Serpro adiado).
 */

/** Avisos do resumo (dono, 23/10). O texto vai depois do código: "CODIGO: mensagem". */
export const AVISO_RESUMO_IBS_CBS = {
  /** Sem linha `IBS_CBS/<tributo>/VENCIMENTO` publicada para a competência. */
  VENCIMENTO_NAO_PUBLICADO: 'VENCIMENTO_NAO_PUBLICADO',
  /** Linha `VENCIMENTO` publicada com regra que o código não lê (achado 2 do #861; dono 23/10: `null` + aviso, não 500). */
  VENCIMENTO_REGRA_DESCONHECIDA: 'VENCIMENTO_REGRA_DESCONHECIDA',
  /** A apuração foi substituída (SUPERSEDED): o saldo é da versão antiga (achado 3 do #861; dono 23/10: 200 + aviso). */
  APURACAO_SUBSTITUIDA: 'APURACAO_SUBSTITUIDA',
  /** Ato Conjunto 15/2026 art. 4º: o período pede recolhimento do saldo estimado antes do vencimento. */
  ESTIMATIVA: 'ESTIMATIVA',
  /** Unidade sem `codMun`: o último dia útil considera só os feriados nacionais. */
  VENCIMENTO_SEM_MUNICIPIO: 'VENCIMENTO_SEM_MUNICIPIO',
  /** saldo (débitos − créditos) < 0: nada a recolher, saldo credor do período. */
  SALDO_CREDOR: 'SALDO_CREDOR',
  /** split extinto > saldo: nada a recolher; o excesso volta ao contribuinte (Dec. 12.955 art. 27 § 1º). */
  SPLIT_EXCEDENTE: 'SPLIT_EXCEDENTE',
  /** O job de recálculo do LEGAL-PARAMS marcou a apuração (item 24). */
  PARAMETRO_LEGAL: 'PARAMETRO_LEGAL',
} as const;

export interface ApuracaoParaResumo {
  id: string;
  tributo: TributoConsumo;
  anoCalendario: number;
  mes: number;
  saldoCents: bigint;
  memoria: readonly MemoriaLinha[];
  avisoParametroLegal: string | null;
  /** `status === 'SUPERSEDED'`. */
  substituida: boolean;
}

export interface EntradaResumoIbsCbs {
  apuracao: ApuracaoParaResumo;
  /** Regra da linha `IBS_CBS/<tributo>/VENCIMENTO` vigente na competência; `null` = sem linha publicada. */
  vencimento: VencimentoIbsCbs | null;
  feriados: Feriados;
  /** IBGE de 7 dígitos do município da unidade (`FiscalProfile.codMun`), no lugar do domicílio da matriz (dono, 23/10). */
  codMun: string | null;
}

export interface ResumoIbsCbs {
  id: string;
  tributo: TributoConsumo;
  anoCalendario: number;
  mes: number;
  saldoARecolherCents: bigint;
  vencimento: string | null;
  avisos: string[];
  memoria: MemoriaLinha[];
}

const dataBr = (d: string): string => d.split('-').reverse().join('/');

const SPLIT = /^SPLIT_EXTINCAO_\d+$/;
/** O que o split payment já extinguiu, somado da memória da apuração. */
export const splitExtinto = (memoria: readonly MemoriaLinha[]): bigint => memoria.filter((l) => SPLIT.test(l.codigo)).reduce((s, l) => s + BigInt(l.valorCents), 0n);

/**
 * Dia útil do art. 45 p.ú. (Decreto 12.955/2026, redação do Decreto 13.194/2026; Res. CGIBS 6/2026, redação da Res. 23/2026):
 * fora fim de semana, feriado nacional, estadual ou municipal e dia sem expediente bancário (Carnaval, Sexta-feira da Paixão
 * e Corpus Christi por `naoEhDiaUtilFederal`; o último dia útil do ano, sem atendimento ao público, Res. CMN 4.880/2020).
 */
function diaUtilAte(dia: number, feriados: Feriados, codMun: string | null): number {
  const recua = (n: number): number => {
    let d = n;
    while (naoEhDiaUtilFederal(d, feriados, codMun)) d -= 1;
    return d;
  };
  const util = recua(dia);
  const fimDoAno = recua(dayNumberFromDateOnly(`${dateOnlyFromDayNumber(util).slice(0, 4)}-12-31`));
  return util === fimDoAno ? recua(util - 1) : util;
}

/** O mês `n` meses depois da competência, como [ano, mês]. */
function mesDepois(ano: number, mes: number, n: number): [number, number] {
  const total = ano * 12 + (mes - 1) + n;
  return [Math.floor(total / 12), (total % 12) + 1];
}

function ultimoDiaUtilDoMes(ano: number, mes: number, feriados: Feriados, codMun: string | null): string {
  return dateOnlyFromDayNumber(diaUtilAte(dayNumberFromDateOnly(fimDoMes(ano, mes)), feriados, codMun));
}

/** Regra geral do art. 45 caput: o último dia útil do mês seguinte ao da competência. */
export function ultimoDiaUtilDoMesSeguinte(ano: number, mes: number, feriados: Feriados, codMun: string | null): string {
  return ultimoDiaUtilDoMes(...mesDepois(ano, mes, 1), feriados, codMun);
}

/**
 * Vencimento pela regra da linha. `estimativa` = até quando recolher o saldo estimado (Ato Conjunto 15/2026 art. 4º), só nas
 * regras do art. 3º; `null` quando o período não tem estimativa.
 */
export function datasDeVencimento(
  regra: RegraVencimentoIbsCbs, ano: number, mes: number, feriados: Feriados, codMun: string | null,
): { vencimento: string; estimativa: string | null } {
  const mesSeguinte = ultimoDiaUtilDoMesSeguinte(ano, mes, feriados, codMun);
  const [a2, m2] = mesDepois(ano, mes, 2);
  switch (regra) {
    case 'ULTIMO_DIA_UTIL_MES_SEGUINTE':
      return { vencimento: mesSeguinte, estimativa: null };
    case 'ULTIMO_DIA_UTIL_ABRIL_2027':
      return { vencimento: ultimoDiaUtilDoMes(2027, 4, feriados, codMun), estimativa: null };
    case 'ULTIMO_DIA_UTIL_SEGUNDO_MES_SEGUINTE':
      return { vencimento: ultimoDiaUtilDoMes(a2, m2, feriados, codMun), estimativa: mesSeguinte };
    case 'DIA_15_SEGUNDO_MES_SEGUINTE': {
      const dia15 = dayNumberFromDateOnly(`${a2}-${String(m2).padStart(2, '0')}-15`);
      return { vencimento: dateOnlyFromDayNumber(diaUtilAte(dia15, feriados, codMun)), estimativa: mesSeguinte };
    }
  }
}

/**
 * Item 22 — saldo a recolher = `saldoCents` − Σ `SPLIT_EXTINCAO_n` (Dec. 12.955 art. 44 § 3º), nunca negativo: ≤ 0 ⇒ 0 com aviso
 * `SALDO_CREDOR` ou `SPLIT_EXCEDENTE` (dono, 23/10). Vencimento pela regra da linha; sem linha publicada ⇒ `null` + aviso
 * (não 400).
 */
export function resumoIbsCbs(e: EntradaResumoIbsCbs): ResumoIbsCbs {
  const a = e.apuracao;
  const split = splitExtinto(a.memoria);
  const liquido = a.saldoCents - split;
  const avisos: string[] = [];
  if (a.substituida) {
    avisos.push(`${AVISO_RESUMO_IBS_CBS.APURACAO_SUBSTITUIDA}: esta versão da apuração foi substituída — saldo e vencimento são da versão antiga; não recolha por ela, consulte a apuração confirmada vigente.`);
  }
  if (a.saldoCents < 0n) {
    avisos.push(`${AVISO_RESUMO_IBS_CBS.SALDO_CREDOR}: saldo credor de ${-a.saldoCents} centavos no período — nada a recolher (LC 214/2025 art. 45).`);
  } else if (liquido < 0n) {
    avisos.push(`${AVISO_RESUMO_IBS_CBS.SPLIT_EXCEDENTE}: split extinto (${split}) maior que o saldo (${a.saldoCents}) — nada a recolher; o excesso de ${-liquido} centavos volta ao contribuinte (Decreto 12.955/2026 art. 27 § 1º).`);
  }
  let vencimento: string | null = null;
  if (!e.vencimento) {
    avisos.push(`${AVISO_RESUMO_IBS_CBS.VENCIMENTO_NAO_PUBLICADO}: vencimento do ${a.tributo} ainda não publicado para esta competência.`);
  } else if (e.vencimento.regra === null) {
    avisos.push(`${AVISO_RESUMO_IBS_CBS.VENCIMENTO_REGRA_DESCONHECIDA}: a linha ${e.vencimento.linhaId} (${a.tributo}/VENCIMENTO) tem regra desconhecida '${e.vencimento.valor}' — vencimento não calculado; corrija a linha no LEGAL-PARAMS.`);
  } else {
    const datas = datasDeVencimento(e.vencimento.regra, a.anoCalendario, a.mes, e.feriados, e.codMun);
    vencimento = datas.vencimento;
    if (datas.estimativa !== null && liquido > 0n && !a.substituida) {
      avisos.push(`${AVISO_RESUMO_IBS_CBS.ESTIMATIVA}: recolha o saldo estimado até ${dataBr(datas.estimativa)} e o restante até ${dataBr(datas.vencimento)}; quem paga o saldo inteiro até ${dataBr(datas.estimativa)} fica dispensado da estimativa (Ato Conjunto RFB/CGIBS 15/2026 arts. 3º e 4º). O saldo mostrado não desconta estimativa já paga.`);
    }
    if (e.codMun === null) avisos.push(`${AVISO_RESUMO_IBS_CBS.VENCIMENTO_SEM_MUNICIPIO}: unidade sem município no perfil fiscal — o vencimento considera só os feriados nacionais.`);
  }
  if (a.avisoParametroLegal) avisos.push(`${AVISO_RESUMO_IBS_CBS.PARAMETRO_LEGAL}: ${a.avisoParametroLegal}`);
  return {
    id: a.id,
    tributo: a.tributo,
    anoCalendario: a.anoCalendario,
    mes: a.mes,
    saldoARecolherCents: liquido > 0n ? liquido : 0n,
    vencimento,
    avisos,
    memoria: [...a.memoria],
  };
}

/** Item 23 — o que a porta entrega a um transmissor (adaptador nenhum, R5). Centavos em string inteira. */
export interface EnvioIbsCbs {
  apuracaoId: string;
  tributo: TributoConsumo;
  periodo: string; // AAAA-MM
  saldoARecolherCents: string;
  vencimento: string | null;
  /** sha256 do JSON canônico acima — o transmissor futuro prova o que recebeu. */
  sha256: string;
}

/** Porta de envio da apuração (LC 214 art. 45 § 6º). Nenhuma implementação neste nó (R5). */
export interface EnvioApuracaoIbsCbs {
  enviar(envio: EnvioIbsCbs): Promise<{ protocolo: string }>;
}

/** Item 23 — função pura que monta o envio a partir do resumo. */
export function montarEnvioApuracaoIbsCbs(r: ResumoIbsCbs): EnvioIbsCbs {
  const corpo = {
    apuracaoId: r.id,
    tributo: r.tributo,
    periodo: `${r.anoCalendario}-${String(r.mes).padStart(2, '0')}`,
    saldoARecolherCents: r.saldoARecolherCents.toString(),
    vencimento: r.vencimento,
  };
  return { ...corpo, sha256: createHash('sha256').update(JSON.stringify(corpo)).digest('hex') };
}
