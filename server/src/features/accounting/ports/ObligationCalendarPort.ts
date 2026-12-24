import type { ExpectedYear } from '../models/complianceCycle';

/**
 * BE-INCR-CICLO-FISCAL PR-1 (nó CICLO-FISCAL, BRIEF §7) — o calendário de obrigações do país da empresa. O centro guarda e
 * processa as ocorrências; quais existem, quando vencem e o que é dia útil é da borda (BR: `CalendarioObrigacoesBrAdapter`).
 */
export interface ObligationCalendarPort {
  /** Os códigos de pré-requisito que o país soma aos `CENTER_PREREQUISITES`. */
  readonly countryPrerequisites: readonly string[];
  /** Quantos anos depois do ano-calendário o que se deve dele ainda pode mudar. A rotina não olha para antes disso. */
  readonly reviewableYears: number;
  /**
   * O que a lei espera da PJ no ano, por vencimento. Sem perfil fiscal do ano, o que o do ano anterior faz esperar, cada
   * ocorrência com a pergunta que pede o cadastro; `null` = nem isso. O prazo que não sai derruba só a obrigação dele.
   */
  expectedOccurrences(ownerUserId: string, fiscalYear: number): Promise<ExpectedYear | null>;
  /** Primeiro e último dia (date-only) do período; a ocorrência só é processada depois do último. */
  periodBounds(period: string): { start: string; end: string };
  /** Conta os dias úteis depois de `today` até `dueDate`, inclusive; 0 se o prazo é hoje ou já passou. */
  businessDayCounter(ownerUserId: string, today: string): Promise<(dueDate: string) => number>;
  /** PR-2 item 17: o dia de corte de um período, o n-ésimo dia útil do mês seguinte ao fim dele. */
  cutoffDays(ownerUserId: string, businessDay: number): Promise<(period: string) => string>;
}
