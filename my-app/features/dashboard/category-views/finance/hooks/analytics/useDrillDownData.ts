'use client';

import { useState, useEffect } from 'react';
import { FinanceService } from '../../services/FinanceService';
import { IDynamicTable } from '../../../../components/shared/dynamic-tables.client';



export interface DrillDownResult {
    id: string;
    data: Record<string, unknown>;
    createdAt: string;
    updatedAt: string;
}

interface PaginationInfo {
    page: number;
    limit: number;
    totalRecords: number;
    totalPages: number;
}

export function useDrillDownData(tableId?: string, recordIds?: string[], fields?: string[], page: number = 1, limit: number = 20) {
    const [data, setData] = useState<DrillDownResult[]>([]);
    const [schema, setSchema] = useState<IDynamicTable | null>(null);
    const [pagination, setPagination] = useState<PaginationInfo | null>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    // Memoize array strings to avoid complex expressions in useEffect deps
    const recordIdsStr = recordIds?.join(',') || '';
    const fieldsStr = fields?.join(',') || '';

    // Sem registros: limpa tudo. Parâmetros novos: liga "carregando" e limpa o erro (o dado antigo fica).
    const requestKey = tableId && recordIds && recordIds.length > 0
        ? `${tableId}|${recordIdsStr}|${fieldsStr}|${page}|${limit}`
        : null;
    const [seen, setSeen] = useState<{ key: string | null } | null>(null);
    if (seen === null || seen.key !== requestKey) {
        setSeen({ key: requestKey });
        if (requestKey === null) {
            setData([]);
            setSchema(null);
            setPagination(null);
            setLoading(false);
        } else {
            setLoading(true);
            setError(null);
        }
    }

    useEffect(() => {
        if (!tableId || !recordIds || recordIds.length === 0) return;

        // Parâmetros novos (ou desmonte) invalidam a busca anterior.
        let current = true;

        new Promise<unknown>((resolve) => {
                const params = new URLSearchParams();
                params.append('tableId', tableId);
                params.append('recordIds', recordIds.join(','));
                
                if (fields && fields.length > 0) {
                    params.append('fields', fields.join(','));
                }
                params.append('page', page.toString());
                params.append('limit', limit.toString());

                resolve(FinanceService.getDrillDownData(params.toString()));
        })
            .then((rawBody) => {
                const body = rawBody as { success?: boolean; data?: DrillDownResult[]; schema?: IDynamicTable; pagination?: PaginationInfo; error?: string } | null;

                if (!current) return;
                if (body && body.success) {
                    setData(body.data || []);
                    setSchema(body.schema || null);
                    setPagination(body.pagination || null);
                } else {
                    throw new Error(body?.error || 'Unknown API error');
                }
            })
            .catch((err: unknown) => {
                if (!current) return;
                console.error('[useDrillDownData] Error:', err);
                setError(err instanceof Error ? err.message : 'Error fetching data');
            })
            .finally(() => {
                if (current) setLoading(false);
            });

        return () => { current = false; };
    }, [tableId, recordIdsStr, fieldsStr, page, limit]);

    return { data, schema, pagination, loading, error };
}
