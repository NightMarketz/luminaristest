import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLatestRequest } from '../../../lib/hooks/useLatestRequest';
import { DynamicTableService } from '../../../lib/services/dynamic-table.service';
import { fetchAllRows } from '../lib/crmFetch';

export interface CrmRecord {
  id: string;
  data: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export interface CrmKpis {
  totalLeads: number;
  openLeads: number;
  wonLeads: number;
  lostLeads: number;
  pipelineValue: number;
  winRate: number; // 0-100
}

export interface CrmData {
  loading: boolean;
  error: string | null;
  leadsTableId: string | null;
  leads: CrmRecord[];
  stages: CrmRecord[];
  pipelines: CrmRecord[];
  /** First-class opportunities (`crmOpportunities`) — reuses leadStages/leadPipelines. */
  opportunities: CrmRecord[];
  opportunitiesTableId: string | null;
  /** False when the `crmOpportunities` table is not installed in this tenant. */
  opportunitiesInstalled: boolean;
  kpis: CrmKpis;
  reload: () => Promise<void>;
}

const EMPTY_KPIS: CrmKpis = {
  totalLeads: 0,
  openLeads: 0,
  wonLeads: 0,
  lostLeads: 0,
  pipelineValue: 0,
  winRate: 0,
};

interface DynTable {
  id: string;
  internalName?: string;
  schema?: unknown;
}

function resolveTable(tables: DynTable[], internalName: string): DynTable | null {
  return tables.find((t) => t?.internalName === internalName) ?? null;
}

function computeKpis(leads: CrmRecord[]): CrmKpis {
  if (!leads.length) return EMPTY_KPIS;
  let openLeads = 0;
  let wonLeads = 0;
  let lostLeads = 0;
  let pipelineValue = 0;
  for (const lead of leads) {
    const status = String(lead.data?.status ?? 'Open');
    if (status === 'Won') wonLeads++;
    else if (status === 'Lost' || status === 'Disqualified') lostLeads++;
    else openLeads++;
    const amount = Number(lead.data?.latestProposalAmount ?? 0);
    if (Number.isFinite(amount) && status !== 'Lost' && status !== 'Disqualified') {
      pipelineValue += amount;
    }
  }
  const closed = wonLeads + lostLeads;
  const winRate = closed > 0 ? Math.round((wonLeads / closed) * 100) : 0;
  return { totalLeads: leads.length, openLeads, wonLeads, lostLeads, pipelineValue, winRate };
}

/**
 * Loads the CRM data set (leads, stages, pipelines) by resolving the preset
 * tables via their stable `internalName`, then derives top-level KPIs.
 */
export function useCrmData(): CrmData {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [leadsTableId, setLeadsTableId] = useState<string | null>(null);
  const [leads, setLeads] = useState<CrmRecord[]>([]);
  const [stages, setStages] = useState<CrmRecord[]>([]);
  const [pipelines, setPipelines] = useState<CrmRecord[]>([]);
  const [opportunities, setOpportunities] = useState<CrmRecord[]>([]);
  const [opportunitiesTableId, setOpportunitiesTableId] = useState<string | null>(null);

  const begin = useLatestRequest();

  // Cadeia de promises (não `async`): o estado só é gravado depois da resposta, nunca direto do efeito.
  const load = useCallback((): Promise<void> => {
    const isCurrent = begin();
    return Promise.resolve(DynamicTableService.getTables())
      .then((tablesRes) => {
        if (!isCurrent()) return;
        const tables: DynTable[] = (tablesRes?.data ?? []) as DynTable[];

        const leadsTable = resolveTable(tables, 'leads');
        const stagesTable = resolveTable(tables, 'leadStages');
        const pipelinesTable = resolveTable(tables, 'leadPipelines');
        // crmOpportunities is installed at runtime (install-table) — it may be absent.
        const opportunitiesTable = resolveTable(tables, 'crmOpportunities');
        setLeadsTableId(leadsTable?.id ?? null);
        setOpportunitiesTableId(opportunitiesTable?.id ?? null);

        const pull = (table: DynTable | null): Promise<CrmRecord[]> => {
          if (!table?.id) return Promise.resolve([]);
          return Promise.resolve(fetchAllRows(table.id)) as Promise<CrmRecord[]>;
        };

        return Promise.all([
          pull(leadsTable),
          pull(stagesTable),
          pull(pipelinesTable),
          pull(opportunitiesTable),
        ]).then(([leadRows, stageRows, pipelineRows, opportunityRows]) => {
          if (!isCurrent()) return;
          setLeads(leadRows);
          setStages(stageRows);
          setPipelines(pipelineRows);
          setOpportunities(opportunityRows);
        });
      })
      .catch((e: unknown) => {
        if (!isCurrent()) return;
        setError(e instanceof Error ? e.message : 'Falha ao carregar dados do CRM');
      })
      .finally(() => {
        if (isCurrent()) setLoading(false);
      });
  }, [begin]);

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

  // Single-pass aggregation over all leads — memoize so unrelated context/render
  // churn doesn't recompute it (contract §3).
  const kpis = useMemo(() => computeKpis(leads), [leads]);

  return {
    loading,
    error,
    leadsTableId,
    leads,
    stages,
    pipelines,
    opportunities,
    opportunitiesTableId,
    opportunitiesInstalled: opportunitiesTableId !== null,
    kpis,
    reload,
  };
}
