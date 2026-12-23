import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useLeadActivities } from '../useLeadActivities';

const mocks = vi.hoisted(() => ({ getTables: vi.fn(), fetchAllRows: vi.fn() }));
vi.mock('../../../../lib/services/dynamic-table.service', () => ({ DynamicTableService: { getTables: mocks.getTables } }));
vi.mock('../../lib/crmFetch', () => ({ fetchAllRows: mocks.fetchAllRows }));

const row = (id: string, leadId: string, type: string, createdAt: string) => ({ id, createdAt, data: { leadId, type } });

beforeEach(() => {
  mocks.getTables.mockReset().mockResolvedValue({ data: [{ id: 't0', internalName: 'outra' }, { id: 't1', internalName: 'leadActivities' }] });
  mocks.fetchAllRows.mockReset().mockResolvedValue([
    row('velha', 'L1', 'note', '2026-01-01'),
    row('alheia', 'L2', 'note', '2026-03-01'),
    row('nova', 'L1', 'call', '2026-02-01'),
  ]);
});

const mount = async (type?: string) => {
  const view = renderHook(() => useLeadActivities('L1', type));
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
};

describe('useLeadActivities', () => {
  it('acha a tabela pelo nome interno e traz só o lead pedido, mais nova primeiro', async () => {
    const { result } = await mount();
    expect(mocks.fetchAllRows).toHaveBeenCalledWith('t1');
    expect(result.current.activitiesTableId).toBe('t1');
    expect(result.current.activities.map(a => a.id)).toEqual(['nova', 'velha']);
  });

  it('com tipo, filtra o tipo', async () => {
    const { result } = await mount('note');
    expect(result.current.activities.map(a => a.id)).toEqual(['velha']);
  });

  it('sem a tabela instalada, fica vazio e sem erro', async () => {
    mocks.getTables.mockResolvedValue({ data: [] });
    const { result } = await mount();
    expect(result.current).toMatchObject({ activities: [], activitiesTableId: null, error: null });
    expect(mocks.fetchAllRows).not.toHaveBeenCalled();
  });

  it('guarda a mensagem do erro e a recarga limpa e busca de novo', async () => {
    mocks.fetchAllRows.mockRejectedValueOnce(new Error('caiu'));
    const { result } = await mount();
    expect(result.current.error).toBe('caiu');
    await act(() => result.current.reload());
    expect(result.current.error).toBeNull();
    expect(result.current.activities).toHaveLength(2);
  });
});
