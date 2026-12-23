import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePlanningData } from '../usePlanningData';

const mocks = vi.hoisted(() => ({
  records: [] as unknown[],
  tableData: null as unknown,
  refetch: vi.fn(),
  deleteRecord: vi.fn(),
}));

vi.mock('@/features/dashboard/components/shared/dynamic-tables.client', () => ({
  useTableData: () => ({ table: mocks.tableData, records: mocks.records, isLoading: false, error: null, refetch: mocks.refetch }),
  isTableSchema: (s: unknown) => Array.isArray((s as { fields?: unknown })?.fields),
}));
vi.mock('@/features/dashboard/shared/hooks/useTableRelationLookups', () => {
  const relationLookups = { serviceId: new Map([['s1', 'Corte']]), customerId: new Map([['c1', 'Ana']]) };
  return { useTableRelationLookups: () => ({ relationLookups, isLoadingRelations: false }) };
});
vi.mock('@/lib/services/dynamic-table.service', () => ({
  DynamicTableService: { deleteRecord: mocks.deleteRecord },
}));

const schema = (...names: string[]) => ({ schema: { fields: names.map(name => ({ name })) } });
const rec = (id: string, data: Record<string, unknown>) => ({ id, data });
const run = () => renderHook(() => usePlanningData([{ id: 't1' } as never], 't1')).result;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.tableData = schema('startAt', 'endAt');
  mocks.records = [];
});

describe('usePlanningData', () => {
  it('conta por status, com sem status valendo como agendado', () => {
    mocks.records = ['Completed', 'No-Show', 'Cancelled', 'Scheduled', '', 'Outro'].map((status, i) => rec(`r${i}`, { status }));
    expect(run().current.eventCounts).toEqual({ scheduled: 2, completed: 1, noShow: 1, cancelled: 1 });
  });

  it('monta o evento com horário, título por serviço e cliente e cor do status; sem início fica fora', () => {
    mocks.records = [
      rec('a', { startAt: '2026-05-10T14:00:00Z', endAt: '2026-05-10T15:00:00Z', serviceId: 's1', customerId: 'c1', status: 'Completed' }),
      rec('b', { startAt: '2026-05-11T14:00:00Z', simpleCustomer: true, simpleCustomerName: 'Balcão', name: 'Visita' }),
      rec('c', { startAt: '2026-05-12T14:00:00Z' }),
      rec('d', { name: 'sem data' }),
    ];
    const events = run().current.events;
    expect(events.map(e => e.id)).toEqual(['a', 'b', 'c']);
    expect(events[0]).toMatchObject({
      title: 'Corte — Ana', start: '2026-05-10T14:00:00.000Z', end: '2026-05-10T15:00:00.000Z', allDay: false, backgroundColor: '#10b981',
    });
    expect(events[1]).toMatchObject({ title: 'Visita — Balcão', backgroundColor: '#3b82f6' });
    expect(events[2].title).toBe('(Sem título)');
  });

  it('tabela só com data vira evento de dia inteiro no mesmo dia (sem pular por fuso)', () => {
    mocks.tableData = schema('date');
    mocks.records = [rec('a', { date: '2026-05-10T00:00:00.000Z', name: 'Folga' })];
    expect(run().current.events[0]).toMatchObject({ start: '2026-05-10T00:00:00', allDay: true });
  });

  it('excluir apaga na tabela ativa e recarrega', async () => {
    const result = run();
    await act(() => result.current.deleteRecord({ id: 'a' }));
    expect(mocks.deleteRecord).toHaveBeenCalledWith('t1', 'a');
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });
});
