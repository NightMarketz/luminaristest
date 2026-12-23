'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { IDynamicTable, ISchemaField } from '../../../components/shared/dynamic-tables.client';
import { DynamicTableService } from '../../../../../lib/services/dynamic-table.service';
import { Task } from '../../../../../types/Task.types';
import { useLatestCallback, useLatestRequest } from '../../../../../lib/hooks/useLatestRequest';

export function useKanbanData(tables: IDynamicTable[]) {
    // Filter tables with 'kanban' or 'tasks' category
    const kanbanTables = useMemo(() => {
        return tables.filter(t =>
            t.category === 'kanban' ||
            t.category === 'tasks' ||
            t.internalName === 'tasks' ||
            t.name.toLowerCase() === 'tasks' ||
            t.name.toLowerCase() === 'tarefas'
        );
    }, [tables]);

    const [aggregatedData, setAggregatedData] = useState<Task[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [schemaMap, setSchemaMap] = useState<Record<string, unknown>>({});
    const [error, setError] = useState<string | null>(null);
    // Emenda 1 (F-KRO-1/2): a última busca falhou? Ref para o listener `online` não re-registrar
    const lastFetchFailed = useRef(false);
    // BRD F-73.2: alguma busca já trouxe dado? Sem isso, a primeira carga com todas as tabelas falhando vira quadro vazio.
    const hasLoadedOnce = useRef(false);

    // Só a última busca grava: a das tabelas anteriores, chegando depois, é descartada.
    const begin = useLatestRequest();

    // Ao trocar de tabelas, liga "carregando" (ou esvazia o quadro) já no render.
    const [seenTables, setSeenTables] = useState<IDynamicTable[] | null>(null);
    if (seenTables !== kanbanTables) {
        setSeenTables(kanbanTables);
        if (kanbanTables.length === 0) {
            setIsLoading(false);
            setAggregatedData([]);
        } else {
            setIsLoading(true);
            setError(null);
        }
    }

    // A busca em si: estado só é gravado quando a resposta chega.
    const load = useCallback((): Promise<void> => {
        const isCurrent = begin();
        if (kanbanTables.length === 0) {
            lastFetchFailed.current = false;
            return Promise.resolve();
        }

        const results: Task[] = [];
        const newSchemaMap: Record<string, unknown> = {};
        const failedTableIds = new Set<string>();

        return Promise.all(kanbanTables.map(async (table) => {
            const [tableData, tableRecords] = await Promise.all([
                DynamicTableService.getTableById(table.id).catch(() => null),
                DynamicTableService.getTableData(table.id).catch(() => null)
            ]);

            type TableMetaWithData = { success?: boolean; data?: { schema?: unknown } };
            const tableDataTyped = tableData as unknown as TableMetaWithData;
            if (tableDataTyped?.success && tableDataTyped.data) {
                newSchemaMap[table.id] = tableDataTyped.data.schema || table.schema;
            } else {
                newSchemaMap[table.id] = table.schema;
            }

            type TableRecordsTyped = { success?: boolean; data?: Array<{ id: string; data?: Record<string, unknown>; createdAt?: string; updatedAt?: string }> };
            const tableRecordsTyped = tableRecords as unknown as TableRecordsTyped;
            if (tableRecordsTyped?.success && tableRecordsTyped.data) {
                const records = tableRecordsTyped.data || [];

                // Extract columns to determine default status
                let defaultStatus = 'todo';
                const schema = newSchemaMap[table.id] as { fields?: ISchemaField[] } | null;
                if (schema && schema.fields) {
                    const statusField = schema.fields.find((f: ISchemaField) => f.name === 'status');
                    if (statusField && statusField.options && statusField.options.length > 0) {
                        defaultStatus = typeof statusField.options[0] === 'string'
                            ? statusField.options[0]
                            : statusField.options[0].value;
                    }
                }

                records.forEach((record) => {
                    const data = (record.data || {}) as Record<string, unknown>;
                    results.push({
                        ...data, // Preserve all dynamic fields from the backend
                        data, // SortSelect/sortRecords leem os campos em record.data (passo 7 do RUNBOOK-KANBAN-REORDER)
                        id: record.id,
                        name: (data.name || data.title || 'Untitled') as string,
                        description: (data.description || '') as string,
                        status: (data.status || defaultStatus) as 'To_Do' | 'In_Progress' | 'Done' | 'Archived',
                        priority: (data.priority || null) as 'Low' | 'Medium' | 'High' | 'Urgent' | null,
                        createdAt: record.createdAt ?? '',
                        updatedAt: record.updatedAt ?? '',
                        dynamicTableId: table.id,
                    });
                });
            } else {
                console.error(`Failed to fetch data for table ${table.name}`);
                failedTableIds.add(table.id);
            }
        })).then(() => {
            if (!isCurrent()) return;

            // Tabela que falhou mantém os cards já carregados (refetch offline não esvazia o quadro)
            setAggregatedData(prev => [...results, ...prev.filter(t => typeof t.dynamicTableId === 'string' && failedTableIds.has(t.dynamicTableId))]);
            setSchemaMap(newSchemaMap);
            lastFetchFailed.current = failedTableIds.size > 0;
            if (failedTableIds.size < kanbanTables.length) {
                hasLoadedOnce.current = true;
            } else if (!hasLoadedOnce.current) {
                setError('Failed to load tasks');
            }
        }).catch((err: unknown) => {
            if (!isCurrent()) return;
            console.error('Error fetching kanban data:', err);
            setError('Failed to load tasks');
            lastFetchFailed.current = true;
        }).finally(() => {
            if (isCurrent()) setIsLoading(false);
        });
    }, [begin, kanbanTables]);

    // Busca pedida por evento (volta da rede, salvar): religa "carregando" antes de buscar.
    const fetchData = useCallback((): Promise<void> => {
        if (kanbanTables.length === 0) {
            setIsLoading(false);
            setAggregatedData([]);
        } else {
            setIsLoading(true);
            setError(null);
        }
        return load();
    }, [load, kanbanTables]);

    useEffect(() => {
        void load();
    }, [load]);

    // Emenda 1 (F-KRO-3 = só o `online`): a rede voltou e a última busca falhou → busca de novo
    useEffect(() => {
        const onOnline = () => { if (lastFetchFailed.current) void fetchData(); };
        window.addEventListener('online', onOnline);
        return () => window.removeEventListener('online', onOnline);
    }, [fetchData]);

    // Recarga pedida depois de um `await` vale para as tabelas de agora.
    const refetch = useLatestCallback(fetchData);

    return {
        kanbanTables,
        tasks: aggregatedData,
        isLoading,
        error,
        refetch,
        schemaByTableId: schemaMap,
    };
}
