import type { TaxObligationOccurrence } from 'generated/prisma';
import type { AccountingScope } from '../models/AccountingScope';
import type { OccurrencePreview, Prerequisite } from '../models/complianceCycle';

export type OccurrenceRef = Pick<TaxObligationOccurrence, 'id' | 'obligation' | 'period' | 'fiscalYear' | 'dueDate'>;

export interface PreviewOutcome {
  preview: OccurrencePreview;
  /** O que ainda falta para confirmar, mesmo com o valor já calculado (ex.: contas da provisão). */
  prerequisites: Prerequisite[];
  /** Depois desta prévia, só falta um passo que a pessoa faz fora do sistema: o texto vai ao aviso da ocorrência. */
  humanStep?: string;
}

/**
 * BE-INCR-CICLO-FISCAL PR-1 (BRIEF itens 6 a 8) — quem cumpre uma família de obrigações, com o serviço dono por trás. A
 * lista é fixa no `lib/factory.ts` e a ordem dela é a de processamento; não há registro dinâmico (ADR-DOMAIN-MOTOR-rejected).
 */
export interface ObligationHandlerPort {
  readonly family: string;
  readonly obligations: readonly string[];
  /** F-CF-10 a: a unidade da última apuração confirmada da família (o ano da ocorrência ou o anterior). */
  lastConfirmedUnit(ownerUserId: string, fiscalYear: number): Promise<string | null>;
  preview(scope: AccountingScope, occurrence: OccurrenceRef): Promise<PreviewOutcome>;
  /** Erro nomeado do serviço dono → pré-requisito; `null` = não é pré-requisito, e o erro sobe como falha da PJ. */
  toPrerequisite(error: unknown): Prerequisite | null;
}
