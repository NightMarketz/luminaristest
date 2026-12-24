import type { AccountingDataExchangeJob } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import { ForbiddenError, NotFoundError } from '../../../lib/errors';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import type { CadastroImportKind } from '../../accounting/public/dataExchange.types';
import type { DynamicTableReader } from '../../dynamicTables/public/DynamicTableReader';
import type {
  CadastroImportJobListResponse,
  CadastroImportJobResponse,
  CadastroImportRowListResponse,
  ListCadastroImportJobsQuery,
  ListCadastroImportRowsQuery,
} from '../dtos/CadastroImportDto';
import type { CadastroImportPolicy } from '../policies/CadastroImportPolicy';
import type { ICadastroImportStore } from './cadastroImport/ICadastroImportStore';
import { describeJobs, KIND_TABLE, toRowResponse } from './cadastroImport/jobResponse';

/** Lista, resumo e linhas das importações de cadastro. */
export class CadastroImportReadService {
  constructor(
    private readonly store: ICadastroImportStore,
    private readonly tables: Pick<DynamicTableReader, 'tableOf'>,
    private readonly policy: CadastroImportPolicy,
  ) {}

  async listJobs(
    user: UserContext,
    scope: AccountingScope,
    query: ListCadastroImportJobsQuery,
  ): Promise<CadastroImportJobListResponse> {
    if (!this.policy.canListJobs(user, scope)) throw new ForbiddenError('Sem permissão para ver as importações.');
    const { items, total } = await this.store.listCadastroJobs(scope, query);
    return { items: await describeJobs(this.store, scope, items), total, page: query.page, limit: query.limit };
  }

  async getJob(user: UserContext, scope: AccountingScope, jobId: string): Promise<CadastroImportJobResponse> {
    const job = await this.readableJob(user, scope, jobId);
    return (await describeJobs(this.store, scope, [job]))[0];
  }

  async listRows(
    user: UserContext,
    scope: AccountingScope,
    jobId: string,
    query: ListCadastroImportRowsQuery,
  ): Promise<CadastroImportRowListResponse> {
    await this.readableJob(user, scope, jobId);
    const { items, total } = await this.store.listCadastroRows(scope, jobId, query);
    return { items: items.map(toRowResponse), total, page: query.page, limit: query.limit };
  }

  /** Job de outro dono ou de outra unidade responde 404, igual a inexistente. */
  private async readableJob(
    user: UserContext,
    scope: AccountingScope,
    jobId: string,
  ): Promise<AccountingDataExchangeJob> {
    const job = await this.store.findCadastroJob(scope, jobId);
    if (!job) throw new NotFoundError('Importação não encontrada.');
    const table = await this.tables.tableOf(scope.ownerUserId, KIND_TABLE[job.kind as CadastroImportKind]);
    if (!this.policy.canReadJob(user, job, table)) throw new ForbiddenError('Sem permissão para ver esta importação.');
    return job;
  }
}
