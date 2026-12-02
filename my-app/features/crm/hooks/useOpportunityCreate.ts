'use client';

import { useCallback, useEffect, useState } from 'react';
import { CrmService } from '../../../lib/services/crm.service';
import { DynamicTableService, fetchAllRows } from '../../../lib/services/dynamic-table.service';
import type { ConvertLeadToOpportunityInput } from '@/types/contracts/crm/CrmOpportunityDto.gen';
import type { CrmRecord } from './useCrmData';

interface DynTable {
  id: string;
  internalName?: string;
}

export interface OpportunityCreateState {
  /** Linhas de `leadPipelines` (todas as páginas). */
  pipelines: CrmRecord[];
  /** Linhas de `crmAccounts` (todas as páginas). */
  accounts: CrmRecord[];
  /** Falha ao carregar pipelines/contas: sem isto o "Criar" ficava desabilitado (pipeline vazio) sem dizer por quê. */
  loadFailed: boolean;
  /** Refaz a carga (botão "tentar de novo"). */
  reload: () => void;
  /** Cria a oportunidade a partir do lead (o lead segue aberto). A falha sobe para a tela. */
  create: (payload: ConvertLeadToOpportunityInput) => Promise<unknown>;
}

/**
 * Dados e escrita do modal "Criar oportunidade" (Contrato §3: o hook fica entre a tela e `lib/services`).
 * Carrega pipelines e contas (por internalName, todas as páginas) enquanto `enabled` (modal aberto).
 * As listas da carga anterior ficam na tela até a nova chegar; no erro, zeram e `loadFailed` liga.
 * Só a última carga vale: a resposta de uma carga cancelada (fechou, recarregou, desmontou) é descartada.
 *
 * Forma: listas + `loadFailed` em vez da união do BRIEF §5.2 (as listas da carga anterior ficam na tela até a
 * nova chegar), e `create` sem `saving` — o "enviando" da tela cobre também `onCreated` e o fechamento.
 */
export function useOpportunityCreate(opts?: { enabled?: boolean }): OpportunityCreateState {
  const enabled = opts?.enabled ?? true;
  const [pipelines, setPipelines] = useState<CrmRecord[]>([]);
  const [accounts, setAccounts] = useState<CrmRecord[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      setLoadFailed(false);
      try {
        const tablesRes = await DynamicTableService.getTables();
        const tables: DynTable[] = (tablesRes?.data ?? []) as DynTable[];
        const pipelinesTable = tables.find((tbl) => tbl?.internalName === 'leadPipelines') ?? null;
        const accountsTable = tables.find((tbl) => tbl?.internalName === 'crmAccounts') ?? null;
        const [pipelineRows, accountRows] = await Promise.all([
          pipelinesTable?.id ? (fetchAllRows(pipelinesTable.id) as Promise<CrmRecord[]>) : Promise.resolve([]),
          accountsTable?.id ? (fetchAllRows(accountsTable.id) as Promise<CrmRecord[]>) : Promise.resolve([]),
        ]);
        if (cancelled) return;
        setPipelines(pipelineRows);
        setAccounts(accountRows);
      } catch {
        if (!cancelled) {
          setPipelines([]);
          setAccounts([]);
          setLoadFailed(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const create = useCallback((payload: ConvertLeadToOpportunityInput) => CrmService.convertLeadToOpportunity(payload), []);

  return { pipelines, accounts, loadFailed, reload, create };
}
