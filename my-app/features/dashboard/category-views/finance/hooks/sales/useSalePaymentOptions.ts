'use client';

import { useEffect, useState } from 'react';
import { SALE_PAYMENT_METHODS, type SalePaymentMethod } from '@/lib/services/sales.service';
import { packageBalancesService, type CustomerPackageBalance } from '@/lib/services/packageBalances.service';

export interface UseSalePaymentOptionsParams {
    /** Só carrega com o modal aberto; ao fechar, a lista de saldos volta a vazia. */
    isOpen: boolean;
    unitId: string;
    customerId: string;
    /** Venda de pacote: o pacote vendido não aparece como saldo para pagar a própria compra (FE-INCR-VENDA-PACOTE item 7) */
    soldPackageId?: string;
}

/**
 * O que o modal de pagamento da venda oferece: as formas de pagamento que o DTO do settlement aceita e os pacotes do
 * cliente com saldo (`GET /package-balances`), já sem o pacote da própria venda.
 *
 * Forma: `paymentMethods` e `balances` soltos, sem a união do BRIEF §5.2 — a falha da carga já é avisada pelo
 * apiClient e "sem pacote" é estado válido da tela. `paymentMethods` é a constante do serviço entregue como dado.
 */
export function useSalePaymentOptions({ isOpen, unitId, customerId, soldPackageId }: UseSalePaymentOptionsParams): {
    paymentMethods: readonly SalePaymentMethod[];
    balances: CustomerPackageBalance[];
} {
    const [balances, setBalances] = useState<CustomerPackageBalance[]>([]);

    useEffect(() => {
        if (!isOpen) {
            setBalances([]);
            return;
        }
        if (!unitId || !customerId) return;
        let alive = true;
        packageBalancesService
            .listBalances(unitId, customerId)
            .then((rows) => { if (alive) setBalances(rows.filter((b) => b.balanceCents > 0 && b.packageId !== soldPackageId)); })
            .catch(() => { /* erro notificado pelo apiClient; sem pacote é estado válido */ });
        return () => { alive = false; };
    }, [isOpen, unitId, customerId, soldPackageId]);

    return { paymentMethods: SALE_PAYMENT_METHODS, balances };
}
