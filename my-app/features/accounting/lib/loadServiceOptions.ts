import { DynamicTableService } from '../../../lib/services/dynamic-table.service';
import { fetchAllRows } from '../../../lib/dynamicTableFetch';

export interface ServiceOption {
  /** DynamicTable row id — o `serviceRef` do perfil fiscal do serviço. */
  id: string;
  name: string;
}

/**
 * Catálogo `services` do tenant (DynamicTable) para o painel de perfis fiscais de serviço (FE-INCR-DFE PR-0, item 7).
 * Mesma técnica de `loadProductOptions`: `serviceRef` = id da linha, rótulo = `data.name` (cai no id).
 */
export async function loadServiceOptions(): Promise<ServiceOption[]> {
  const tables = await DynamicTableService.getTables();
  const services = (tables.data ?? []).find((tbl) => (tbl as { internalName?: string }).internalName === 'services');
  if (!services) return [];
  const rows = await fetchAllRows(services.id);
  return rows
    .map((r) => ({
      id: String(r.id ?? ''),
      name: typeof r.data?.name === 'string' && r.data.name ? r.data.name : String(r.id ?? ''),
    }))
    .filter((s) => s.id !== '');
}
