/**
 * USUARIOS-DO-TENANT UT-1.2 (item 5; BRIEF §4.UT-1) — do vínculo lido do banco ao acesso do funcionário.
 *
 * Pura: recebe a membership com papéis (como o `getAuthState` e o `TenantAccessRepository` a leem) e devolve o estado
 * e o `TenantAccess`. Existe para os dois leitores terem a mesma regra: só `ACTIVE` carrega papéis, só papel vivo do
 * mesmo tenant conta, valor de status desconhecido nunca vale como ativo.
 */
import type { TenantAccess } from '../models/TenantAccess.model';
import { mergeAccess, type MergeOptions, type RoleRow } from './access';

/** Membership com os papéis atribuídos, como gravada. `status` e JSON podem trazer lixo; a leitura é defensiva. */
export interface MembershipSnapshot {
  id: string;
  tenantUserId: string;
  status: string;
  unitIds: unknown;
  roles: readonly { role: RoleRow & { tenantUserId: string } }[];
}

/** O vínculo de um usuário como funcionário de um tenant, já com o acesso calculado. */
export interface MemberAccessRecord {
  membershipId: string;
  tenantUserId: string;
  status: 'ACTIVE' | 'REVOKED';
  /** Só `ACTIVE` carrega papéis; `REVOKED` volta sem capacidade nem tabela, para nunca conceder. */
  access: TenantAccess;
}

export function accessFromMembership(m: MembershipSnapshot, options: MergeOptions = {}): MemberAccessRecord {
  const status = m.status === 'ACTIVE' ? 'ACTIVE' : 'REVOKED';
  const roles =
    status === 'ACTIVE'
      ? m.roles.map((r) => r.role).filter((r) => !r.deletedAt && r.tenantUserId === m.tenantUserId)
      : [];
  const access = mergeAccess(roles, { id: m.id, unitIds: m.unitIds }, options);
  return { membershipId: m.id, tenantUserId: m.tenantUserId, status, access };
}
