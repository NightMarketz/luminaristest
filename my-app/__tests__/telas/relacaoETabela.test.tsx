import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor, renderHook, act } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (_k: string, d?: string) => d ?? _k, i18n: { language: 'pt' } }) }));
const svc = vi.hoisted(() => ({ getTableData: vi.fn(), getTableById: vi.fn() }));
vi.mock('../../lib/services/dynamic-table.service', () => ({ DynamicTableService: svc }));
const rows = vi.hoisted(() => ({ fetchAllRows: vi.fn() }));
vi.mock('../../lib/dynamicTableFetch', () => rows);

import RelationSelector from '../../features/dashboard/components/forms/RelationSelector';
import { useTableData } from '../../features/dashboard/components/shared/dynamic-tables.client';

describe('RelationSelector', () => {
  beforeEach(() => svc.getTableData.mockReset());

  it('carrega as opções da tabela alvo e recarrega ao trocar de alvo', async () => {
    svc.getTableData.mockImplementation(async (k: string) => ({ data: [{ id: k + '1', data: { name: 'Item ' + k } }] }));
    const { rerender } = render(<RelationSelector name="r" value="" onChange={() => {}} targetTable="a" />);
    await waitFor(() => expect(svc.getTableData).toHaveBeenCalledWith('a'));
    rerender(<RelationSelector name="r" value="" onChange={() => {}} targetTable="b" />);
    await waitFor(() => expect(svc.getTableData).toHaveBeenCalledWith('b'));
    expect(svc.getTableData).toHaveBeenCalledTimes(2);
  });
});

describe('useTableData', () => {
  beforeEach(() => { svc.getTableById.mockReset(); rows.fetchAllRows.mockReset(); });

  it('carrega tabela e linhas; loading acaba; refetch recarrega', async () => {
    svc.getTableById.mockResolvedValue({ data: { id: 't', name: 'T', schema: null } });
    rows.fetchAllRows.mockResolvedValue([{ id: 'r1', data: {} }]);
    const { result } = renderHook(() => useTableData('t'));
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.table?.id).toBe('t');
    expect(result.current.records).toHaveLength(1);
    await act(async () => { await result.current.refetch(); });
    expect(svc.getTableById).toHaveBeenCalledTimes(2);
  });

  it('erro da busca vai para error', async () => {
    svc.getTableById.mockImplementation(async () => { throw new Error("nao achou"); });
    const { result } = renderHook(() => useTableData('t'));
    await waitFor(() => expect(result.current.error).toBe('nao achou'));
    expect(result.current.isLoading).toBe(false);
  });

  it('id vazio não busca e termina sem carregar', async () => {
    const { result } = renderHook(() => useTableData(''));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(svc.getTableById).not.toHaveBeenCalled();
    expect(result.current.table).toBeNull();
  });

  it('trocar de tabela volta a carregar e traz a nova', async () => {
    svc.getTableById.mockImplementation(async (id: string) => ({ data: { id, name: id, schema: null } }));
    rows.fetchAllRows.mockResolvedValue([]);
    const { result, rerender } = renderHook(({ id }) => useTableData(id), { initialProps: { id: 'a' } });
    await waitFor(() => expect(result.current.table?.id).toBe('a'));
    rerender({ id: 'b' });
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.table?.id).toBe('b'));
    expect(result.current.isLoading).toBe(false);
  });
});
