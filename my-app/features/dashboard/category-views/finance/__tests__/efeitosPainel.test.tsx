import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, renderHook, waitFor, act } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const mocks = vi.hoisted(() => ({
  t: (_k: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : _k),
  formatCurrency: (v: number) => `moeda:${v}`,
  getBySale: vi.fn(),
  getNotice: vi.fn(),
  listBalances: vi.fn(),
  drill: vi.fn(),
  custom: vi.fn(),
  chart: vi.fn(),
}));

vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: mocks.t, i18n: { language: 'pt-BR' } }),
}));
vi.mock('@/lib/context/CurrencyContext', () => ({ useFormatCurrency: () => mocks.formatCurrency }));
vi.mock('@/lib/services/packageAcceptances.service', async (orig) => ({
  ...(await orig<object>()),
  packageAcceptancesService: { getBySale: mocks.getBySale, getNotice: mocks.getNotice, create: vi.fn(), downloadReceipt: vi.fn() },
}));
vi.mock('@/lib/services/packageBalances.service', () => ({
  packageBalancesService: { listBalances: mocks.listBalances },
}));
vi.mock('../services/FinanceService', () => ({
  FinanceService: { getDrillDownData: mocks.drill, getCustomData: mocks.custom, fetchChartData: mocks.chart },
}));
vi.mock('@/features/dashboard/shared/components/CustomizeColumnsPanel', () => ({
  CustomizeColumnsPanel: () => <div data-testid="customize-columns" />,
}));

import { ExpensesTable } from '../components/expenses/ExpensesTable';
import { PackageSaleValidity } from '../components/sales/PackageSaleValidity';
import { SaleReasonModal, SalePaymentModal } from '../components/sales/SaleActionModals';
import { CurrencyInput, PaymentTermChips } from '../components/sales/create/inputs';
import { useDrillDownData } from '../hooks/analytics/useDrillDownData';
import { useWidgetAnalyticsData } from '../hooks/analytics/useWidgetAnalyticsData';
import type { SaleRecord } from '../types/sales.types';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.body.innerHTML = ''; });

describe('ExpensesTable: portal do painel de colunas', () => {
  it('monta o painel no alvo #finance-actions-portal', () => {
    const target = document.createElement('div');
    target.id = 'finance-actions-portal';
    document.body.appendChild(target);
    render(<ExpensesTable records={[]} tableData={null} onSelectRecord={() => {}} />);
    expect(target.querySelector('[data-testid="customize-columns"]')).not.toBeNull();
  });
});

describe('PackageSaleValidity: carga, erro e troca de venda', () => {
  const props = { unitId: 'u1', saleId: 's1', packageId: 'p1', saleDate: '2026-01-10', customerId: 'c1', isFinalized: true };
  const acceptance = (textShown: string) => ({ textShown, expiresOn: '2026-06-01', acceptedByLabel: 'ana', acceptedAt: '2026-01-10T12:00:00Z', textVersion: 'v1' });

  it('carregando → aceite e saldo; na troca de venda volta a carregando e o saldo some; erro mostra mensagem', async () => {
    const first = deferred<unknown>();
    mocks.getBySale.mockReturnValueOnce(first.promise);
    mocks.listBalances.mockResolvedValueOnce([{ packageId: 'p1', expiresOn: '2026-09-01' }]);
    const view = render(<PackageSaleValidity {...props} />);
    screen.getByText('Carregando a validade do pacote…');
    await act(async () => first.resolve(acceptance('texto A')));
    screen.getByText('texto A');
    screen.getByText(/junta compras anteriores/);

    const second = deferred<unknown>();
    mocks.getBySale.mockReturnValueOnce(second.promise);
    mocks.listBalances.mockRejectedValueOnce(new Error('x'));
    view.rerender(<PackageSaleValidity {...props} saleId="s2" unitId="u2" />);
    screen.getByText('Carregando a validade do pacote…');
    expect(screen.queryByText('texto A')).toBeNull();
    expect(screen.queryByText(/junta compras anteriores/)).toBeNull();
    await act(async () => second.reject(new Error('x')));
    screen.getByText('Não foi possível carregar o aceite desta venda.');
    expect(mocks.listBalances).toHaveBeenCalledTimes(2);
  });
});

describe('SaleActionModals: reabertura', () => {
  it('SaleReasonModal limpa o motivo ao fechar', () => {
    const p = { kind: 'cancel' as const, onClose: () => {}, onConfirm: async () => {} };
    const view = render(<SaleReasonModal {...p} isOpen />);
    fireEvent.change(document.querySelector('textarea')!, { target: { value: 'motivo' } });
    view.rerender(<SaleReasonModal {...p} isOpen={false} />);
    view.rerender(<SaleReasonModal {...p} isOpen />);
    expect(document.querySelector('textarea')!.value).toBe('');
  });

  it('SalePaymentModal limpa a forma de pagamento ao fechar e busca o saldo de novo', async () => {
    mocks.listBalances.mockResolvedValue([]);
    const sale = { id: 's1', unitId: 'u1', customerId: 'c1', totalAmount: 10 } as unknown as SaleRecord;
    const p = { sale, onClose: () => {}, onConfirm: async () => {} };
    const view = render(<SalePaymentModal {...p} isOpen />);
    await act(async () => {});
    const select = () => document.querySelector('select')!;
    const option = select().options[1].value;
    fireEvent.change(select(), { target: { value: option } });
    expect(select().value).toBe(option);
    view.rerender(<SalePaymentModal {...p} isOpen={false} />);
    view.rerender(<SalePaymentModal {...p} isOpen />);
    await act(async () => {});
    expect(select().value).toBe('');
    expect(mocks.listBalances).toHaveBeenCalledTimes(2);
  });
});

describe('inputs da Nova Venda', () => {
  it('CurrencyInput mantém o rascunho e reformata quando o valor muda', () => {
    const view = render(<CurrencyInput value={5} onChange={() => {}} />);
    const input = document.querySelector('input')!;
    fireEvent.change(input, { target: { value: '12' } });
    view.rerender(<CurrencyInput value={5} onChange={() => {}} />);
    expect(input.value).toBe('12');
    view.rerender(<CurrencyInput value={7} onChange={() => {}} />);
    expect(input.value).toBe('moeda:7');
  });

  it('PaymentTermChips recolhe o "Outro" quando o valor volta a um preset', () => {
    const view = render(<PaymentTermChips value={45} onChange={() => {}} />);
    expect(document.querySelector('input')).not.toBeNull();
    view.rerender(<PaymentTermChips value={0} onChange={() => {}} />);
    expect(document.querySelector('input')).toBeNull();
    fireEvent.click(screen.getByText('Outro'));
    view.rerender(<PaymentTermChips value={0} onChange={() => {}} />);
    expect(document.activeElement).toBe(document.querySelector('input'));
  });
});

describe('useDrillDownData', () => {
  const ok = (id: string) => ({ success: true, data: [{ id }], schema: { id: 't' }, pagination: { page: 1 } });

  it('mantém o dado antigo na troca e no erro; limpa ao ficar sem registros; descarta resposta velha', async () => {
    mocks.drill.mockResolvedValueOnce(ok('a'));
    const view = renderHook(({ ids, page }: { ids?: string[]; page: number }) => useDrillDownData('t', ids, undefined, page), {
      initialProps: { ids: ['1'] as string[] | undefined, page: 1 },
    });
    expect(view.result.current.loading).toBe(true);
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    expect(view.result.current.data[0].id).toBe('a');

    const slow = deferred<unknown>();
    mocks.drill.mockReturnValueOnce(slow.promise);
    view.rerender({ ids: ['1'], page: 2 });
    expect(view.result.current.loading).toBe(true);
    expect(view.result.current.data[0].id).toBe('a');

    mocks.drill.mockRejectedValueOnce(new Error('falhou'));
    view.rerender({ ids: ['1'], page: 3 });
    await waitFor(() => expect(view.result.current.error).toBe('falhou'));
    await act(async () => slow.resolve(ok('velho')));
    expect(view.result.current.data[0].id).toBe('a');

    view.rerender({ ids: undefined, page: 3 });
    expect(view.result.current.data).toEqual([]);
    expect(view.result.current.schema).toBeNull();
    expect(view.result.current.loading).toBe(false);

    const next = deferred<unknown>();
    mocks.drill.mockReturnValueOnce(next.promise);
    view.rerender({ ids: ['2'], page: 1 });
    expect(view.result.current.data).toEqual([]);
    expect(view.result.current.error).toBeNull();
    expect(view.result.current.loading).toBe(true);
    await act(async () => next.resolve({ success: false, error: 'nao' }));
    expect(view.result.current.error).toBe('nao');
  });
});

describe('useWidgetAnalyticsData', () => {
  it('carrega presets e gráfico; erro do gráfico zera os dados; sem chartKey os dados somem', async () => {
    mocks.custom.mockResolvedValue({ data: [{ key: 'g' }] });
    mocks.chart.mockResolvedValueOnce({ data: [{ name: 'a', value: 1 }] });
    const view = renderHook(({ chartKey }: { chartKey?: string }) => useWidgetAnalyticsData({ chartKey }), {
      initialProps: { chartKey: 'k1' as string | undefined },
    });
    expect(view.result.current.loadingPresets).toBe(true);
    expect(view.result.current.loadingData).toBe(true);
    await waitFor(() => expect(view.result.current.loadingData).toBe(false));
    expect(view.result.current.loadingPresets).toBe(false);
    expect(view.result.current.presetGroups).toHaveLength(1);
    expect(view.result.current.chartData?.data).toHaveLength(1);

    mocks.chart.mockRejectedValueOnce(new Error('falhou'));
    view.rerender({ chartKey: 'k2' });
    await waitFor(() => expect(view.result.current.error).toBe('falhou'));
    expect(view.result.current.chartData).toEqual({ chart: null, data: [] });

    view.rerender({ chartKey: undefined });
    expect(view.result.current.chartData).toBeNull();
    expect(view.result.current.loadingData).toBe(false);
  });
});

describe('useWidgetAnalyticsData: resposta velha', () => {
  it('erro atrasado do gráfico anterior não sobrescreve o atual nem desliga o carregando', async () => {
    mocks.custom.mockResolvedValue({ data: [] });
    const old = deferred<unknown>();
    const now = deferred<unknown>();
    mocks.chart.mockReturnValueOnce(old.promise).mockReturnValueOnce(now.promise);
    const view = renderHook(({ chartKey }) => useWidgetAnalyticsData({ chartKey }), { initialProps: { chartKey: 'k1' } });
    view.rerender({ chartKey: 'k2' });
    await act(async () => old.reject(new Error('velho')));
    expect(view.result.current.error).toBeNull();
    expect(view.result.current.loadingData).toBe(true);
    await act(async () => now.resolve({ data: [{ name: 'b', value: 2 }] }));
    expect(view.result.current.chartData?.data).toHaveLength(1);
    expect(view.result.current.loadingData).toBe(false);
  });
});
