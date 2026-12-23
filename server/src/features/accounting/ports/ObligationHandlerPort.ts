import type { TaxObligationOccurrence } from 'generated/prisma';
import type { AccountingScope } from '../models/AccountingScope';
import type { OccurrencePreview, Prerequisite } from '../models/complianceCycle';

export type OccurrenceRef = Pick<TaxObligationOccurrence, 'id' | 'obligation' | 'period' | 'fiscalYear' | 'dueDate' | 'informedInput'>;

export interface PreviewOutcome {
  preview: OccurrencePreview;
  /** O que ainda falta para confirmar, mesmo com o valor já calculado (ex.: contas da provisão). */
  prerequisites: Prerequisite[];
  /** Depois desta prévia, só falta um passo que a pessoa faz fora do sistema: o texto vai ao aviso da ocorrência. */
  humanStep?: string;
}

/** O registro, noutra parte do sistema, de que a obrigação já foi cumprida; vira a origem da ocorrência. */
export interface OwnRecord {
  sourceType: string;
  sourceId: string;
}

/** CICLO-FISCAL PR-2 (item 14) — quem sabe dizer se a obrigação já está registrada no sistema. */
export interface ObligationRecordPort {
  readonly family: string;
  readonly obligations: readonly string[];
  /**
   * Presente = a obrigação tem registro próprio: a pessoa não a marca à mão e o estado sai do registro. `null` = o registro
   * ainda não existe.
   */
  ownRecordState?(ownerUserId: string, occurrence: OccurrenceRef): Promise<OwnRecord | null>;
}

/**
 * BE-INCR-CICLO-FISCAL PR-1 (BRIEF itens 6 a 8) — quem cumpre uma família de obrigações, com o serviço dono por trás. A
 * lista é fixa no `lib/factory.ts` e a ordem dela é a de processamento; não há registro dinâmico (ADR-DOMAIN-MOTOR-rejected).
 */
export interface ObligationHandlerPort extends ObligationRecordPort {
  /** F-CF-10 a: a unidade da última apuração confirmada da família (o ano da ocorrência ou o anterior). */
  lastConfirmedUnit(ownerUserId: string, fiscalYear: number): Promise<string | null>;
  preview(scope: AccountingScope, occurrence: OccurrenceRef): Promise<PreviewOutcome>;
  /**
   * PR-2 item 15 — confere a entrada que a pessoa informa para a ocorrência, pelo mesmo schema da prévia da família (inválida
   * ⇒ 400), e devolve o que guardar. Ausente = a família não aceita entrada.
   */
  parseInput?(raw: unknown, occurrence: OccurrenceRef): Record<string, unknown>;
  /** Erro nomeado do serviço dono → pré-requisito; `null` = não é pré-requisito, e o erro sobe como falha da PJ. */
  toPrerequisite(error: unknown): Prerequisite | null;
}
