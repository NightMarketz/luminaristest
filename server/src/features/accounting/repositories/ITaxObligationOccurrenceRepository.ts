import type { Prisma, TaxObligationOccurrence } from 'generated/prisma';
import type { ExpectedOccurrence, OccurrencePreview, OccurrenceState, Prerequisite } from '../models/complianceCycle';

/** O que muda junto com o estado (a prévia, a origem, o aviso…). Estado e versão não entram: só a transição os escreve. */
export interface OccurrenceTransitionData {
  unitId?: string | null;
  prerequisites?: Prerequisite[];
  preview?: OccurrencePreview | null;
  previewSha256?: string | null;
  sourceType?: string | null;
  sourceId?: string | null;
  notice?: string | null;
  markedById?: string | null;
  informedInput?: Record<string, unknown>;
  /** `null` = uma pessoa mexeu nela e a rotina ainda não olhou: num ano vencido, é o que o reabre. */
  lastRunAt?: Date | null;
}

export interface OccurrenceTransition {
  from: OccurrenceState;
  to: OccurrenceState;
  /** A versão lida; se outra escrita chegou antes, a transição perde. */
  version: number;
  /** Obrigatório para `WAIVED`. */
  reason?: string;
}

/** A obrigação que entra no calendário: o que ele diz dela e, se uma irmã do período já tem entrada, essa entrada. */
export type NewOccurrence = ExpectedOccurrence & { informedInput?: Prisma.InputJsonValue };

/** A linha como foi lida: as escritas fora da transição perdem se ela já mudou. */
export type OccurrenceRead = Pick<TaxObligationOccurrence, 'id' | 'state' | 'version'>;

/**
 * Contrato do repositório de `tax_obligation_occurrences` (nó CICLO-FISCAL, BRIEF item 5). Único lugar com
 * `prisma.taxObligationOccurrence.*`. A chave é a PJ (`ownerUserId`, R8).
 */
export interface ITaxObligationOccurrenceRepository {
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
  findById(ownerUserId: string, id: string, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence | null>;
  /** As PJs com ocorrência em aberto no ano — a rotina as alcança mesmo que o perfil fiscal do ano tenha sido apagado. */
  findOwnerIdsWithOpen(fiscalYear: number): Promise<string[]>;
  /** Por PJ, os anos-calendário de `from` a `to` em que ela tem ocorrência, do mais antigo ao mais novo. */
  findTrackedYears(from: number, to: number, ownerUserId?: string): Promise<Map<string, number[]>>;
  /** As ocorrências do ano-calendário, por vencimento. */
  findByYear(ownerUserId: string, fiscalYear: number, filter?: { state?: OccurrenceState; until?: string }): Promise<TaxObligationOccurrence[]>;
  /** As apagadas do ano: a chave única as inclui, então a obrigação que volta a ser esperada revive a linha dela. */
  findDeletedByYear(ownerUserId: string, fiscalYear: number): Promise<TaxObligationOccurrence[]>;
  /** Cria em `EXPECTED`; o par obrigação × período já existente ⇒ P2002. */
  create(ownerUserId: string, fiscalYear: number, expected: NewOccurrence, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence>;
  /** A obrigação voltou a ser esperada: a linha apagada recomeça em `EXPECTED`, sem nada do que tinha, com a entrada que vier em `expected`. */
  revive(ownerUserId: string, row: OccurrenceRead, expected: NewOccurrence): Promise<void>;
  /** O prazo mudou (linha de lei nova): regrava vencimento, regra, fonte e aviso, sem tocar no estado. */
  reschedule(ownerUserId: string, row: OccurrenceRead, expected: ExpectedOccurrence, notice: string | null): Promise<void>;
  /** A obrigação deixou de ser esperada (o perfil mudou): soft-delete. */
  retire(ownerUserId: string, row: OccurrenceRead): Promise<void>;
  /** Carimba `lastRunAt` nas linhas do ano: a rotina olhou o ano inteiro até `at`. Não muda estado nem versão. */
  stampLooked(ownerUserId: string, fiscalYear: number, at: Date): Promise<void>;
  /** Atualiza os dados sem mudar de estado. */
  refresh(ownerUserId: string, row: OccurrenceRead, data: OccurrenceTransitionData, tx?: Prisma.TransactionClient): Promise<void>;
  /**
   * A única escrita de estado: confere a tabela de transições (409 `TAX_OBLIGATION_INVALID_TRANSITION`) e grava só se
   * estado e versão ainda são os lidos (409 `TAX_OBLIGATION_TRANSITION_CONFLICT`).
   */
  transition(ownerUserId: string, id: string, t: OccurrenceTransition, data?: OccurrenceTransitionData, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence>;
}
