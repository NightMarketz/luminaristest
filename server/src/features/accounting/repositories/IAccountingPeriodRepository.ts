import type { AccountingPeriod, AccountingPeriodStatus, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

export type { AccountingPeriod };

export interface IAccountingPeriodRepository {
  /** Find a period by (userId, unitId, year, month). Returns null if not seeded. */
  findByYearMonth(
    scope: AccountingScope,
    year: number,
    month: number,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingPeriod | null>;

  /** Find a period by its id. Returns null if not found. */
  findById(
    scope: AccountingScope,
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingPeriod | null>;

  /**
   * Seed 12 FUTURE periods for a fiscal year. Idempotent (skipDuplicates).
   * Returns all 12 periods (existing + newly created).
   */
  seedYear(
    scope: AccountingScope,
    year: number,
    tx?: Prisma.TransactionClient,
  ): Promise<AccountingPeriod[]>;

  /**
   * Transition a period to a new status AND write an AccountingPeriodTransition row
   * in the SAME transaction. tx is mandatory — caller owns the transaction.
   *
   * CAS no status (BE-INCR-ACCOUNTANT-GOVERNANCE, BRIEF item 11): só escreve se a linha ainda está em
   * `fromStatus`; senão `ConflictError('PERIOD_STATUS_CHANGED')` — um HARD_CLOSED confirmado no meio nunca
   * volta a OPEN.
   */
  setStatus(
    scope: AccountingScope,
    year: number,
    month: number,
    nextStatus: AccountingPeriodStatus,
    actorUserId: string,
    reason: string | undefined,
    tx: Prisma.TransactionClient,
    fromStatus: AccountingPeriodStatus,
  ): Promise<AccountingPeriod>;

  /** List all periods for a fiscal year ordered by month asc. */
  list(scope: AccountingScope, year: number): Promise<AccountingPeriod[]>;

  /**
   * O período mais antigo (menor year/month) com status `OPEN` ou `SOFT_CLOSED` — a fronteira do
   * histórico operacional do escopo (BE-INCR-FIXED-ASSETS, nó C8, item 9): um período
   * `HARD_CLOSED` nunca mais aceita `postEntry` (`PostingService.ts` só posta em `OPEN`), então uma
   * data anterior a este período está fora do alcance de qualquer postagem retroativa. `null` = o
   * escopo não tem nenhum período OPEN/SOFT_CLOSED (nunca operou) — quem chama trata como "sem
   * histórico para comparar".
   */
  findEarliestOpenOrSoftClosed(scope: AccountingScope): Promise<AccountingPeriod | null>;

  /** CICLO-FISCAL item 17b — o período `OPEN` mais antigo a partir deste mês, inclusive; `null` = nenhum. */
  findFirstOpenFrom(scope: AccountingScope, year: number, month: number): Promise<AccountingPeriod | null>;
}
