import type { AccountingDataExchangeJob } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import { ForbiddenError, NotFoundError } from '../../../lib/errors';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import type { CadastroImportKind } from '../../accounting/public/dataExchange.types';
import type { OpeningStockLoads } from '../../accounting/public/openingStock';
import type { DynamicTableReader } from '../../dynamicTables/public/DynamicTableReader';
import type {
  CadastroImportFileQuery,
  CadastroImportJobListResponse,
  CadastroImportJobResponse,
  CadastroImportRowListResponse,
  ListCadastroImportJobsQuery,
  ListCadastroImportRowsQuery,
} from '../dtos/CadastroImportDto';
import type { CadastroImportPolicy } from '../policies/CadastroImportPolicy';
import { errorFile, type CadastroFile } from './cadastroImport/files';
import type { ICadastroImportStore } from './cadastroImport/ICadastroImportStore';
import { describeJob, describeJobs, KIND_TABLE, toRowResponse } from './cadastroImport/jobResponse';

/** Lista, resumo, linhas e arquivo de erros das importações de cadastro. */
export class CadastroImportReadService {
  constructor(
    private readonly store: ICadastroImportStore,
    private readonly tables: Pick<DynamicTableReader, 'tableOf'>,
    private readonly policy: CadastroImportPolicy,
    private readonly loads: Pick<OpeningStockLoads, 'findByClientKeys'>,
  ) {}

  async listJobs(
    user: UserContext,
    scope: AccountingScope,
    query: ListCadastroImportJobsQuery,
  ): Promise<CadastroImportJobListResponse> {
    if (!this.policy.canListJobs(user, scope)) throw new ForbiddenError('Sem permissão para ver as importações.');
    const { items, total } = await this.store.listCadastroJobs(scope, query);
    return { items: await describeJobs({ store: this.store, loads: this.loads }, scope, items), total, page: query.page, limit: query.limit };
  }

  async getJob(user: UserContext, scope: AccountingScope, jobId: string): Promise<CadastroImportJobResponse> {
    const job = await this.readableJob(user, scope, jobId);
    return describeJob({ store: this.store, loads: this.loads }, scope, job);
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

  /** Arquivo com as linhas `INVALID` e `FAILED` (IP-15). */
  async errors(user: UserContext, scope: AccountingScope, jobId: string, query: CadastroImportFileQuery): Promise<CadastroFile> {
    await this.readableJob(user, scope, jobId);
    const rows = await this.store.findRowsByJob(scope, jobId);
    return errorFile(rows, query.format);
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
