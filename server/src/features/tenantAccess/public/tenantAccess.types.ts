/**
 * Tipos e catálogo de `tenantAccess` para quem só pode importar contrato (policy, model, dto, `types/`): L5/L6/M4.
 * A porta executável é `./index.ts`.
 */
export { CAPABILITIES } from '../models/TenantAccess.model';
export type { Capability, GrantAccess, ScreenGrant, TableAccess, TenantAccess } from '../models/TenantAccess.model';
