import { useCallback } from 'react';
import { accountingBindingService } from '@/lib/services/accountingBinding.service';
import { inventoryValuedService } from '@/lib/services/inventoryValued.service';
import { runDevSeed } from '../seed';

/** Liga o seed de desenvolvimento aos serviços que ele usa: só hook importa `lib/services` (contrato §3). */
export function useDevSeed() {
  return useCallback(
    (tables: Parameters<typeof runDevSeed>[0], setMsg: (m: string) => void) =>
      runDevSeed(tables, setMsg, {
        activateAccounting: accountingBindingService.activateDefault,
        createAdjustment: inventoryValuedService.createAdjustment,
      }),
    []
  );
}
