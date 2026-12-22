import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, fireEvent } from '@testing-library/react';

/**
 * L-20261222-123137-8beb — o "Total Pago" é o das vendas filtradas, sem cancelada nem devolvida.
 * Usa `useSalesLogic` e `useSalesAnalytics` reais; só o carregamento de dados é simulado.
 */

const paid = { paymentStatus: 'Paid', status: 'Finalized' };
const sales = [
    { ...paid, id: 'dentro', date: '2026-12-10', totalAmount: 100 },
    { ...paid, id: 'fora', date: '2026-10-10', totalAmount: 40 },
    { ...paid, id: 'devolvida', date: '2026-12-11', totalAmount: 7, status: 'Returned' },
    { ...paid, id: 'cancelada', date: '2026-12-12', totalAmount: 3, status: 'Cancelled' },
    { id: 'pendente', date: '2026-12-13', totalAmount: 500, status: 'Finalized', paymentStatus: 'Pending' },
];

vi.mock('../../hooks', async () => {
    const { useSalesLogic } = await vi.importActual<typeof import('../../hooks/sales/useSalesLogic')>('../../hooks/sales/useSalesLogic');
    const { useSalesAnalytics } = await vi.importActual<typeof import('../../hooks/analytics/useSalesAnalytics')>('../../hooks/analytics/useSalesAnalytics');
    let data: ReturnType<typeof build> | undefined;
    const rows: unknown[] = [];
    const items: unknown[] = [];
    const build = () => ({
        salesTable: null, saleItemsTable: null, itemsList: [],
        isLoading: false, refetch: vi.fn(), refetchItems: vi.fn(),
        productNameMap: {}, serviceNameMap: {}, packageNameMap: {}, customerNameMap: {}, unitNameMap: {},
        salesList: sales, stockIndex: {}, updating: null,
        updateSale: vi.fn(), paySale: vi.fn(), cancelSale: vi.fn(), returnSale: vi.fn(),
    });
    // Montado no primeiro render (a fábrica é içada acima de `sales`) e estável entre renders.
    const useSalesData = () => {
        data ??= build();
        if (rows.length === 0) rows.push(...sales);
        return { ...data, analytics: useSalesAnalytics(rows, items) };
    };
    return { useSalesData, useSalesLogic };
});

vi.mock('../../components/sales', () => ({
    SalesFilterBar: ({ totalAmount, setPeriodFilter, setStatusFilter }: {
        totalAmount: number;
        setPeriodFilter: (p: string) => void;
        setStatusFilter: (s: string) => void;
    }) => (
        <>
            <span data-testid="total-pago">{String(totalAmount)}</span>
            <button type="button" onClick={() => setPeriodFilter('this_month')}>este mês</button>
            <button type="button" onClick={() => setStatusFilter('Returned')}>devolvidas</button>
        </>
    ),
    SalesTable: () => null,
    SaleDetailPanel: () => null,
}));
vi.mock('../../components/sales/SalesCreateModal', () => ({ default: () => null }));
vi.mock('../../components/sales/SaleActionModals', () => ({ SalePaymentModal: () => null, SaleReasonModal: () => null }));
vi.mock('@/features/dashboard/shared/components/StandardPagination', () => ({ StandardPagination: () => null }));
vi.mock('@/components/ui/feedback/useConfirmModal', () => ({ useConfirmModal: () => ({ confirmNode: null, confirm: vi.fn() }) }));
vi.mock('../../../shared/hooks/useFilterPersistence', () => ({ useFilterPersistence: () => ({ isOpen: false }) }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (_k: string, d?: string) => d ?? _k }) }));

import { SalesView } from '../SalesView';

const total = () => screen.getByTestId('total-pago').textContent;

describe('Total Pago da tela de vendas', () => {
    afterEach(() => vi.useRealTimers());

    it('sem filtro: soma as pagas, sem devolvida, cancelada ou pendente', () => {
        render(<SalesView tables={[]} />);
        expect(total()).toBe('140');
    });

    it('com filtro de período: só a paga dentro do período', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 11, 22, 12));
        render(<SalesView tables={[]} />);
        fireEvent.click(screen.getByRole('button', { name: 'este mês' }));
        expect(total()).toBe('100');
    });

    it('filtrando devolvidas: zero', () => {
        render(<SalesView tables={[]} />);
        fireEvent.click(screen.getByRole('button', { name: 'devolvidas' }));
        expect(total()).toBe('0');
    });
});
