'use client';

import { useCallback, useMemo, useState } from 'react';
import { useResource } from '@/lib/hooks/useResource';
import { packageAcceptancesService, type ValidityNotice } from '@/lib/services/packageAcceptances.service';

/**
 * Texto de validade do pacote para uma compra (FE-INCR-PACOTE-VALIDADE item 10): busca `GET /package-acceptances/notice`
 * sempre que unidade, pacote ou data mudam. O texto é do servidor (fonte única) e é mostrado literal — este hook só o traz.
 * `idle` = faltam dados para perguntar; `error` bloqueia o aceite (não se aceita o que não se viu).
 */
export type ValidityNoticeState =
    | { status: 'idle' }
    | { status: 'loading' }
    | { status: 'ready'; notice: ValidityNotice }
    | { status: 'error' };

export function useValidityNotice(
    unitId: string | undefined,
    packageId: string | undefined,
    saleDate: string | undefined,
): { state: ValidityNoticeState; reload: () => void } {
    const [attempt, setAttempt] = useState(0);

    const key = unitId && packageId && saleDate ? `${unitId}|${packageId}|${saleDate}|${attempt}` : null;
    const { data, error, loading } = useResource(
        key,
        () => packageAcceptancesService.getNotice(unitId ?? '', packageId ?? '', saleDate ?? ''), // erro já notificado pelo apiClient
    );
    const state = useMemo<ValidityNoticeState>(() => {
        if (key === null) return { status: 'idle' };
        if (loading) return { status: 'loading' };
        if (error !== undefined || data === undefined) return { status: 'error' };
        return { status: 'ready', notice: data };
    }, [key, loading, error, data]);

    const reload = useCallback(() => setAttempt((n) => n + 1), []);
    return { state, reload };
}
