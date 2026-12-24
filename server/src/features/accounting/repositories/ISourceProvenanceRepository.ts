import type { JournalEntrySource, Prisma, SourceDocument } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

/** Input for creating a SourceDocument (the origin descriptor). */
export interface CreateSourceDocumentInput {
  /** BE-INCR-SOURCE-DOCUMENT-UPLOAD: id gerado antes (o caminho do arquivo em disco é por id do SD); omitido = cuid. */
  id?: string;
  userId: string;
  unitId: string;
  sourceType: string;
  externalRef?: string | null;
  documentDate?: Date | null;
  description?: string | null;
  attachmentId?: string | null;
  rawJson?: string | null;
  createdById?: string | null;
}

/** Input for linking a journal entry to a source document (N:M structural link). */
export interface CreateJournalEntrySourceInput {
  userId: string;
  unitId: string;
  journalEntryId: string;
  sourceDocumentId: string;
}

/** A link row with its resolved source document eagerly loaded (drill-down read). */
export type JournalEntrySourceWithDocument = JournalEntrySource & {
  sourceDocument: SourceDocument;
};

/**
 * Contract for provenance data access (BE-INCR-8 / ADR-INCR8). First-class Prisma —
 * the ONLY place that touches prisma.sourceDocument / prisma.journalEntrySource.
 * DESCRIPTIVE layer: writes NO ledger value (no Posting/debit/credit/status). Idempotency
 * stays in JournalEntry.@@unique (T7); this repository has no dedup key of its own (D2).
 *
 * Conventions:
 * - Every write accepts a tx handle so the seam composes entry + origin + audit atomically
 *   inside PostingService.postEntry's runTransaction (ACC-011/012, tx propagated — T6).
 * - Every read is scoped via AccountingScope (userId + unitId) — cross-unit reads return []
 *   (the drill-down never leaks another tenant's origins).
 */
export interface ISourceProvenanceRepository {
  /** Persists an origin descriptor (tx-aware). */
  createSourceDocument(
    data: CreateSourceDocumentInput,
    tx?: Prisma.TransactionClient,
  ): Promise<SourceDocument>;

  /** Links an entry to a source document (tx-aware). @@unique([journalEntryId, sourceDocumentId]). */
  linkEntry(
    data: CreateJournalEntrySourceInput,
    tx?: Prisma.TransactionClient,
  ): Promise<JournalEntrySource>;

  /**
   * Drill-down read: the origin links for an entry within the scope, each with its resolved
   * SourceDocument. Ordered by createdAt for stable display. Empty when the entry has no
   * origin (manual/reversal) or belongs to another tenant.
   */
  findSourcesByEntry(
    scope: AccountingScope,
    journalEntryId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<JournalEntrySourceWithDocument[]>;

  /**
   * BE-INCR-DFE (nó X10b, F-DFE-18 a) — soft-delete de um SourceDocument (o campo `deletedAt` já
   * existia no schema, "para correção futura", sem nenhum caminho de escrita ligado). Lança se o
   * id não existir no escopo ou já estiver retirado (idempotência não é o objetivo aqui — repetir
   * a retirada é bug do chamador, não caso normal).
   */
  softDeleteSourceDocument(
    scope: AccountingScope,
    sourceDocumentId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<SourceDocument>;

  /**
   * BE-INCR-SOURCE-DOCUMENT-UPLOAD — os SourceDocuments ATIVOS (deletedAt null) do escopo entre os ids dados.
   * Id de outro escopo, retirado ou inexistente simplesmente não volta.
   */
  findActiveSourceDocumentsByIds(
    scope: AccountingScope,
    ids: readonly string[],
    tx?: Prisma.TransactionClient,
  ): Promise<SourceDocument[]>;
}
