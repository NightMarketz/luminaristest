/**
 * Porta de `integration` para os jobs e linhas de importação (tabelas do contábil). Regra `M1a`: quem implementa é o
 * `DataExchangeRepository`, injetado pelo `lib/factory.ts`; aqui só tipos.
 */
import type { AccountingDataExchangeJob, AccountingDataExchangeRow } from 'generated/prisma';
import type { AccountingScope } from '../../../accounting/public/accountingScope.types';
import type { CadastroImportKind, CadastroRowCount } from '../../../accounting/public/dataExchange.types';

export interface Page<T> {
  items: T[];
  total: number;
}

/** O que as respostas de job precisam além da própria linha do job. */
export interface ICadastroJobCounters {
  countCadastroRows(scope: AccountingScope, jobIds: string[]): Promise<CadastroRowCount[]>;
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
}
