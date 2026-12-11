import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

vi.mock('../../../../lib/services/dynamic-table.service', () => ({ DynamicTableService: { getTables: vi.fn() } }));
vi.mock('../../lib/crmFetch', () => ({ fetchAllRows: vi.fn() }));

import { useCrmData } from '../useCrmData';
import { useCrmTable } from '../useCrmTable';
import { useLeadActivities } from '../useLeadActivities';
import { useLeadTasks } from '../useLeadTasks';
import { DynamicTableService } from '../../../../lib/services/dynamic-table.service';
import { fetchAllRows } from '../../lib/crmFetch';

const getTables = vi.mocked(DynamicTableService.getTables);
const fetchRows = vi.mocked(fetchAllRows);

type Rows = Awaited<ReturnType<typeof fetchAllRows>>;

/** Instala as tabelas por internalName (id = `t-<nome>`) e as linhas de cada uma. */
function tenant(rowsByTable: Record<string, unknown[]>) {
  const data = Object.keys(rowsByTable).map((name) => ({ id: `t-${name}`, internalName: name }));
  getTables.mockResolvedValue({ success: true, data } as unknown as Awaited<ReturnType<typeof DynamicTableService.getTables>>);
  fetchRows.mockImplementation(async (id: string) => (rowsByTable[id.slice(2)] ?? []) as Rows);
}
const row = (id: string, data: Record<string, unknown>, createdAt?: string) => ({ id, data, createdAt });

beforeEach(() => vi.resetAllMocks());

describe('useCrmData', () => {
  it('carrega as tabelas e deriva os KPIs; perdido não entra no valor do funil', async () => {
    tenant({
      leads: [
        row('1', { status: 'Won', latestProposalAmount: 100 }),
        row('2', { status: 'Lost', latestProposalAmount: 999 }),
        row('3', { latestProposalAmount: 50 }),
        row('4', { status: 'Disqualified', latestProposalAmount: 999 }),
      ],
      leadStages: [row('s', {})],
      leadPipelines: [row('p', {})],
    });
    const { result } = renderHook(() => useCrmData());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.kpis).toEqual({ totalLeads: 4, openLeads: 1, wonLeads: 1, lostLeads: 2, pipelineValue: 150, winRate: 33 });
    expect(result.current.leadsTableId).toBe('t-leads');
    expect(result.current.stages).toHaveLength(1);
    expect(result.current.pipelines).toHaveLength(1);
    expect(result.current.opportunitiesInstalled).toBe(false);
    expect(result.current.opportunities).toEqual([]);
  });

  it('falha ao listar tabelas vira erro', async () => {
    getTables.mockRejectedValue(new Error('caiu'));
    const { result } = renderHook(() => useCrmData());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('caiu');
  });
});

describe('useCrmTable', () => {
  it('resolve a tabela pelo internalName e devolve as linhas', async () => {
    tenant({ crmContacts: [row('c', {})] });
    const { result } = renderHook(() => useCrmTable('crmContacts'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.table?.id).toBe('t-crmContacts');
    expect(result.current.rows.map((r) => r.id)).toEqual(['c']);
  });

  it('tabela não instalada: sem linhas, sem erro e sem buscar', async () => {
    tenant({});
    const { result } = renderHook(() => useCrmTable('crmContacts'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ table: null, rows: [], error: null });
    expect(fetchRows).not.toHaveBeenCalled();
  });

  it('resposta da tabela antiga não sobrescreve a nova', async () => {
    tenant({ a: [], b: [] });
    let resolveA!: (rows: Rows) => void;
    fetchRows.mockImplementation((id: string) =>
      id === 't-a' ? new Promise<Rows>((r) => { resolveA = r; }) : Promise.resolve([row('b1', {})] as unknown as Rows),
    );
    const { result, rerender } = renderHook(({ name }) => useCrmTable(name), { initialProps: { name: 'a' } });
    await waitFor(() => expect(fetchRows).toHaveBeenCalledWith('t-a'));
    rerender({ name: 'b' });
    await waitFor(() => expect(result.current.rows.map((r) => r.id)).toEqual(['b1']));
    await act(async () => { resolveA([row('a1', {})] as unknown as Rows); });
    expect(result.current.rows.map((r) => r.id)).toEqual(['b1']);
  });
});

describe('useLeadActivities', () => {
  const activities = [
    row('old', { leadId: 'L1', type: 'note' }, '2026-01-01'),
    row('other', { leadId: 'L2', type: 'note' }, '2026-03-01'),
    row('new', { leadId: 'L1', type: 'call' }, '2026-02-01'),
  ];

  it('só as do lead, da mais nova para a mais antiga; `type` estreita', async () => {
    tenant({ leadActivities: activities });
    const { result, rerender } = renderHook(({ type }: { type?: string }) => useLeadActivities('L1', type), {
      initialProps: {} as { type?: string },
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.activities.map((r) => r.id)).toEqual(['new', 'old']);
    expect(result.current.activitiesTableId).toBe('t-leadActivities');
    rerender({ type: 'note' });
    expect(result.current.activities.map((r) => r.id)).toEqual(['old']);
  });

  it('tabela não instalada degrada para lista vazia', async () => {
    tenant({});
    const { result } = renderHook(() => useLeadActivities('L1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ activities: [], activitiesTableId: null, error: null });
  });
});

describe('useLeadTasks', () => {
  it('só as do lead, por data e depois por status', async () => {
    tenant({
      tasks: [
        row('done', { leadId: 'L1', date: '2026-01-02', status: 'Done' }),
        row('todo', { leadId: 'L1', date: '2026-01-02', status: 'To Do' }),
        row('first', { leadId: 'L1', date: '2026-01-01', status: 'Done' }),
        row('other', { leadId: 'L2', date: '2026-01-01', status: 'To Do' }),
      ],
    });
    const { result } = renderHook(() => useLeadTasks('L1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.tasks.map((r) => r.id)).toEqual(['first', 'todo', 'done']);
    expect(result.current.tasksTableId).toBe('t-tasks');
  });

  it('falha na busca das linhas vira erro', async () => {
    tenant({ tasks: [] });
    fetchRows.mockRejectedValue(new Error('caiu'));
    const { result } = renderHook(() => useLeadTasks('L1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('caiu');
  });
});
