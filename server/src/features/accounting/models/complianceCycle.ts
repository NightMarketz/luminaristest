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
 * (dono, 23/12/2026), e voltam ao começo: a rotina refaz o resto. A que esperava volta ao começo quando nada mais falta e a
 * obrigação não é das que a rotina prepara (`EXPECTED` por último: o caminho do meio usa o primeiro que serve).
 */
export const OCCURRENCE_TRANSITIONS: Readonly<Record<OccurrenceState, readonly OccurrenceState[]>> = {
  EXPECTED: ['AWAITING_PREREQUISITE', 'PREVIEW_CALCULATED', 'FILE_GENERATED', 'AWAITING_HUMAN', 'WAIVED'],
  AWAITING_PREREQUISITE: ['PREVIEW_CALCULATED', 'FILE_GENERATED', 'AWAITING_HUMAN', 'WAIVED', 'EXPECTED'],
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

/** O catálogo é fechado (BRIEF item 7): a tela traduz a pendência pelo código, e um código sem tradução não diz nada a ninguém. */
export function assertCatalogued(prerequisites: readonly Prerequisite[], country: readonly string[]): void {
  const unknown = prerequisites.find(({ code }) => !(CENTER_PREREQUISITES as readonly string[]).includes(code) && !country.includes(code));
  if (unknown) throw new Error(`Pré-requisito '${unknown.code}' fora do catálogo do ciclo de obrigações.`);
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
  period: string; // "2026-11" | "2026-T03" | "2026-A05" | "2026-A00" (ajuste anual) | "2026"; a lista toda é do país (paises/br/models/prazoObrigacao.ts)
  dueDate: string; // date-only
  dueRule: string;
  dueSource: string;
  dueRuleParameterId: string | null;
  /** A obrigação depende de uma resposta que falta; a pergunta acompanha a ocorrência em vez de escondê-la. */
  pendingQuestion?: string;
}

/** O calendário de um ano. Uma obrigação está em `occurrences` ou em `failures`, nunca nas duas. */
export interface ExpectedYear {
  occurrences: ExpectedOccurrence[];
  /** A lei pede, e o prazo não saiu (linha legal ausente ou com defeito). Não é "deixou de ser devida": quem lê não a ignora. */
  failures: ReadonlyArray<{ obligation: string; error: unknown }>;
}

export const DUE_STATUSES = ['ON_TIME', 'DUE_SOON', 'OVERDUE'] as const;
export type DueStatus = (typeof DUE_STATUSES)[number];
/** F-CF-7 a: avisa a partir de 5 dias úteis antes do vencimento. */
export const NOTICE_BUSINESS_DAYS = 5;

/** O que decide se a rotina confirma um período sozinha (F-CF-3, F-CF-6). Tudo já lido: a função abaixo só julga. */
export interface AutoConfirmFacts {
  today: string;
  /** O dia em que a família foi ligada no perfil do ano; `null` = desligada, ou sem data (falha fechada). */
  enabledSince: string | null;
  cutoffDay: string;
  /** Quem já confirmou este período: o dia da última pessoa, ou só a própria rotina. */
  confirmedByPersonOn: string | null;
  confirmedByRoutine: boolean;
  /** Uma das obrigações que se confirmam juntas já não é da rotina: encerrada, provisória, à espera da pessoa. */
  incomplete: boolean;
  /** O que falta, em texto. */
  prerequisites: readonly string[];
  blockingNotices: readonly string[];
  /** A entrada das obrigações do período: `UNKNOWN` = confirmada antes de o sistema guardá-la. */
  input: 'SAME' | 'DIFFERENT' | 'UNKNOWN';
  delivered: boolean;
  /** O período anterior ainda em aberto, que confirmar este fecharia; `PERSON` = é de antes da confirmação automática. */
  waitsFor: { period: string; by: 'ROUTINE' | 'PERSON' } | null;
}

/** `outOfReach` = o período não é da rotina. `reason` = o que a pessoa lê na ocorrência; `null` = o estado dela já diz. */
export interface AutoConfirmBlock {
  outOfReach: boolean;
  reason: string | null;
}

/**
 * F-CF-3 (dono, 23/12/2026: "só dali em diante"): a rotina só responde pelo período cujo dia de corte cai depois do dia em que
 * a família foi ligada, e que nenhuma pessoa tinha confirmado até ali. O que ela mesma confirmou continua sendo dela.
 */
export function autoConfirmReach({
  enabledSince,
  cutoffDay,
  confirmedByPersonOn,
  confirmedByRoutine,
}: Pick<AutoConfirmFacts, 'enabledSince' | 'cutoffDay' | 'confirmedByPersonOn' | 'confirmedByRoutine'>): AutoConfirmBlock | null {
  if (!enabledSince) return { outOfReach: true, reason: null };
  if (confirmedByRoutine || (cutoffDay > enabledSince && !(confirmedByPersonOn && confirmedByPersonOn <= enabledSince))) return null;
  return { outOfReach: true, reason: 'Este período é anterior à confirmação automática: confira a prévia e confirme você, ou marque como pago se foi apurado fora do sistema.' };
}

/** Item 17 — o que impede a rotina de confirmar; `null` = pode. Vale igual para refazer o que já foi confirmado (item 18). */
export function autoConfirmBlock(f: AutoConfirmFacts): AutoConfirmBlock | null {
  const no = (reason: string | null): AutoConfirmBlock => ({ outOfReach: false, reason });
  return (
    autoConfirmReach(f) ??
    (f.incomplete ? no('A rotina não confirma: uma das obrigações desta apuração já foi encerrada, ou espera você.') : null) ??
    (f.prerequisites.length > 0 ? no(`A rotina não confirma: ${f.prerequisites.join(' ')}`) : null) ??
    (f.blockingNotices.length > 0 ? no(`A rotina não confirma com este aviso: ${f.blockingNotices.join(' ')}`) : null) ??
    (f.input === 'DIFFERENT' ? no('A entrada informada não é a mesma em todas as obrigações desta apuração: informe de novo.') : null) ??
    (f.input === 'UNKNOWN' ? no('A apuração anterior não guardou o que foi informado: confirme você.') : null) ??
    (f.delivered ? no('Uma versão anterior desta apuração já foi entregue: confirme você.') : null) ??
    (f.waitsFor ? no(waitText(f.waitsFor)) : null) ??
    (f.today < f.cutoffDay ? no(`A rotina confirma a partir de ${f.cutoffDay.split('-').reverse().join('/')}, o dia de corte da empresa.`) : null)
  );
}

const waitText = ({ period, by }: NonNullable<AutoConfirmFacts['waitsFor']>): string =>
  by === 'ROUTINE' ? `Espera a confirmação do período ${period}.` : `Espera você resolver o período ${period}: confirme a apuração dele, ou marque como paga ou dispensada.`;

/** O período tem o que apurar? Sem prévia não se sabe, e conta como se tivesse. */
export const hasMovement = (preview: OccurrencePreview | null): boolean =>
  preview === null || Object.values(preview.taxes).some((t) => [t.baseCents, t.dueCents, t.payableCents].some((cents) => cents !== null && BigInt(cents) !== 0n));

/**
 * Item 17b — a rotina pode provisionar pela prévia? O alcance é o da confirmação automática, e o que trava uma trava a outra (dono,
 * 23/12/2026); o passo da pessoa não trava, é por ele que a estimada espera.
 */
export function canProvisionEstimate(f: Pick<AutoConfirmFacts, 'enabledSince' | 'cutoffDay' | 'today' | 'prerequisites' | 'blockingNotices'>): boolean {
  const reachable = !autoConfirmReach({ ...f, confirmedByPersonOn: null, confirmedByRoutine: false });
  return reachable && f.prerequisites.length === 0 && f.blockingNotices.length === 0 && f.today >= f.cutoffDay;
}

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
