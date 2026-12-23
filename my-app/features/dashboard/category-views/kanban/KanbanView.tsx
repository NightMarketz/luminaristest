'use client';

import React, { useState } from 'react';
import type { IDynamicTable } from '../../components/shared/dynamic-tables.client';
import { useKanbanData } from './hooks/useKanbanData';
import InternalKanbanView from './InternalKanbanView';

interface KanbanViewProps {
  tables: IDynamicTable[];
}

export default function KanbanView({ tables }: KanbanViewProps) {
  const { kanbanTables, tasks, isLoading, error: kanbanError, refetch, schemaByTableId } = useKanbanData(tables);
  const error = kanbanError ? new Error(kanbanError) : null;
  const [activeTabId, setActiveTabId] = useState<string>('');

  // Sem aba escolhida, vale a primeira tabela que chegar (ajuste no render).
  if (!activeTabId && kanbanTables[0]?.id) {
    setActiveTabId(kanbanTables[0].id);
  }

  return (
    <InternalKanbanView
      tables={kanbanTables}
      tasks={tasks}
      activeTabId={activeTabId}
      setActiveTabId={setActiveTabId}
      schemaByTableId={schemaByTableId}
      isLoading={isLoading}
      error={error}
      refetch={refetch}
    />
  );
}
