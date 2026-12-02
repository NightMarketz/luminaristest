'use client';

import { useCallback, useEffect, useState } from 'react';
import { DynamicTableService } from '../../../lib/services/dynamic-table.service';
import type { IDynamicTable } from '../../dashboard/components/shared/dynamic-tables.client';

export interface CrmTablesState {
  tables: IDynamicTable[];
  isLoading: boolean;
  error: string | null;
}

/**
 * Lista de tabelas do tenant para as telas de CRM montadas sobre o motor (`CrmTableScreen`), que resolvem a sua
 * tabela por `internalName` (Contrato §3: o hook fica entre a tela e `lib/services`).
 *
 * Forma: `tables`/`isLoading`/`error` soltos, como a tela já lia, e sem `reload` (BRIEF §5.2) — a tela carrega
 * uma vez, ao montar, e não oferece recarga.
 */
export function useCrmTables(): CrmTablesState {
  const [tables, setTables] = useState<IDynamicTable[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await DynamicTableService.getTables();
      const list = Array.isArray(res?.data) ? (res.data as unknown as IDynamicTable[]) : [];
      setTables(list);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load tables');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { tables, isLoading, error };
}
