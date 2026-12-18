/**
 * API pública de `tenantAccess` (ADR-MODULE-BOUNDARIES; BRIEF §4.UT-1). Hoje só a porta do gerador de sugestão e o
 * tipo da concessão; `TenantAccessPublic` (ensureRole, applyRecommendedGrants, listRoleKeys) entra com a UT-2 e a UT-4.
 */
export type { TenantAccess } from '../domain/access';
export type { ScreenGrantSource } from '../ports/ScreenGrantSource';
export { NullScreenGrantSource } from '../ports/ScreenGrantSource';
export type { ScreenGrant } from '../domain/access';
