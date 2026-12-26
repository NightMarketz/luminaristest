import type { Posting, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

/** Input for creating a Posting (one leg of a double entry). */
export interface CreatePostingInput {
  userId: string;
  unitId: string;
  entryId: string;
  accountId: string;
  debitCents: number;
  creditCents: number;
}

/** A per-account debit/credit aggregate produced by groupByAccount. */
export interface AccountPostingTotals {
  accountId: string;
  debitCents: number;
  creditCents: number;
}

/**
 * A per-(account × dimension value) debit/credit aggregate produced by groupByAccountAndDimension
 * (INCR-DIM Fatia 3). `valueId === null` is the "(sem dimensão)" bucket — legs not tagged on the
 * queried axis. Money in INTEGER CENTS.
 */
export interface AccountDimensionTotals {
  accountId: string;
  valueId: string | null;
  debitCents: number;
  creditCents: number;
}

/** Uma partida com o cabeçalho do seu lançamento, para quem precisa olhar o lançamento inteiro. */
export interface EntryLeg {
  entryId: string;
  accountId: string;
  debitCents: number;
  creditCents: number;
  date: Date;
  description: string;
}

/**
 * Contract for ledger-line (partida) data access. First-class Prisma. Money is
 * INTEGER CENTS — aggregates sum Int columns, never floats.
 */
export interface IPostingRepository {
  /** Persists one ledger leg. */
  create(data: CreatePostingInput, tx?: Prisma.TransactionClient): Promise<Posting>;

  /** Lists all legs of a given entry, scoped via AccountingScope. */
  findByEntryId(
    scope: AccountingScope,
    entryId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Posting[]>;

  /**
   * Deletes all legs of a given entry, scoped via AccountingScope. Used ONLY to replace a
   * DRAFT entry's legs in `updateDraft` (ADR-INCR-APPROVAL) — Posted entries never delete legs
   * (immutable, corrections via reversal). Hard delete: a draft leg has no ledger meaning yet.
   */
  deleteByEntryId(
    scope: AccountingScope,
    entryId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void>;

  /** Lists one account's legs scoped via AccountingScope, ordered by createdAt. */
  findByAccount(scope: AccountingScope, accountId: string): Promise<Posting[]>;

  /** BE-INCR-KIT-SETOR PR-4 (item 29): the account has at least one posting (any status). Accepts the caller's tx. */
  existsForAccount(scope: AccountingScope, accountId: string, tx?: Prisma.TransactionClient): Promise<boolean>;

  /**
   * Sums debit/credit per account across all postings whose parent entry has one of
   * the given statuses, scoped via AccountingScope. Backs the trial balance.
   * Optional `from`/`to` filter on the entry date (inclusive bounds).
   * Optional `excludeSourceTypes` drops entries whose `sourceType` is in the list —
   * used to compute the PRE-closing DRE (excluding `sourceType='closing'`,
   * BE-INCR-SPED-APURACAO D3/D7). Omitting all options is identical to the prior
   * behaviour (no extra clause added).
   */
  groupByAccount(
    scope: AccountingScope,
    statuses: string[],
    options?: { from?: Date; to?: Date; excludeSourceTypes?: string[] },
  ): Promise<AccountPostingTotals[]>;

  /**
   * Todas as partidas dos lançamentos que têm ao menos uma perna em conta da natureza `nature`, com o mesmo
   * escopo, status e janela do `groupByAccount`. Em ordem de data e lançamento.
   */
  findLegsOfEntriesWithNature(
    scope: AccountingScope,
    statuses: string[],
    nature: string,
    options: { from?: Date; to?: Date; excludeSourceTypes?: string[] },
  ): Promise<EntryLeg[]>;

  /**
   * Sums debit/credit per (account × dimension value) for ONE axis (definitionId), scoped and
   * status/date-filtered exactly like groupByAccount (INCR-DIM Fatia 3). Prisma groupBy can't cross
   * the posting_dimensions bridge, so this fetches legs with their tag for the axis and reduces
   * in-memory. Legs with no tag on the axis fall into the `valueId: null` bucket. Reads only — never
   * a ledger write; the aggregation is ORTHOGONAL to the trial balance (ACC-024).
   */
  groupByAccountAndDimension(
    scope: AccountingScope,
    statuses: string[],
    options: { definitionId: string; from?: Date; to?: Date; excludeSourceTypes?: string[] },
  ): Promise<AccountDimensionTotals[]>;

  /**
   * Σcréditos de todas as postings cujo `entry` tem `sourceType` e `sourceId` COMEÇANDO por
   * `sourceIdPrefix` (BE-INCR-FIXED-ASSETS, nó C8, item 14 — tie-out do `reconcile`). Cada quota
   * mensal credita a conta de depreciação acumulada da classe com `sourceId =
   * '${assetId}:${yearMonth}'`; somar todos os créditos com prefixo `'${assetId}:'` reconstrói o
   * total depreciado desde a ativação, direto do razão, independente de qual conta recebeu.
   */
  sumCreditsBySourcePrefix(
    scope: AccountingScope,
    sourceType: string,
    sourceIdPrefix: string,
    tx?: Prisma.TransactionClient,
  ): Promise<number>;

  /**
   * Debit balance (Σ debit − Σ credit) of one account within the LIVE entries of one `sourceType`: a reversed entry is out,
   * whole. Takes the `tx` because the stock adjustment decides money on it (EV-9).
   */
  sumLiveBalanceBySource(scope: AccountingScope, accountCode: string, sourceType: string, tx?: Prisma.TransactionClient): Promise<number>;

  /**
   * Unidades do DONO (todas, não só a do escopo) com ao menos uma posting cujo lançamento tem um dos `statuses` e
   * data em [from, to] — X7 item 13 (F-X7-7 a: outra unidade da PJ com movimento no período ⇒ 400).
   */
  unitIdsWithMovement(ownerUserId: string, statuses: string[], from: Date, to: Date): Promise<string[]>;

  /**
   * PRESUMIDO-TETO-78MI item 4 (F-PT-3 a, F-PT-6 a): Σ(crédito − débito) das contas `Revenue` analíticas do DONO (todas
   * as unidades) com lançamento num dos `statuses` e data em [from, to], SEM o encerramento (`sourceType='closing'`) e
   * sem `excludeAccountIds` (as contas de dedução de PIS/COFINS de cada unidade). `null` = nenhuma posting. Em `bigint`.
   */
  sumRevenueNetByOwner(ownerUserId: string, statuses: string[], from: Date, to: Date, excludeAccountIds: string[]): Promise<bigint | null>;

  /**
   * Atomically increments the JournalEntrySequence counter for (scope, fiscalYear)
   * and returns the new last value. Must be called inside a transaction.
   * Rollback of the outer tx also rolls back the increment — gapless transactional.
   */
  nextEntryNumber(
    scope: AccountingScope,
    fiscalYear: number,
    tx: Prisma.TransactionClient,
  ): Promise<number>;

  /**
   * Runs `fn` inside a Prisma transaction and returns its result. Services use this
   * to compose atomic cross-repo writes without importing the prisma singleton directly
   * (layer boundary: only repositories import the singleton).
   */
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
