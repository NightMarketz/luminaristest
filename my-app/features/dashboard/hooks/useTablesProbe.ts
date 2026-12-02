import { useCallback } from 'react';
import { DynamicTableService } from '../../../lib/services/dynamic-table.service';

export interface TablesProbe {
  /** `true` quando a conta já tem ao menos uma tabela; a falha sobe para a tela. */
  hasTables: () => Promise<boolean>;
}

/**
 * Sonda de "já existe tabela?" para `pages/dashboard/setup`.
 *
 * É ação que devolve a Promise, e não a união `loading | error | loaded` do §5.2 do
 * FE-VIEW-VIA-HOOK-brief: a tela decide no mesmo passo da resposta entre redirecionar
 * para o dashboard, para o login (401/403) ou liberar o setup.
 */
export function useTablesProbe(): TablesProbe {
  const hasTables = useCallback(async () => {
    const body = await DynamicTableService.getTables();
    return Boolean(body?.data && Array.isArray(body.data) && body.data.length > 0);
  }, []);
  return { hasTables };
}
