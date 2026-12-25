import { dateOnlyFromDayNumber, dayNumberFromDateOnly } from '../features/platform/models/dates';
import { naoEhDiaUtilFederal, type Feriados } from '../features/packages/models/validity';

/**
 * BE-INCR-RETENCOES-FONTE PR-1 (BRIEF item 4, C8) — vencimento do título de imposto da retenção, puro. Mora em `lib/` e não
 * em `accounting/models/` (caminho do BRIEF) porque o núcleo contábil não importa `packages/` (core-boundary, KIT-SETOR item
 * 42); mesmo arranjo do `ibsCbsApuracao.ts`.
 *
 * O dia 20 do mês seguinte à competência, recuado ao dia útil anterior se cair em sábado, domingo ou feriado (nacional,
 * estadual ou municipal — tabelas `FERIADO_NACIONAL`/`FERIADO_LOCAL`, a mesma regra de `isHoliday`). As três leis dão o mesmo
 * resultado (dossiê pesquisas-legais/brief-2026-10-22-retencoes-fonte §1):
 * - IRRF: "último dia útil do 2º decêndio do mês subsequente" (Lei 11.196/2005 art. 70 I "e") — competência do fato gerador;
 * - CSRF: idem (Lei 10.833/2003 art. 35) — competência do pagamento;
 * - INSS 11%: "até o dia 20 do mês subsequente ao da emissão … ou até o dia útil imediatamente anterior" (Lei 8.212 art. 31)
 *   — competência da emissão da NF.
 * O IRRF-DISTRIBUICAO reusa esta função (C8). `competencia` = `YYYY-MM`.
 */
export function ultimoDiaUtilAteDia20(competencia: string, feriados: Feriados, codMun: string | null): string {
  const m = /^(\d{4})-(\d{2})$/.exec(competencia);
  if (!m) throw new Error(`competência inválida: '${competencia}' (esperado YYYY-MM)`);
  const ano = parseInt(m[1], 10);
  const mes = parseInt(m[2], 10);
  if (mes < 1 || mes > 12) throw new Error(`competência inválida: '${competencia}' (esperado YYYY-MM)`);
  const [a, ms] = mes === 12 ? [ano + 1, 1] : [ano, mes + 1];
  let dia = dayNumberFromDateOnly(`${a}-${String(ms).padStart(2, '0')}-20`);
  while (naoEhDiaUtilFederal(dia, feriados, codMun)) dia -= 1;
  return dateOnlyFromDayNumber(dia);
}

/**
 * L-20261201-140003-580c — ponte do núcleo contábil (que não importa `packages/`) para o dia útil de prazo federal:
 * `naoEhDiaUtilFederal` com feriado nacional e os móveis sem expediente (Carnaval, Paixão, Corpus Christi). Usado pelo
 * vencimento do IRRF do JCP (`interestOnEquity.ts`).
 */
export function ehDiaUtilFederal(dateOnly: string, feriados: Feriados): boolean {
  return !naoEhDiaUtilFederal(dayNumberFromDateOnly(dateOnly), feriados, null);
}

/**
 * L-20261201-124235-cafd — último dia útil federal do mês seguinte a `mes` (dezembro ⇒ janeiro do ano seguinte): DARF de
 * IRPJ/CSLL (Lei 9.430/1996 arts. 5º e 6º; `vencimentoQuotaUnica`). Mesma régua de dia útil federal da retenção.
 *
 * L-20261201-140004-e5d6 — é prazo de PAGAMENTO: o último dia útil do ano também não serve (Res. CMN 4.880/2020 art. 3º:
 * sem atendimento presencial, só operações entre instituições). Agenda RFB: estimativa de nov/2025 em 30/12/2025 e de
 * nov/2022 em 29/12/2022 (31/12/2022 sábado) — dossiê pesquisas-legais/prazo-pagamento-31-12. Prazo de ENTREGA de
 * declaração não passa por aqui.
 */
export function ultimoDiaUtilFederalDoMesSeguinte(ano: number, mes: number, feriados: Feriados, codMun: string | null): string {
  const [a, m] = mes >= 11 ? [ano + 1, mes - 10] : [ano, mes + 2];
  let dia = dayNumberFromDateOnly(`${a}-${String(m).padStart(2, '0')}-01`) - 1;
  while (naoEhDiaUtilFederal(dia, feriados, codMun)) dia -= 1;
  if (m === 1) {
    // `m` é o mês depois do vencimento: 1 ⇒ vence em dezembro e `dia` é o último dia útil do ano ⇒ recua ao útil anterior.
    dia -= 1;
    while (naoEhDiaUtilFederal(dia, feriados, codMun)) dia -= 1;
  }
  return dateOnlyFromDayNumber(dia);
}
