import type { Prisma, TaxObligationOccurrence } from 'generated/prisma';
import type { ExpectedOccurrence, OccurrenceState } from '../models/complianceCycle';

/** O que muda junto com o estado (a prévia, a origem, o aviso…). Estado e versão não entram: só a transição os escreve. */
export type OccurrenceTransitionData = Pick<
  Prisma.TaxObligationOccurrenceUncheckedUpdateManyInput,
  'unitId' | 'prerequisites' | 'preview' | 'previewSha256' | 'sourceType' | 'sourceId' | 'notice' | 'markedById' | 'lastRunAt'
>;

export interface OccurrenceTransition {
  from: OccurrenceState;
  to: OccurrenceState;
  /** A versão lida; se outra escrita chegou antes, a transição perde. */
  version: number;
  /** Obrigatório para `WAIVED`. */
  reason?: string;
}

/**
 * Contrato do repositório de `tax_obligation_occurrences` (nó CICLO-FISCAL, BRIEF item 5). Único lugar com
 * `prisma.taxObligationOccurrence.*`. A chave é a PJ (`ownerUserId`, R8).
 */
export interface ITaxObligationOccurrenceRepository {
  findById(ownerUserId: string, id: string, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence | null>;
  /** As ocorrências do ano-calendário, por vencimento. */
  findByYear(ownerUserId: string, fiscalYear: number, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence[]>;
  /** Cria em `EXPECTED`; o par obrigação × período já existente ⇒ P2002. */
  create(ownerUserId: string, fiscalYear: number, expected: ExpectedOccurrence, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence>;
  /**
   * A única escrita de estado: confere a tabela de transições (409 `TAX_OBLIGATION_INVALID_TRANSITION`) e grava só se
   * estado e versão ainda são os lidos (409 `TAX_OBLIGATION_TRANSITION_CONFLICT`).
   */
  transition(ownerUserId: string, id: string, t: OccurrenceTransition, data?: OccurrenceTransitionData, tx?: Prisma.TransactionClient): Promise<TaxObligationOccurrence>;
}
