import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePeopleLogic } from '../usePeopleLogic';
import type { PersonRecord } from '../usePeopleData';

const person = (id: string, tableId: string, name: string, isActive = true, extra: Record<string, unknown> = {}) =>
  ({ id, tableId, tableName: tableId === 't-cli' ? 'Clientes' : 'Equipe', name, isActive, data: { name, ...extra } }) as unknown as PersonRecord;

const people = [
  person('c1', 't-cli', 'Bruna', true, { note: 'vip' }),
  person('c2', 't-cli', 'Ana', false),
  person('e1', 't-emp', 'Carlos'),
];
const peopleTables = [{ id: 't-cli' }, { id: 't-emp' }];
const ids = (rows: PersonRecord[]) => rows.map(r => r.id);

beforeEach(() => localStorage.clear());

describe('usePeopleLogic', () => {
  it('começa na primeira aba, mesmo quando as tabelas chegam depois', () => {
    const view = renderHook(({ tables }) => usePeopleLogic({ people, peopleTables: tables }), {
      initialProps: { tables: [] as { id: string }[] },
    });
    expect(view.result.current.activeTabId).toBe('');
    view.rerender({ tables: peopleTables });
    expect(view.result.current.activeTabId).toBe('t-cli');
    expect(ids(view.result.current.filteredPeople)).toEqual(['c1', 'c2']);
  });

  it('filtra por status e busca (respeitando searchable), com totais da aba', () => {
    const schemaByTableId = { 't-cli': { fields: [{ name: 'name' }, { name: 'note', searchable: false }] } };
    const { result } = renderHook(() => usePeopleLogic({ people, peopleTables, schemaByTableId }));
    expect(result.current.tabStats).toEqual({ total: 2, active: 1, inactive: 1, byTable: { Clientes: 2, Equipe: 1 } });
    act(() => result.current.setStatusFilter('inactive'));
    expect(ids(result.current.filteredPeople)).toEqual(['c2']);
    act(() => result.current.setStatusFilter('active'));
    expect(ids(result.current.filteredPeople)).toEqual(['c1']);
    act(() => result.current.setStatusFilter(''));
    act(() => result.current.setQuery('vip'));
    expect(result.current.filteredPeople).toEqual([]);
    act(() => result.current.setQuery('ana'));
    expect(ids(result.current.filteredPeople)).toEqual(['c2']);
  });

  it('ordena pelo campo pedido e a troca de aba volta à página 1 e limpa a busca', () => {
    const { result } = renderHook(() => usePeopleLogic({ people, peopleTables }));
    act(() => result.current.setSortConfig({ field: 'name', direction: 'asc' } as never));
    expect(ids(result.current.filteredPeople)).toEqual(['c2', 'c1']);
    act(() => result.current.setQuery('bru'));
    act(() => result.current.setCurrentPage(3));
    act(() => result.current.handleTabChange('t-emp'));
    expect(result.current.currentPage).toBe(1);
    expect(result.current.query).toBe('');
    expect(ids(result.current.filteredPeople)).toEqual(['e1']);
  });

  it('lembra o modo de visualização', () => {
    const first = renderHook(() => usePeopleLogic({ people, peopleTables }));
    expect(first.result.current.viewMode).toBe('grid');
    act(() => first.result.current.setViewMode('list'));
    first.unmount();
    const second = renderHook(() => usePeopleLogic({ people, peopleTables }));
    expect(second.result.current.viewMode).toBe('list');
  });

  it('inativar pelo cartão usa a aba atual; falha mantém a confirmação aberta com o erro', async () => {
    const onDeletePerson = vi.fn().mockRejectedValueOnce(new Error('registro em uso')).mockResolvedValue(undefined);
    const { result } = renderHook(() => usePeopleLogic({ people, peopleTables, onDeletePerson }));
    act(() => result.current.handleCardDeleteClick(people[0]));
    await act(() => result.current.confirmCardDelete());
    expect(onDeletePerson).toHaveBeenCalledWith('t-cli', 'c1');
    expect(result.current.cardDeleteError).toBe('registro em uso');
    expect(result.current.cardPersonToDelete).toBe(people[0]);
    expect(result.current.isCardDeleting).toBe(false);
    await act(() => result.current.confirmCardDelete());
    expect(result.current.cardPersonToDelete).toBeNull();
    expect(result.current.cardDeleteError).toBeNull();
  });
});
