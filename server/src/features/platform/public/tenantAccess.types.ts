/**
 * Porta pública da feature `platform` para os tipos do acesso do funcionário (`models/TenantAccess.model`)
 * (ADR-PAIS-NA-BORDA §5, fatia F2, item 8). Quem usa o catálogo ou as regras importa `tenantAccess/public`, que reexporta estes.
 */
export type { Capability, GrantAccess, TableAccess, TenantAccess } from '../models/TenantAccess.model';
