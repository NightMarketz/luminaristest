import { ConflictError, ValidationError } from '../../../lib/errors';

/**
 * BE-INCR-CICLO-FISCAL PR-0 (nó CICLO-FISCAL, BRIEF §7) — o ciclo de vida de uma ocorrência do calendário de obrigações,
 * puro e sem país: `obligation` e `dueRule` são códigos que a borda declara (BR: `paises/br/models/cicloFiscal.ts`).
 */
export const OCCURRENCE_STATES = [
  'EXPECTED', // o período ainda não acabou
  'AWAITING_PREREQUISITE', // `prerequisites` não vazio
  'PREVIEW_CALCULATED',
  'CONFIRMED', // apuração confirmada viva (`sourceId`)
  'FILE_GENERATED',
  'AWAITING_HUMAN', // falta o passo que só a pessoa faz (transmitir, assinar, pagar)
  'COMPLETED', // derivado do registro próprio ou marcado (entregue/pago)
  'WAIVED', // sem fato gerador, ou dispensado com motivo
] as const;
export type OccurrenceState = (typeof OCCURRENCE_STATES)[number];

/**
 * As transições permitidas. Acréscimo ao esboço do BRIEF §7: a obrigação sem prévia de valor (declaração) sai de `EXPECTED`
 * ou `AWAITING_PREREQUISITE` direto para `FILE_GENERATED` (itens 19 a 21) ou `AWAITING_HUMAN` (itens 14 e 22); sem isso ela
 * teria de passar por uma `PREVIEW_CALCULATED` que nunca existiu. As finais só saem quando a pessoa desfaz a própria marcação
 * (dono, 23/12/2026), e voltam ao começo: a rotina refaz o resto.
 */
export const OCCURRENCE_TRANSITIONS: Readonly<Record<OccurrenceState, readonly OccurrenceState[]>> = {
  EXPECTED: ['AWAITING_PREREQUISITE', 'PREVIEW_CALCULATED', 'FILE_GENERATED', 'AWAITING_HUMAN', 'WAIVED'],
  AWAITING_PREREQUISITE: ['PREVIEW_CALCULATED', 'FILE_GENERATED', 'AWAITING_HUMAN', 'WAIVED'],
  PREVIEW_CALCULATED: ['AWAITING_PREREQUISITE', 'CONFIRMED', 'AWAITING_HUMAN', 'WAIVED'],
  CONFIRMED: ['FILE_GENERATED', 'AWAITING_HUMAN', 'PREVIEW_CALCULATED' /* apuração substituída */, 'WAIVED'],
  FILE_GENERATED: ['AWAITING_HUMAN', 'COMPLETED', 'WAIVED'],
  AWAITING_HUMAN: ['COMPLETED', 'WAIVED'],
  COMPLETED: ['EXPECTED'],
  WAIVED: ['EXPECTED'],
};

/** Pré-requisitos que valem em qualquer país; os do país vêm da borda (BR: `PRE_REQUISITOS_BR`). */
export const CENTER_PREREQUISITES = [
  'NO_PROFILE_FOR_YEAR',
  'UNIT_NOT_DEFINED',
  'YEAR_NOT_CLOSED',
  'PENDING_SALES',
  'PREVIOUS_PERIOD_PENDING',
  'LEGAL_PARAMETER_MISSING',
  'PROVISION_ACCOUNTS_MISSING',
] as const;

export interface Prerequisite {
  code: string; // CENTER_PREREQUISITES ou código do país
  detail: string;
}

/** Centavos em string inteira. `baseCents` nulo = o tributo não sai de uma base única (ex.: débito menos crédito). */
export interface PreviewTax {
  baseCents: string | null;
  dueCents: string;
  payableCents: string;
}

/** A apuração calculada e não confirmada, guardada na ocorrência (BRIEF item 9). */
export interface OccurrencePreview {
  taxes: Record<string, PreviewTax>;
  parametersSha256: string;
  /** `blocking` = a rotina não confirma sozinha com este aviso. */
  notices: Array<{ code: string; detail: string; blocking: boolean }>;
  calculatedAt: string;
}

/** Uma obrigação que a lei do país espera da PJ num período, com o vencimento e a proveniência da regra. */
export interface ExpectedOccurrence {
  obligation: string;
  period: string; // "2026-11" | "2026-T03" | "2026-A05" | "2026-A00" (ajuste anual) | "2026"
  dueDate: string; // date-only
  dueRule: string;
  dueSource: string;
  dueRuleParameterId: string | null;
  /** A obrigação depende de uma resposta que falta; a pergunta acompanha a ocorrência em vez de escondê-la. */
  pendingQuestion?: string;
}

export const DUE_STATUSES = ['ON_TIME', 'DUE_SOON', 'OVERDUE'] as const;
export type DueStatus = (typeof DUE_STATUSES)[number];
/** F-CF-7 a: avisa a partir de 5 dias úteis antes do vencimento. */
export const NOTICE_BUSINESS_DAYS = 5;

export const isFinal = (state: OccurrenceState): boolean => state === 'COMPLETED' || state === 'WAIVED';

/** Situação do prazo, derivada na leitura e nunca gravada; `null` em estado final. */
export function dueStatusOf(state: OccurrenceState, dueDate: string, today: string, businessDaysToDue: number): DueStatus | null {
  if (isFinal(state)) return null;
  if (today > dueDate) return 'OVERDUE';
  return businessDaysToDue <= NOTICE_BUSINESS_DAYS ? 'DUE_SOON' : 'ON_TIME';
}

/** Fora da tabela ⇒ 409 `TAX_OBLIGATION_INVALID_TRANSITION`; `WAIVED` sem motivo ⇒ 400. */
export function assertTransition(from: OccurrenceState, to: OccurrenceState, reason?: string): void {
  if (!OCCURRENCE_TRANSITIONS[from].includes(to)) {
    throw new ConflictError(`A obrigação não pode passar de ${from} para ${to}.`, 'TAX_OBLIGATION_INVALID_TRANSITION');
  }
  if (to === 'WAIVED' && !reason?.trim()) throw new ValidationError('Informe o motivo da dispensa da obrigação.');
}
