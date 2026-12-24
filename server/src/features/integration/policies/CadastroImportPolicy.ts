import type { UserContext } from '../../../lib/authUtils';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import type { IDynamicTable } from '../../dynamicTables/public/dynamicTable.types';

/** O que a policy precisa do motor: quem pode gravar na tabela (`DynamicTablePolicy.canManageData`). */
export interface TableDataAccess {
  canManageData(user: UserContext, table: IDynamicTable): boolean;
}

/**
 * BRIEF §5 "Quem pode": importa quem pode gravar na tabela do tipo; lê o job quem o criou ou quem pode gravar nela.
 * O funcionário nem chega aqui: a família `cadastro-imports` é só do dono no `tenantMemberGate`.
 */
export class CadastroImportPolicy {
  constructor(private readonly tables: TableDataAccess) {}

  canImport(user: UserContext, table: IDynamicTable): boolean {
    return this.tables.canManageData(user, table);
  }

  canListJobs(user: UserContext, scope: AccountingScope): boolean {
    return user.userId === scope.ownerUserId;
  }

  canReadJob(user: UserContext, job: { requestedById: string }, table: IDynamicTable | null): boolean {
    return job.requestedById === user.userId || (table !== null && this.canImport(user, table));
  }
}
