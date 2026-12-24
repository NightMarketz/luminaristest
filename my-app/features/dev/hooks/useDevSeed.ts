import { useCallback } from 'react';
import { accountingService } from '@/lib/services/accounting.service';
import { inventoryValuedService } from '@/lib/services/inventoryValued.service';
import { runDevSeed } from '../seed';

/** Liga o seed de desenvolvimento aos serviços que ele usa: só hook importa `lib/services` (contrato §3). */
export function useDevSeed() {
  return useCallback(
    (tables: Parameters<typeof runDevSeed>[0], setMsg: (m: string) => void) =>
      runDevSeed(tables, setMsg, {
        listPeriods: accountingService.listPeriods,
        seedYear: accountingService.seedYear,
        openPeriod: accountingService.openPeriod,
        createAdjustment: inventoryValuedService.createAdjustment,
      }),
    []
  );
}
