/**
 * Tipos do acesso do funcionário do tenant, que o `AccountingScope` carrega (ADR-PAIS-NA-BORDA §5, fatia F2, item 8).
 * Só tipos: o catálogo em valor (`CAPABILITIES`) e as regras (`can`, `tableAccess`…) seguem em `features/tenantAccess`.
 * Capacidade nova entra aqui e no catálogo; faltando em um dos dois, `tenantAccess/models/TenantAccess.model` não compila.
 */
export type Capability =
  | 'accounting.read'
  | 'accounting.post'
  | 'accounting.approve'
  | 'accounting.close'
  | 'accounting.reconcile'
  | 'finance.payables'
  | 'finance.receivables'
  | 'fiscal.read'
  | 'fiscal.issue'
  | 'fiscal.file'
  | 'dp.manage'
  | 'sales.operate'
  | 'documents.use'
  | 'members.manage'
  | 'screens.manage';

export type TableAccess = 'NONE' | 'READ' | 'WRITE';
export type GrantAccess = Exclude<TableAccess, 'NONE'>;

export interface TenantAccess {
  membershipId: string;
  roleKeys: readonly string[];
  capabilities: ReadonlySet<Capability>;
  /** Maior acesso vence na união dos papéis. */
  tableGrants: ReadonlyMap<string, GrantAccess>;
  /** `null` = todas as unidades (F-UT-5 b). */
  unitIds: readonly string[] | null;
}
