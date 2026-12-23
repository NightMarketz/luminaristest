import { AppError } from '../../../lib/errors';
import type { TenantRoleRecord } from '../models/TenantRecords.model';

/** Papéis vivos do tenant pelos ids; id de outro tenant ou apagado → 422. */
export function pickRoles(live: readonly TenantRoleRecord[], roleIds: readonly string[]): TenantRoleRecord[] {
  return [...new Set(roleIds)].map((id) => {
    const role = live.find((r) => r.id === id);
    if (!role) throw new AppError('Papel não encontrado.', 422, 'ROLE_NOT_FOUND');
    return role;
  });
}
