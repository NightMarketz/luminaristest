'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLatestRequest } from './useLatestRequest';
import { DynamicTableService, fetchAllRows } from '../../../lib/services/dynamic-table.service';
import type { CrmRecord } from './useCrmData';

interface DynTable {
  id: string;
  internalName?: string;
  schema?: unknown;
}

/** Campos que o formulário de tarefa do lead informa; o resto (`status`, `leadId`, `order`) é do hook. */
export interface LeadTaskInput {
  name: string;
  date: string;
  priority: string;
  assigneeId: string | null;
}

export interface LeadTasksState {
  loading: boolean;
  error: string | null;
  tasks: CrmRecord[];
  tasksTableId: string | null;
  reload: () => Promise<void>;
  /** Cria a tarefa do lead em "To Do". Não recarrega: a tela pede `reload`. */
  createTask: (input: LeadTaskInput) => Promise<unknown>;
  /** Troca o status da tarefa (concluir/reabrir). Não recarrega: a tela pede `reload`. */
  setTaskStatus: (taskId: string, status: string) => Promise<unknown>;
}

// Status ordering for the secondary sort (open work first, Done last).
const STATUS_ORDER: Record<string, number> = {
  'To Do': 0,
  'In Progress': 1,
  'In Review': 2,
  Done: 3,
};

/**
 * Loads the `tasks` table (resolved by stable `internalName`, never by index),
 * fetches all rows and narrows them to a single lead. Sorted by due date (`date`)
 * ascending, then by status so open work surfaces first. Returns the resolved
 * table id (the panel gates its form on it) and the write actions.
 *
 * Forma: escritas (`createTask`, `setTaskStatus`) devolvem a Promise do serviço e não guardam `saving`
 * (BRIEF §5.2) — o "ocupado" da tela é por linha e cobre também a recarga.
 */
export function useLeadTasks(leadId: string): LeadTasksState {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tasksTableId, setTasksTableId] = useState<string | null>(null);
  const [rows, setRows] = useState<CrmRecord[]>([]);

  const begin = useLatestRequest();

  const reload = useCallback(async () => {
    const isCurrent = begin();
    setLoading(true);
    setError(null);
    try {
      const tablesRes = await DynamicTableService.getTables();
      if (!isCurrent()) return;
      const tables: DynTable[] = (tablesRes?.data ?? []) as DynTable[];
      const tasksTable = tables.find((x) => x?.internalName === 'tasks') ?? null;
      setTasksTableId(tasksTable?.id ?? null);
      if (!tasksTable?.id) {
        // tasks table not installed in this tenant — degrade gracefully.
        setRows([]);
        return;
      }
      const fetched = (await fetchAllRows(tasksTable.id)) as CrmRecord[];
      if (!isCurrent()) return;
      setRows(fetched);
    } catch (e) {
      if (!isCurrent()) return;
      setError(e instanceof Error ? e.message : 'Falha ao carregar tarefas');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [begin]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Narrow to this lead, then sort by due date asc, status as tiebreaker.
  // Memoized so re-renders of the modal don't recompute (contract §3).
  const tasks = useMemo(() => {
    return rows
      .filter((r) => String(r.data?.leadId ?? '') === leadId)
      .sort((a, b) => {
        const da = String(a.data?.date ?? '');
        const db = String(b.data?.date ?? '');
        if (da !== db) return da < db ? -1 : 1;
        const sa = STATUS_ORDER[String(a.data?.status ?? '')] ?? 99;
        const sb = STATUS_ORDER[String(b.data?.status ?? '')] ?? 99;
        return sa - sb;
      });
  }, [rows, leadId]);

  const createTask = useCallback(
    async ({ name, date, priority, assigneeId }: LeadTaskInput) => {
      if (!tasksTableId) throw new Error('tasks table not installed');
      return DynamicTableService.createRecord(tasksTableId, {
        data: {
          name,
          status: 'To Do',
          date,
          priority,
          assigneeId,
          leadId,
          order: 0,
        },
      });
    },
    [tasksTableId, leadId],
  );

  const setTaskStatus = useCallback(
    async (taskId: string, status: string) => {
      if (!tasksTableId) throw new Error('tasks table not installed');
      return DynamicTableService.updateRecord(tasksTableId, taskId, { data: { status } });
    },
    [tasksTableId],
  );

  return { loading, error, tasks, tasksTableId, reload, createTask, setTaskStatus };
}
