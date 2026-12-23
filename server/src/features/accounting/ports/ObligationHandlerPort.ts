import type { TaxObligationOccurrence } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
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
  /** Falta a provisão deste registro; ausente = ele não tem provisão. */
  provisionPending?: boolean;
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
  /**
   * `true` = o registro conclui sozinho, mas a pessoa também pode marcar ou dispensar à mão, porque o cumprimento pode
   * acontecer sem o sistema saber (dono, 23/12/2026).
   */
  readonly acceptsMark?: boolean;
}

/** A apuração confirmada de um período, como o centro a vê. */
export interface ConfirmedAssessment {
  /** `false` = foi substituída ou caiu com a de um período anterior, e nenhuma está no lugar dela. */
  live: boolean;
  unitId: string;
  /** Com que entrada foi confirmada; `null` = confirmada antes de o sistema guardá-la. */
  input: Record<string, unknown> | null;
  /** O registro de cada obrigação do período. */
  records: Readonly<Record<string, OwnRecord & { preview: OccurrencePreview | null }>>;
  /** A última vez que uma pessoa confirmou este período, em qualquer versão; `null` = só a plataforma. */
  confirmedByPersonAt: Date | null;
  /** O que o serviço dono já avisou nela. */
  notice: string | null;
  /** Falta provisão nesta, ou pode ter sobrado a de uma versão anterior. */
  provisionPending: boolean;
}

/** Uma obrigação que uma pessoa marcou como paga ou entregue. */
export type MarkedObligation = Pick<TaxObligationOccurrence, 'obligation' | 'period'>;

/** CICLO-FISCAL PR-2 (itens 17 e 18) — a confirmação de uma família, sempre pelo serviço dono e pela porta da plataforma. */
export interface ObligationConfirmationPort {
  /** `true` = as obrigações da família num período são uma apuração só, e se confirmam numa chamada. */
  readonly joint: boolean;
  /** Os períodos se encadeiam só dentro do ano, ou de um ano para o outro. */
  readonly chain: 'YEAR' | 'CONTINUOUS';
  /** A apuração do período: a viva ou, sem ela, a última que valeu. `null` = nunca confirmado. */
  find(ownerUserId: string, occurrence: OccurrenceRef): Promise<ConfirmedAssessment | null>;
  /** Confirma com o valor de cada prévia; o serviço dono recusa se ele já mudou. */
  confirm(scope: AccountingScope, items: ReadonlyArray<{ occurrence: OccurrenceRef; preview: OccurrencePreview }>): Promise<void>;
  /** Completa a provisão: estorna a que sobrou e lança a que falta. Repetir não duplica. */
  provision(scope: AccountingScope, assessment: ConfirmedAssessment): Promise<void>;
  /** A viva, recalculada com a entrada dela, dá outro valor? */
  changed(scope: AccountingScope, occurrence: OccurrenceRef, assessment: ConfirmedAssessment): Promise<boolean>;
  /**
   * Alguma versão do período já saiu do sistema, ou uma pessoa marcou como cumprida uma obrigação que a leva (dono,
   * 23/12/2026: a marcação conta como entrega). Devolve o aviso para quando o valor muda depois disso.
   */
  delivered(ownerUserId: string, occurrence: OccurrenceRef, marked: readonly MarkedObligation[]): Promise<string | null>;
  /** Substitui a viva pelo valor recalculado; as seguintes da cadeia caem. Ausente = a família só avisa. */
  reconfirm?(scope: AccountingScope, occurrence: OccurrenceRef, assessment: ConfirmedAssessment): Promise<void>;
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
  /** Ausente = nada da família se confirma pela rotina. */
  readonly confirmation?: ObligationConfirmationPort;
  /** PR-2 item 17b — até o registro próprio chegar, uma provisão estimada só, pelo valor desta prévia. Repetir não duplica. */
  provisionEstimate?(scope: AccountingScope, occurrence: OccurrenceRef, preview: OccurrencePreview): Promise<void>;
  /** PR-2 item 17b — com o registro próprio feito, deixa a provisão no valor dele. Repetir não duplica. */
  settleProvision?(scope: AccountingScope, occurrence: OccurrenceRef): Promise<void>;
  /**
   * PR-2 item 17b — a obrigação deixou de existir com a estimada lançada: desfaz as do ano cujo período não está em `owed`
   * (os que ainda têm a obrigação). Vale com a família desligada: só desfaz o que a rotina lançou. Repetir não duplica.
   */
  undoEstimates?(ownerUserId: string, fiscalYear: number, owed: readonly string[], scopeOf: (unitId: string) => AccountingScope): Promise<void>;
  /** Erro nomeado do serviço dono → pré-requisito; `null` = não é pré-requisito, e o erro sobe como falha da PJ. */
  toPrerequisite(error: unknown): Prerequisite | null;
}

/**
 * CICLO-FISCAL PR-3 — no que deu a geração do arquivo de uma obrigação. `GENERATED` = há arquivo valendo, gerado agora
 * (`created`) ou antes; `humanStep` é o passo que falta à pessoa (transmitir, assinar) e vai ao aviso da ocorrência.
 */
export type FileOutcome =
  | { kind: 'GENERATED'; record: OwnRecord; created: boolean; humanStep: string }
  | { kind: 'AWAITING_PREREQUISITE'; prerequisites: Prerequisite[] }
  /** Sem fato gerador: a obrigação não é devida no período, e `reason` cita a fonte. */
  | { kind: 'WAIVED'; reason: string };

/** CICLO-FISCAL PR-3 (itens 19 a 21) — quem gera o arquivo de uma obrigação. Transmitir é sempre da pessoa. */
export interface ObligationFilePort extends ObligationRecordPort {
  /**
   * Gera pelo serviço dono e pela porta da plataforma, ou devolve o arquivo que já vale: só gera de novo se o que entrou
   * nele mudou. Erro previsto vira pré-requisito; o resto sobe como falha.
   */
  generateFile(scope: AccountingScope, occurrence: OccurrenceRef): Promise<FileOutcome>;
  /**
   * Para a obrigação que uma pessoa marcou como cumprida: o aviso quando o arquivo guardado já não é o que sairia hoje;
   * `null` = nada a avisar, inclusive sem arquivo para comparar. Não gera nada.
   */
  outdatedNotice?(scope: AccountingScope, occurrence: OccurrenceRef): Promise<string | null>;
}

/** CICLO-FISCAL PR-3 (item 22) — a declaração que a pessoa faz no portal: o sistema não gera nada, só avisa. */
export interface ObligationDeclarationPort {
  readonly obligations: readonly string[];
  humanStep(obligation: string): string;
}
