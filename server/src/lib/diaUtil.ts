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

/** O n-ésimo dia útil depois de `data`; se o mês não tiver tantos, segue pelo seguinte. */
export function enesimoDiaUtilDepois(data: string, n: number, feriados: Feriados, codMun: string | null): string {
  let dia = data;
  for (let i = 0; i < n; i += 1) dia = andar(dateOnlyFromDayNumber(dayNumberFromDateOnly(dia) + 1), 1, feriados, codMun);
  return dia;
}

/** Conta os dias úteis depois de `hoje` até uma data, inclusive; 0 se ela é hoje ou já passou. Serve a uma lista inteira. */
export function contadorDeDiasUteis(hoje: string, feriados: Feriados, codMun: string | null): (data: string) => number {
  const inicio = dayNumberFromDateOnly(hoje);
  const uteisAte = [0]; // uteisAte[n] = dias úteis nos n dias depois de hoje
  return (data) => {
    const dias = Math.max(dayNumberFromDateOnly(data) - inicio, 0);
    for (let n = uteisAte.length; n <= dias; n += 1) uteisAte.push(uteisAte[n - 1] + (naoEhDiaUtilFederal(inicio + n, feriados, codMun) ? 0 : 1));
    return uteisAte[dias];
  };
}
