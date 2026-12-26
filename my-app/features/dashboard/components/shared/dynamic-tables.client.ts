import React from 'react';
import { DynamicTableService } from '../../../../lib/services/dynamic-table.service';
import { fetchAllRows } from '../../../../lib/dynamicTableFetch';
import { useLatestCallback, useLatestRequest } from '../../../../lib/hooks/useLatestRequest';

export interface IDynamicTableData {
  id: string;
  data: Record<string, unknown>;
}

export interface ISchemaField { name: string; label?: string; type: string; required?: boolean; hidden?: boolean; readOnly?: boolean; format?: string; defaultValue?: unknown; validation?: { minValue?: number; maxValue?: number }; requiredIf?: { field: string; op: 'eq' | 'neq' | 'in'; value: unknown }; options?: Array<string | { label: string; value: string }>; numberFormat?: 'currency' | 'percentage' | 'integer' | 'decimal'; relation?: { targetTable?: string; allowMultiple?: boolean } }
export interface ITableSchema { defaultDisplayField?: string; fields: ISchemaField[]; ui?: { presentation?: 'standalone' | 'embedded' | 'system' } }

export interface IDynamicTable {
  id: string;
  name: string;
  key?: string;
  internalName?: string | null;
  category?: string;
  schema: ITableSchema | null;
}

export function isTableSchema(value: unknown): value is ITableSchema {
  return Boolean(value) && typeof value === 'object' && Array.isArray((value as { fields?: unknown }).fields);
}

export function useTableData(tableId: string): {
  table: IDynamicTable | null;
  records: IDynamicTableData[];
  isLoading: boolean;
  error: string | null;
  /** A última carga foi recusada por falta de permissão (403): repetir não resolve. */
  forbidden: boolean;
  /** Os registros desta tabela já chegaram ao menos uma vez: uma recarga pode manter a lista na tela. */
  hasLoaded: boolean;
  refetch: () => Promise<void>;
} {
  const [table, setTable] = React.useState<IDynamicTable | null>(null);
  const [records, setRecords] = React.useState<IDynamicTableData[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<string | null>(null);
  const [forbidden, setForbidden] = React.useState(false);
  const [loadedId, setLoadedId] = React.useState<string | null>(null);

  // Só o último pedido grava: a tabela anterior, respondendo depois, é descartada.
  const begin = useLatestRequest();

  // Cadeia de promises (não `async`): o estado só é gravado depois da resposta, nunca direto do efeito.
  const load = React.useCallback((): Promise<void> => {
    const isCurrent = begin();
    // Guard: skip fetch when tableId is missing or empty.
    if (!tableId || typeof tableId !== 'string' || tableId.trim().length === 0) {
      return Promise.resolve().then(() => {
        if (!isCurrent()) return;
        setTable(null);
        setRecords([]);
        setError(null);
        setLoadedId(tableId);
        setIsLoading(false);
      });
    }

    return Promise.resolve(DynamicTableService.getTableById(tableId) as unknown as Promise<{ data: IDynamicTable }>)
      .then((resTable) => {
        if (!isCurrent()) return [];
        setTable(resTable.data);

        // Pull every page via the shared loop (lib/dynamicTableFetch) — the
        // dynamic-tables API caps at 200 and defaults to 50, so without paginating
        // lists/tables silently truncate. Single source, shared with crmFetch.
        return fetchAllRows(tableId);
      })
      .then((rows) => {
        if (!isCurrent()) return;
        setRecords(rows);
        setLoadedId(tableId);
      })
      .catch((e: unknown) => {
        if (!isCurrent()) return;
        setError(e instanceof Error ? e.message : 'Unexpected error');
        setForbidden((e as { status?: number } | null)?.status === 403);
      })
      .finally(() => {
        if (isCurrent()) setIsLoading(false);
      });
  }, [begin, tableId]);

  // Recarga pedida de fora (refetch): mostra "carregando" e limpa o erro antes de buscar.
  const fetchAll = useLatestCallback((): Promise<void> => {
    setIsLoading(true);
    setError(null);
    return load();
  });

  // Outra tabela: volta a "carregando" e limpa o erro no render, como o efeito antigo fazia.
  const [seenLoader, setSeenLoader] = React.useState({ load });
  if (seenLoader.load !== load) {
    setSeenLoader({ load });
    setIsLoading(true);
    setError(null);
  }

  React.useEffect(() => { void load(); }, [load]);

  return { table, records, isLoading, error, forbidden: error !== null && forbidden, hasLoaded: loadedId === tableId, refetch: fetchAll };
}
