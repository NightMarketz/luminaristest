import type { Account, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

/** Input for creating an Account (chart-of-accounts node). */
export interface CreateAccountInput {
  userId: string;
  unitId: string;
  code: string;
  name: string;
  nature: string;
  acceptsEntries: boolean;
}

/** Cadastro vivo da unidade que nomeia a conta; `campos` = as colunas `*AccountId` que apontam para ela. */
export interface ContaEmUso {
  onde: string;
  campos: string[];
}

/**
 * Contract for chart-of-accounts data access. First-class Prisma (NOT DynamicTable).
 * Every read is scoped by AccountingScope (ownerUserId + unitId) + deletedAt: null.
 * Repositories accept an optional tx so the service can compose atomic writes.
 */
export interface IAccountRepository {
  /** Persists a new account node. */
  create(data: CreateAccountInput, tx?: Prisma.TransactionClient): Promise<Account>;

  /** Finds an active account by its code within the scope, or null. */
  findByCode(
    scope: AccountingScope,
    code: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Account | null>;

  /**
   * Restores a SOFT-DELETED account by its code within the scope. Returns null if no
   * soft-deleted row with that code exists. Exists so the chart seeder can revive a
   * canonical account that survives only as a soft-deleted row (P2002 from @@unique is
   * NOT benign in that case — findByCode would leave the leaf permanently missing).
   */
  restoreByCode(
    scope: AccountingScope,
    code: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Account | null>;

  /**
   * Finds an active account by its id within the scope (ownerUserId + unitId). Used by
   * deleteAccount — the unit scoping closes the cross-unit-by-id deletion gap. Accepts an
   * optional tx so a caller can re-read liveness (deletedAt/acceptsEntries) INSIDE its own
   * transaction (BE-INCR-9 gate, ACC-011).
   */
  findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<Account | null>;

  /** Lists all active accounts for the scope, ordered by code. */
  findManyByUnit(scope: AccountingScope): Promise<Account[]>;

  /**
   * BE-INCR-KIT-SETOR PR-4 (item 26): every account of the scope INCLUDING soft-deleted ones (the @@unique is per
   * code, so there is at most one row per code). The kit upgrade diff needs "deleted by the tenant" as a state.
   */
  findAllByUnitIncludingDeleted(scope: AccountingScope): Promise<Account[]>;

  /**
   * BE-INCR-KIT-SETOR PR-4 (emenda E-12.2/E-12.3): rewrites the name and/or nature of a live account. The caller
   * re-checks "no posting" in the same tx when the nature changes (a nature with postings never changes).
   */
  updateDefinition(
    scope: AccountingScope,
    id: string,
    data: { name?: string; nature?: string },
    tx?: Prisma.TransactionClient,
  ): Promise<Account>;

  /** Soft-deletes an account (sets deletedAt). */
  softDelete(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<Account>;

  /**
   * Lacuna ad40/4e1f (BE-INCR-CONTA-CANONICA-PAPEL item 5): the soft-deleted row holding `code` in the scope, or null.
   * The @@unique([userId, unitId, code]) covers soft-deleted rows, so the chart seeder needs to know WHOSE row it is
   * before restoring it.
   */
  findDeletedByCode(scope: AccountingScope, code: string, tx?: Prisma.TransactionClient): Promise<Account | null>;

  /**
   * Soft-deletes the account AND frees its code (rename-on-delete: `<code>#deleted#<id>`, collision-free because the id
   * is the PK). Only for a user's account holding a code of the standard chart (item 2): the code belongs to the system,
   * which creates the standard account there next. Works on an already soft-deleted row (keeps its `deletedAt`).
   */
  findConfigUsages(scope: AccountingScope, accountId: string, tx: Prisma.TransactionClient): Promise<ContaEmUso[]>;
  softDeleteReleasingCode(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<Account>;

  /**
   * Sets the `requiresDimension` flag on an account (INCR-DIM-COMPLETENESS SEC-B1-4). Scoped by
   * (ownerUserId + unitId + id). tx-aware so the flip + its mandatory AuditEvent commit atomically.
   */
  setRequiresDimension(
    scope: AccountingScope,
    id: string,
    requiresDimension: boolean,
    tx?: Prisma.TransactionClient,
  ): Promise<Account>;
}
