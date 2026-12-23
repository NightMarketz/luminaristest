import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { usePeopleData } from '../usePeopleData';
import type { IDynamicTable } from '../../../../components/shared/dynamic-tables.client';
import { DynamicTableService } from '../../../../../../lib/services/dynamic-table.service';

vi.mock('../../../../../../lib/services/dynamic-table.service', () => ({
  DynamicTableService: { getTableData: vi.fn(), deleteRecord: vi.fn(), createRecord: vi.fn() },
}));

const table = (id: string) => ({ id, name: id, category: 'people', schema: { fields: [] } }) as unknown as IDynamicTable;
const reply = (name: string) => ({ success: true, data: [{ id: name, data: { name } }] }) as never;
const names = (rows: { name: string }[]) => rows.map((r) => r.name);
const getTableData = vi.mocked(DynamicTableService.getTableData);

beforeEach(() => vi.resetAllMocks());

describe('usePeopleData', () => {
  it('carrega, mantém o dado antigo enquanto recarrega e limpa o erro na nova busca', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    getTableData.mockRejectedValueOnce(new Error('x'));
    const tables = [table('a')];
    const { result } = renderHook(() => usePeopleData(tables));
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe('Error loading people data');

    getTableData.mockResolvedValue(reply('Ana'));
    act(() => result.current.refetch());
    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBeNull();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(names(result.current.people)).toEqual(['Ana']);

    act(() => result.current.refetch());
    expect(result.current.isLoading).toBe(true);
    expect(names(result.current.people)).toEqual(['Ana']);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
  });

  it('resposta da lista de tabelas anterior não sobrescreve a atual; lista vazia zera', async () => {
    let late: (v: never) => void = () => {};
    getTableData.mockImplementationOnce(() => new Promise((r) => { late = r; }));
    getTableData.mockResolvedValue(reply('Bia'));
    const first = [table('a')];
    const second = [table('b')];
    const none: IDynamicTable[] = [];
    const view = renderHook(({ t }) => usePeopleData(t), { initialProps: { t: first } });
    view.rerender({ t: second });
    await waitFor(() => expect(names(view.result.current.people)).toEqual(['Bia']));
    await act(async () => late(reply('Velha')));
    expect(names(view.result.current.people)).toEqual(['Bia']);

    view.rerender({ t: none });
    expect(view.result.current.people).toEqual([]);
    expect(view.result.current.isLoading).toBe(false);
  });
});
