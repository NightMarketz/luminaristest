import { useCallback, useEffect, useState } from 'react';
import { useLatestRequest } from '../../../lib/hooks/useLatestRequest';
import { DynamicTableService } from '../../../lib/services/dynamic-table.service';
import { fetchAllRows } from '../lib/crmFetch';
import type { CrmRecord } from './useCrmData';

interface DynTable {
  id: string;
  internalName?: string;
  schema?: unknown;
}

export interface CrmTableState {
  loading: boolean;
  error: string | null;
  table: DynTable | null;
  rows: CrmRecord[];
  reload: () => Promise<void>;
}

/**
 * Generic loader for a single CRM/preset table, resolved by its stable
 * `internalName` (e.g. 'crmContacts', 'leadProposals'). Returns the rows so
 * list screens can render them without bespoke fetching logic.
 */
export function useCrmTable(internalName: string): CrmTableState {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [table, setTable] = useState<DynTable | null>(null);
  const [rows, setRows] = useState<CrmRecord[]>([]);

  const begin = useLatestRequest();

  // Cadeia de promises (não `async`): o estado só é gravado depois da resposta, nunca direto do efeito.
  const load = useCallback((): Promise<void> => {
    const isCurrent = begin();
    return Promise.resolve(DynamicTableService.getTables())
      .then((tablesRes) => {
        if (!isCurrent()) return;
        const tables: DynTable[] = (tablesRes?.data ?? []) as DynTable[];
        const t = tables.find((x) => x?.internalName === internalName) ?? null;
        setTable(t);
        if (!t?.id) {
          setRows([]);
          return;
        }
        return Promise.resolve(fetchAllRows(t.id)).then((fetched) => {
          if (!isCurrent()) return;
          setRows(fetched as CrmRecord[]);
        });
      })
      .catch((e: unknown) => {
        if (!isCurrent()) return;
        setError(e instanceof Error ? e.message : 'Falha ao carregar dados');
      })
      .finally(() => {
        if (isCurrent()) setLoading(false);
      });
  }, [internalName, begin]);

  // Recarga pedida de fora: mostra "carregando" e limpa o erro antes de buscar.
  const reload = useCallback((): Promise<void> => {
    setLoading(true);
    setError(null);
    return load();
  }, [load]);

  // Outra carga (novo recorte): volta a "carregando" e limpa o erro no render, como o efeito antigo fazia.
  const [seenLoader, setSeenLoader] = useState({ load });
  if (seenLoader.load !== load) {
    setSeenLoader({ load });
    setLoading(true);
    setError(null);
  }

  useEffect(() => {
    void load();
  }, [load]);

  return { loading, error, table, rows, reload };
}
