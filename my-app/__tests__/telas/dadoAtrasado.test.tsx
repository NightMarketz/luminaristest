import React from 'react';
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DepreciationRatesSection } from '../../features/accounting/components/DepreciationRatesSection';
import { useAccountingData } from '../../features/accounting/hooks/useAccountingData';
import { useTableData } from '../../features/dashboard/components/shared/dynamic-tables.client';
import type { IDynamicTable } from '../../features/dashboard/components/shared/dynamic-tables.client';
import { useDrillDownData } from '../../features/dashboard/category-views/finance/hooks/analytics/useDrillDownData';
import { useKanbanData } from '../../features/dashboard/category-views/kanban/hooks/useKanbanData';
import { FinanceService } from '../../features/dashboard/category-views/finance/services/FinanceService';
import { accountingService } from '../../lib/services/accounting.service';
import { DynamicTableService } from '../../lib/services/dynamic-table.service';
import { fixedAssetsService } from '../../lib/services/fixedAssets.service';

(globalThis as unknown as { React: typeof React }).React = React;

/**
 * Resposta atrasada: o recorte atual responde primeiro, o anterior depois. A tela tem de ficar com o atual.
 */
function hold<K extends string>() {
  const calls = new Map<K, ((v: unknown) => void)[]>();
  return {
    call: (key: K) => new Promise<never>((resolve) => {
      calls.set(key, [...(calls.get(key) ?? []), resolve as (v: unknown) => void]);
    }),
    asked: (key: K) => waitFor(() => expect(calls.get(key)?.length ?? 0).toBeGreaterThan(0)),
    answer: (key: K, value: unknown) => act(async () => { calls.get(key)?.forEach((r) => r(value)); }),
  };
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('resposta atrasada não sobrescreve a atual', () => {
  it('balancete: troca de unidade', async () => {
    vi.spyOn(DynamicTableService, 'getTables').mockResolvedValue({ data: [] } as never);
    const held = hold<string>();
    vi.spyOn(accountingService, 'getTrialBalance').mockImplementation(({ unitId }) => held.call(unitId));
    const { result } = renderHook(() => useAccountingData());
    await waitFor(() => expect(result.current.loadingUnits).toBe(false));
    act(() => result.current.setUnitId('A'));
    await held.asked('A');
    act(() => result.current.setUnitId('B'));
    await held.asked('B');
    await held.answer('B', { marca: 'B' });
    await held.answer('A', { marca: 'A' });
    expect(result.current.report).toEqual({ marca: 'B' });
    expect(result.current.loadingReport).toBe(false);
  });

  it('taxas de depreciação: troca de unidade', async () => {
    const held = hold<string>();
    vi.spyOn(fixedAssetsService, 'listRates').mockImplementation((unitId) => held.call(unitId));
    const rate = (description: string) => [{
      id: description, unitId: 'u', ncm: null, description, lifeYears: 10, annualRateBp: 1000,
      source: 'CUSTOM', sourceUrl: null, justification: null, hiddenAt: null,
    }];
    const view = render(<DepreciationRatesSection unitId="A" />);
    await held.asked('A');
    view.rerender(<DepreciationRatesSection unitId="B" />);
    await held.asked('B');
    await held.answer('B', rate('taxa da B'));
    await held.answer('A', rate('taxa da A'));
    expect(screen.queryByText('taxa da A')).toBeNull();
    expect(screen.getByText('taxa da B')).toBeTruthy();
  });

  it('detalhamento: troca de página', async () => {
    const held = hold<string>();
    vi.spyOn(FinanceService, 'getDrillDownData').mockImplementation(
      (query) => held.call(String(new URLSearchParams(query).get('page'))),
    );
    const body = (id: string) => ({ success: true, data: [{ id }] });
    const ids = ['1'];
    const { result, rerender } = renderHook(({ page }) => useDrillDownData('t', ids, undefined, page), {
      initialProps: { page: 1 },
    });
    await held.asked('1');
    rerender({ page: 2 });
    await held.asked('2');
    await held.answer('2', body('da-2'));
    await held.answer('1', body('da-1'));
    expect(result.current.data.map((d) => d.id)).toEqual(['da-2']);
  });

  it('quadro: troca das tabelas', async () => {
    const held = hold<string>();
    vi.spyOn(DynamicTableService, 'getTableById').mockResolvedValue({ success: true, data: {} } as never);
    vi.spyOn(DynamicTableService, 'getTableData').mockImplementation((id) => held.call(id));
    const tables = (id: string) => [{ id, name: 'tasks', internalName: 'tasks' }] as unknown as IDynamicTable[];
    const rows = (id: string) => ({ success: true, data: [{ id, data: { name: id } }] });
    const a = tables('A');
    const b = tables('B');
    const { result, rerender } = renderHook(({ list }) => useKanbanData(list), { initialProps: { list: a } });
    await held.asked('A');
    rerender({ list: b });
    await held.asked('B');
    await held.answer('B', rows('B'));
    await held.answer('A', rows('A'));
    expect(result.current.tasks.map((t) => t.id)).toEqual(['B']);
    expect(result.current.isLoading).toBe(false);
  });

  it('tabela dinâmica: troca de tabela', async () => {
    const held = hold<string>();
    vi.spyOn(DynamicTableService, 'getTableById').mockImplementation((id) => held.call(id));
    vi.spyOn(DynamicTableService, 'getTableData').mockImplementation(
      async (id) => ({ success: true, data: [{ id: `linha-${id}` }] }) as never,
    );
    const { result, rerender } = renderHook(({ id }) => useTableData(id), { initialProps: { id: 'A' } });
    await held.asked('A');
    rerender({ id: 'B' });
    await held.asked('B');
    await held.answer('B', { data: { id: 'B' } });
    await waitFor(() => expect(result.current.records.map((r) => r.id)).toEqual(['linha-B']));
    await held.answer('A', { data: { id: 'A' } });
    await act(async () => {});
    expect(result.current.table).toEqual({ id: 'B' });
    expect(result.current.records.map((r) => r.id)).toEqual(['linha-B']);
  });
});
