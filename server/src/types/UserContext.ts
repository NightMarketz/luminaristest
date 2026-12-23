// Canonical UserContext shared across services, policies, and controllers.
// This is the single source of truth — authUtils.ts re-exports from here.
import { Role } from '../features/users/models/User.model';
import type { TenantAccess } from '../features/tenantAccess/public/tenantAccess.types';

/**
 * Authenticated user context attached to a request after auth.
 */
export interface UserContext {
  /** Primary user identifier (same as id, provided for clarity in service calls) */
  userId: string;
  /** Alias for userId — kept for services that reference ctx.id */
  id: string;
  name: string;
  username: string;
  email: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
  /** Alias for role — provided for compatibility with R35 header-based extraction */
  userRole: string;
  /** Alias for email */
  userEmail: string;
  /** Alias for name */
  userName?: string;
  /**
   * UT-1.2: os três campos abaixo são OPCIONAIS no tipo só porque ~33 testes montam `UserContext` na mão; `getUserContext`
   * e `getUserContextFromRequest` SEMPRE os preenchem. A fatia mecânica que migra esses literais os torna obrigatórios
   * (antes de qualquer consumidor, UT-3 em diante).
   */
  /** Dono dos dados (posse): `x-tenant-user-id`, posto só pelo servidor. Igual a `userId` para o dono (UT-1.2, I5). */
  tenantUserId?: string;
  /** `MEMBER` = funcionário do tenant com vínculo ativo; `OWNER` = o próprio dono do tenant. */
  actorKind?: 'OWNER' | 'MEMBER';
  /** Acesso por papel do funcionário; `null` = dono, vê tudo (I3). */
  access?: TenantAccess | null;
  /** From x-user-timezone header (injected by the API client) */
  timeZone?: string;
}
