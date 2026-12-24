/**
 * Porta de `integration` para os jobs e linhas de importação (tabelas do contábil). Regra `M1a`: quem implementa é o
 * `DataExchangeRepository`, injetado pelo `lib/factory.ts`; aqui só tipos.
 */
import type { AccountingDataExchangeJob, AccountingDataExchangeRow, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../../accounting/public/accountingScope.types';
import type {
  CadastroImportKind,
  CadastroJobTransition,
  CadastroRowCount,
  CadastroRowStatus,
  CreateJobInput,
  CreateRowInput,
  UpdateRowInput,
} from '../../../accounting/public/dataExchange.types';

export interface Page<T> {
  items: T[];
  total: number;
}

/** O que as respostas de job precisam além da própria linha do job. */
export interface ICadastroJobCounters {
  countCadastroRows(scope: AccountingScope, jobIds: string[], tx?: Prisma.TransactionClient): Promise<CadastroRowCount[]>;
  /** Dos jobs dados, os que ainda guardam dado pessoal nas linhas (a limpeza de 30 dias os esvazia). */
  listCadastroJobIdsWithPersonalData(scope: AccountingScope, jobIds: string[]): Promise<Set<string>>;
}

export interface ICadastroImportStore extends ICadastroJobCounters {
  findCadastroJob(scope: AccountingScope, id: string): Promise<AccountingDataExchangeJob | null>;
  listCadastroJobs(
    scope: AccountingScope,
    filter: { kind?: CadastroImportKind; page: number; limit: number },
  ): Promise<Page<AccountingDataExchangeJob>>;
  listCadastroRows(
    scope: AccountingScope,
    jobId: string,
    filter: { status?: string; page: number; limit: number },
  ): Promise<Page<AccountingDataExchangeRow>>;
  /** Todas as linhas do job, na ordem do arquivo. */
  findRowsByJob(scope: AccountingScope, jobId: string, opts?: { status?: string }): Promise<AccountingDataExchangeRow[]>;
  /** O mesmo fim para todas as linhas do job que estão num destes estados. */
  updateCadastroRows(
    scope: AccountingScope,
    jobId: string,
    from: readonly CadastroRowStatus[],
    data: UpdateRowInput,
    tx: Prisma.TransactionClient,
  ): Promise<void>;
  createJob(data: CreateJobInput, tx?: Prisma.TransactionClient): Promise<AccountingDataExchangeJob>;
  createRows(rows: CreateRowInput[], tx?: Prisma.TransactionClient): Promise<number>;
  findPriorCadastroJob(
    scope: AccountingScope,
    kind: CadastroImportKind,
    sha256: string,
  ): Promise<AccountingDataExchangeJob | null>;
  /** Código da planilha → ids já gravados por ele, do mais novo ao mais velho (dono e tipo). */
  findExternalCodeTargets(
    ownerUserId: string,
    kind: CadastroImportKind,
    codes: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<Map<string, string[]>>;
  findNextValidRows(scope: AccountingScope, jobId: string, limit: number): Promise<AccountingDataExchangeRow[]>;
  updateRow(scope: AccountingScope, id: string, data: UpdateRowInput, tx?: Prisma.TransactionClient): Promise<void>;
  transitionCadastroJob(
    scope: AccountingScope,
    id: string,
    transition: CadastroJobTransition,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean>;
  /** Renova o sinal de vida da confirmação se ela ainda é de quem leu `expected`; `null` = outra tomou a vez. */
  touchCadastroCommit(
    scope: AccountingScope,
    id: string,
    expected: Date,
    committed: number,
    tx: Prisma.TransactionClient,
  ): Promise<Date | null>;
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>, options?: { timeout: number }): Promise<T>;
}

/** Trilha de auditoria: o payload passa pela allowlist de `auditCanonical`; nunca leva dado pessoal. */
export interface ICadastroAudit {
  append(
    tx: Prisma.TransactionClient,
    scope: AccountingScope,
    input: {
      actorUserId: string;
      eventType: string;
      targetType: string;
      targetId: string;
      payload: Record<string, unknown>;
    },
  ): Promise<void>;
}
