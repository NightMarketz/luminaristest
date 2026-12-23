import { AppError } from '../../../lib/errors';
import type { TenantUnitsPort } from '../ports/TenantUnitsPort';

/** Toda unidade pedida tem de ser unidade viva do dono. */
export async function assertLiveUnits(units: TenantUnitsPort, tenantUserId: string, unitIds: readonly string[] | null): Promise<void> {
  for (const unitId of unitIds ?? []) {
    if ((await units.findUnitRowState(tenantUserId, unitId)) !== 'live') {
      throw new AppError('Unidade não encontrada.', 422, 'UNIT_NOT_FOUND');
    }
  }
}
