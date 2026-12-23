import { dateOnlyFromDayNumber, dayNumberFromDateOnly } from './dateOnly';
import { naoEhDiaUtilFederal, type Feriados } from '../features/packages/models/validity';

/**
 * BE-INCR-CICLO-FISCAL PR-0 — o dia útil federal mais próximo de uma data, para os dois lados. Mora em `lib/` pelo mesmo
 * motivo do `vencimentoRetencao.ts`: o calendário é de `packages/` e a contabilidade não o importa (core-boundary). Qual
 * lado usar é da regra de cada obrigação (`paises/br/models/prazoObrigacao.ts`).
 */
function andar(data: string, passo: 1 | -1, feriados: Feriados, codMun: string | null): string {
  let dia = dayNumberFromDateOnly(data);
  while (naoEhDiaUtilFederal(dia, feriados, codMun)) dia += passo;
  return dateOnlyFromDayNumber(dia);
}

/** `data`, ou o primeiro dia útil depois dela. */
export function diaUtilEmOuDepois(data: string, feriados: Feriados, codMun: string | null): string {
  return andar(data, 1, feriados, codMun);
}

/** `data`, ou o último dia útil antes dela. */
export function diaUtilEmOuAntes(data: string, feriados: Feriados, codMun: string | null): string {
  return andar(data, -1, feriados, codMun);
}
