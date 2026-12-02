'use client';

import { useCallback, useEffect, useState } from 'react';
import { packageAcceptancesService, type PackageAcceptance } from '@/lib/services/packageAcceptances.service';
import { packageBalancesService } from '@/lib/services/packageBalances.service';

export type PackageAcceptanceState =
    | { status: 'loading' }
    | { status: 'ready'; acceptance: PackageAcceptance | null }
    | { status: 'error' };

export interface UsePackageSaleValidityParams {
    unitId: string;
    saleId: string;
    packageId: string;
    customerId?: string;
    /** O saldo só é creditado na finalização (F13): antes disso não há `expiresAt` a mostrar. */
    isFinalized: boolean;
}

/**
 * Leituras do bloco de validade no detalhe da venda de pacote: o aceite gravado da venda e a validade do saldo do
 * cliente naquele pacote. `reload()` refaz as duas (depois de registrar o aceite).
 *
 * Forma: o aceite sai na união `loading | ready | error`; a validade do saldo sai solta (`string | null`), porque é
 * só informativa — a falha dela não aparece na tela.
 */
export function usePackageSaleValidity({ unitId, saleId, packageId, customerId, isFinalized }: UsePackageSaleValidityParams): {
    acceptanceState: PackageAcceptanceState;
    balanceExpiresOn: string | null;
    reload: () => void;
} {
    const [acceptanceState, setAcceptanceState] = useState<PackageAcceptanceState>({ status: 'loading' });
    const [reloadKey, setReloadKey] = useState(0);
    const [balanceExpiresOn, setBalanceExpiresOn] = useState<string | null>(null);

    useEffect(() => {
        let alive = true;
        setAcceptanceState({ status: 'loading' });
        packageAcceptancesService
            .getBySale(unitId, saleId)
            .then((acceptance) => { if (alive) setAcceptanceState({ status: 'ready', acceptance }); })
            .catch(() => { if (alive) setAcceptanceState({ status: 'error' }); }); // erro notificado pelo apiClient
        return () => { alive = false; };
    }, [unitId, saleId, reloadKey]);

    // F13/I4: o saldo creditado carrega a validade do crédito (a recompra a junta); mostrada ao lado quando difere da da venda.
    useEffect(() => {
        setBalanceExpiresOn(null);
        if (!isFinalized || !customerId) return;
        let alive = true;
        packageBalancesService
            .listBalances(unitId, customerId)
            .then((rows) => { if (alive) setBalanceExpiresOn(rows.find((b) => b.packageId === packageId)?.expiresOn ?? null); })
            .catch(() => { /* só informativo */ });
        return () => { alive = false; };
    }, [unitId, customerId, packageId, isFinalized, reloadKey]);

    const reload = useCallback(() => setReloadKey((n) => n + 1), []);
    return { acceptanceState, balanceExpiresOn, reload };
}
