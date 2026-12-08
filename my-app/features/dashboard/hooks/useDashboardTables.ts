import { useCallback } from 'react';
import { DynamicTableService } from '../../../lib/services/dynamic-table.service';

export interface DashboardTables {
  /** Relê as tabelas do usuário. Devolve a própria Promise do serviço: quem chama decide o que fazer com a falha. */
  loadTables: () => ReturnType<typeof DynamicTableService.getTables>;
}

/**
 * Releitura das tabelas do painel no cliente (`pages/dashboard/index.tsx`): depois do seed de desenvolvimento e quando
 * o usuário muda. O estado (`tables`) e o tratamento de erro ficam na página, como antes.
 */
export function useDashboardTables(): DashboardTables {
  const loadTables = useCallback(() => DynamicTableService.getTables(), []);
  return { loadTables };
}
