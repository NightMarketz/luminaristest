import React from 'react';
import { DynamicTableService, fetchAllRows } from '../../../lib/services/dynamic-table.service';
import type { IDynamicTable, IDynamicTableData } from '../components/shared/dynamic-tables.client';

/**
 * Metadados e todas as linhas de uma tabela dinâmica. Veio de `components/shared/dynamic-tables.client.ts`
 * (Contrato §3: só hook importa `lib/services`); os tipos continuam lá.
 *
 * Forma: `table`, `records`, `isLoading` e `error` soltos e `refetch` no lugar de `reload`, sem a união do
 * BRIEF §5.2 — o hook só mudou de arquivo; trocar a forma mexeria em todas as telas que já o leem.
 */
export function useTableData(tableId: string): {
  table: IDynamicTable | null;
  records: IDynamicTableData[];
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
} {
  const [table, setTable] = React.useState<IDynamicTable | null>(null);
  const [records, setRecords] = React.useState<IDynamicTableData[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<string | null>(null);

  const fetchAll = React.useCallback(async () => {
    // Guard: skip fetch when tableId is missing or empty.
    if (!tableId || typeof tableId !== 'string' || tableId.trim().length === 0) {
      setTable(null);
      setRecords([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const resTable = await DynamicTableService.getTableById(tableId) as unknown as { data: IDynamicTable };
      setTable(resTable.data);

      // Pull every page via the shared loop (`fetchAllRows`, in the service module) — the
      // dynamic-tables API caps at 200 and defaults to 50, so without paginating
      // lists/tables silently truncate. Single source, shared with the CRM hooks.
      setRecords(await fetchAllRows(tableId));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Unexpected error');
    } finally {
      setIsLoading(false);
    }
  }, [tableId]);

  React.useEffect(() => { fetchAll(); }, [fetchAll]);

  return { table, records, isLoading, error, refetch: fetchAll };
}
