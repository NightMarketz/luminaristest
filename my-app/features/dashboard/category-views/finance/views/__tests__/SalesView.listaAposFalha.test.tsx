import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SalesView } from '../SalesView';
import { DynamicTableService } from '@/lib/services/dynamic-table.service';
import { salesService } from '@/lib/services/sales.service';
import { FinanceService } from '../../services/FinanceService';
import type { IDynamicTable } from '@/features/dashboard/components/shared/dynamic-tables.client';

/**
 * Revisão do #1802 (A1): toda mensagem de falha do formulário manda conferir a lista de vendas, então fechar a janela tem
 * de mostrar a lista do servidor. Tela, modal, formulário, `useSalesData` e `useTableData` são os reais; simulados são o
 * servidor (`db`), os seletores e o catálogo.
 */

type Row = { id: string; data: Record<string, unknown> };
const db = vi.hoisted(() => ({ sales: [] as Row[], validityDays: null as number | null }));

vi.mock('next-i18next', () => {
    const t = (key: string, def?: unknown) => (typeof def === 'string' ? def : key);
    return { useTranslation: () => ({ t, i18n: { language: 'pt' } }) };
});
vi.mock('@/lib/context/CurrencyContext', () => ({ useFormatCurrency: () => (v: number) => `R$ ${v}`, useCurrency: () => ({ currency: 'BRL' }) }));
vi.mock('@/lib/notifications/notify', () => ({ notify: vi.fn() }));
vi.mock('@/lib/services/dynamic-table.service', () => ({
    DynamicTableService: {
        getTableById: vi.fn(async (id: string) => ({ data: { id, name: id, schema: { fields: [] } } })),
        getTableData: vi.fn(async (id: string) => ({ data: id === 'tbl-sales' ? structuredClone(db.sales) : [], totalPages: 1 })),
    },
}));
vi.mock('@/lib/services/sales.service', async (original) => ({
    ...(await original<typeof import('@/lib/services/sales.service')>()),
    salesService: { createSale: vi.fn() },
}));
vi.mock('../../services/FinanceService', async (original) => ({
    ...(await original<typeof import('../../services/FinanceService')>()),
    FinanceService: { updateSale: vi.fn() },
}));
vi.mock('@/lib/services/packageAcceptances.service', async (original) => ({
    ...(await original<typeof import('@/lib/services/packageAcceptances.service')>()),
    packageAcceptancesService: { create: vi.fn(async () => ({ id: 'acc-1' })) },
}));
vi.mock('../../hooks/sales/useValidityNotice', () => ({
    useValidityNotice: () => ({
        state: { status: 'ready', notice: { validityDays: db.validityDays, saleDate: '2026-12-23', expiresOn: '2027-01-23', textVersion: 'v1', text: 'Texto', textSha256: 'a'.repeat(64) } },
        reload: () => {},
    }),
}));
vi.mock('../../hooks/sales/usePackageCatalog', () => ({
    usePackageCatalog: () => ({ pkg1: { name: 'Pacote', price: 300, validityDays: 30, active: true } }),
}));
vi.mock('../../hooks/sales/useServicePriceIndex', () => ({ useServicePriceIndex: () => ({}) }));
vi.mock('@/features/dashboard/components/forms/RelationSelector', () => ({
    default: ({ name, onChange }: { name: string; onChange: (n: string, v: string) => void }) => (
        <input data-testid={`rel-${name}`} onChange={(e) => onChange(name, e.target.value)} />
    ),
}));
vi.mock('../../components/sales/create/SaleItemsManager', () => ({
    SaleItemsManager: ({ items, onAddItem, onUpdateItem }: { items: Array<{ id: string }>; onAddItem: () => void; onUpdateItem: (id: string, p: Record<string, unknown>) => void }) => (
        <div>
            <button onClick={onAddItem}>add-item</button>
            <button onClick={() => items[0] && onUpdateItem(items[0].id, { packageId: 'pkg1', unitPrice: 300 })}>pick-package</button>
        </div>
    ),
}));

const field = (name: string) => ({ name, label: name, type: 'string' });
const tables = [
    { id: 'tbl-sales', name: 'Sales', internalName: 'sales', category: 'finance', schema: { fields: [field('unitId'), field('customerId')] } },
    { id: 'tbl-items', name: 'Sale Items', internalName: 'saleItems', category: 'finance', schema: { fields: ['productId', 'serviceId', 'packageId'].map(field) } },
] as unknown as IDynamicTable[];

function Host() {
    const [open, setOpen] = React.useState(false);
    const close = React.useCallback(() => setOpen(false), []);
    return (<><button onClick={() => setOpen(true)}>abrir</button><SalesView tables={tables} isCreateOpen={open} onCloseCreate={close} isFilterOpenOverride /></>);
}

const CUSTOMER = 'Cliente da venda';
const sale = (status: string): Row => ({ id: 'sale-1', data: { date: '2026-12-23', simpleCustomer: true, simpleCustomerName: CUSTOMER, status, totalAmount: 300, paymentStatus: 'Pending' } });
const lost = () => new Error('Falha de conexão');
const refused = (status: number, message: string) => Object.assign(new Error(message), { status });
const searches = (id: string) => vi.mocked(DynamicTableService.getTableData).mock.calls.filter(([t]) => t === id).length;
const close = () => screen.getByRole('button', { name: 'Fechar' }) as HTMLButtonElement;
const finalize = () => fireEvent.click(screen.getByRole('button', { name: /Finalizar Venda/i }));

async function fillForm() {
    render(<Host />);
    await screen.findByText('Nenhuma venda encontrada.');
    fireEvent.click(screen.getByText('abrir'));
    fireEvent.click(screen.getByRole('button', { name: /pacote/i }));
    fireEvent.change(screen.getByTestId('rel-unitId'), { target: { value: 'u1' } });
    fireEvent.change(screen.getByTestId('rel-customerId'), { target: { value: 'c1' } });
    fireEvent.click(screen.getByText('Próximo'));
    fireEvent.click(screen.getByText('add-item'));
    fireEvent.click(screen.getByText('pick-package'));
    if (db.validityDays) fireEvent.click(await screen.findByLabelText(/Li este texto ao cliente/));
}

beforeEach(() => { db.sales = []; db.validityDays = null; vi.clearAllMocks(); });
afterEach(cleanup);

const DRAFT_409 = 'Esta venda já foi gravada como rascunho, com os dados da primeira tentativa. Confira e finalize pela lista de vendas, sem criar outra.';
const DONE_409 = 'Esta venda já foi gravada com os dados da primeira tentativa. Confira na lista de vendas antes de criar outra.';

/** Cada mensagem que manda olhar a lista: o que o servidor faz e o estado em que a venda ficou de verdade. */
const cases: Array<[string, RegExp, string, () => Promise<void>]> = [
    ['criação sem confirmação', /Não deu para confirmar se a venda foi gravada.*espere alguns segundos e atualize a lista de vendas/, 'finalized', async () => {
        vi.mocked(salesService.createSale).mockImplementation(async () => { db.sales = [sale('Finalized')]; throw lost(); });
        finalize();
    }],
    ['409, gravada como rascunho', /já foi gravada como rascunho, com os dados/, 'draft', async () => {
        vi.mocked(salesService.createSale).mockImplementation(async () => { db.sales = [sale('Draft')]; throw refused(409, DRAFT_409); });
        finalize();
    }],
    ['409, já finalizada', /já foi gravada com os dados da primeira tentativa/, 'finalized', async () => {
        vi.mocked(salesService.createSale).mockImplementation(async () => { db.sales = [sale('Finalized')]; throw refused(409, DONE_409); });
        finalize();
    }],
    ['aceite, finalização recusada', /gravada como rascunho e NÃO foi finalizada/, 'draft', async () => {
        vi.mocked(FinanceService.updateSale).mockRejectedValue(refused(400, 'Sem estoque'));
        finalize();
    }],
    ['aceite, finalização sem confirmação', /não deu para confirmar se foi finalizada/, 'finalized', async () => {
        vi.mocked(FinanceService.updateSale).mockImplementation(async () => { db.sales = [sale('Finalized')]; throw lost(); });
        finalize();
    }],
    ['aceite, repetição recusada depois disso', /pode ter sido finalizada na tentativa anterior/, 'finalized', async () => {
        vi.mocked(FinanceService.updateSale)
            .mockImplementationOnce(async () => { db.sales = [sale('Finalized')]; throw lost(); })
            .mockRejectedValue(refused(400, 'Finalized sales cannot be edited.'));
        finalize();
        await screen.findByText(/não deu para confirmar se foi finalizada/);
        finalize();
    }],
];

describe('SalesView: a lista que a mensagem manda conferir está atualizada (#1802, A1)', () => {
    it.each(cases)('%s: fechar busca de novo e mostra a venda, mesmo com filtro que a esconderia', async (name, message, status, act_) => {
        if (name.startsWith('aceite')) {
            db.validityDays = 30;
            vi.mocked(salesService.createSale).mockImplementation(async () => { db.sales = [sale('Draft')]; return { id: 'sale-1', data: {} } as never; });
        }
        await fillForm();
        const statusFilter = screen.getAllByRole('combobox').find((s) => s.querySelector('option[value="Cancelled"]'))!;
        fireEvent.change(statusFilter, { target: { value: 'Cancelled' } });
        await act_();
        await screen.findByText(message);
        expect(screen.queryByText(CUSTOMER)).toBeNull();
        const before = [searches('tbl-sales'), searches('tbl-items')];
        fireEvent.click(close());
        expect(screen.getByText('Carregando...')).toBeTruthy(); // enquanto busca, nada de lista velha
        const row = (await screen.findByText(CUSTOMER)).closest('tr')!;
        expect(row.textContent!.toLowerCase()).toContain(status);
        expect([searches('tbl-sales'), searches('tbl-items')]).toEqual(before.map((n) => n + 1));
    });

    it('a busca ao fechar falha: avisa que a lista não está atualizada, sem dizer "nenhuma venda", e tentar de novo mostra a venda', async () => {
        await fillForm();
        vi.mocked(salesService.createSale).mockImplementation(async () => { db.sales = [sale('Finalized')]; throw lost(); });
        finalize();
        await screen.findByText(/Não deu para confirmar se a venda foi gravada/);
        vi.mocked(DynamicTableService.getTableData).mockRejectedValueOnce(lost()).mockRejectedValueOnce(lost());
        fireEvent.click(close());
        expect((await screen.findByRole('alert')).textContent).toMatch(/Não deu para atualizar a lista.*Atualize antes de criar outra/);
        expect(screen.queryByText('Nenhuma venda encontrada.')).toBeNull();
        fireEvent.click(screen.getByText('Tentar novamente'));
        await screen.findByText(CUSTOMER);
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('com a gravação em voo a janela não fecha; criada a venda, a lista é buscada uma vez', async () => {
        await fillForm();
        let done!: () => void;
        vi.mocked(salesService.createSale).mockImplementation(() => new Promise((resolve) => {
            done = () => { db.sales = [sale('Finalized')]; resolve({ id: 'sale-1', data: {} } as never); };
        }));
        const before = searches('tbl-sales');
        finalize();
        await waitFor(() => expect(close().disabled).toBe(true));
        expect((screen.getByRole('button', { name: 'Cancelar' }) as HTMLButtonElement).disabled).toBe(true);
        await act(async () => done());
        await screen.findByText(CUSTOMER);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(searches('tbl-sales')).toBe(before + 1);
    });
});
