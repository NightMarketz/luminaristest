import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, renderHook, act, fireEvent } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;
vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (_k: string, d?: unknown) => (typeof d === 'string' ? d : _k), i18n: { language: 'pt' } }),
}));
const svc = vi.hoisted(() => ({ getTables: vi.fn() }));
vi.mock('../../lib/services/dynamic-table.service', () => ({ DynamicTableService: svc }));
const fetchRows = vi.hoisted(() => ({ fetchAllRows: vi.fn() }));
vi.mock('../../features/crm/lib/crmFetch', () => fetchRows);
const crm = vi.hoisted(() => ({ CrmService: { listAttachments: vi.fn(), getAnalytics: vi.fn() } }));
vi.mock('../../lib/services/crm.service', () => crm);

import { useCrmTable } from '../../features/crm/hooks/useCrmTable';
import { useLeadTasks } from '../../features/crm/hooks/useLeadTasks';
import { useLeadAttachments } from '../../features/crm/hooks/useLeadAttachments';
import { useCrmAnalytics } from '../../features/crm/hooks/useCrmAnalytics';
import { useMinuteClock } from '../../lib/hooks/useMinuteClock';
import { NoShowCaptureModal } from '../../features/crm/components/NoShowCaptureModal';
import { MeetingCaptureModal } from '../../features/crm/components/MeetingCaptureModal';

describe('hooks de carga do CRM', () => {
  beforeEach(() => {
    svc.getTables.mockReset();
    fetchRows.fetchAllRows.mockReset();
    crm.CrmService.listAttachments.mockReset();
    crm.CrmService.getAnalytics.mockReset();
  });

  it('useCrmTable: nasce carregando, carrega as linhas, reload mostra carregando de novo', async () => {
    svc.getTables.mockResolvedValue({ data: [{ id: 't1', internalName: 'crmContacts' }] });
    fetchRows.fetchAllRows.mockResolvedValue([{ id: 'r1', data: {} }]);
    const { result } = renderHook(() => useCrmTable('crmContacts'));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows).toHaveLength(1);
    let pending!: Promise<void>;
    act(() => { pending = result.current.reload(); });
    expect(result.current.loading).toBe(true);
    await act(async () => { await pending; });
    expect(result.current.loading).toBe(false);
    expect(svc.getTables).toHaveBeenCalledTimes(2);
  });

  it('useCrmTable: resposta vazia deixa tabela nula, linhas vazias e loading encerrado', async () => {
    svc.getTables.mockResolvedValue(undefined);
    fetchRows.fetchAllRows.mockResolvedValue([]);
    const { result } = renderHook(() => useCrmTable('x'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.table).toBeNull();
    expect(result.current.rows).toEqual([]);
  });

  it('useLeadTasks: tabela ausente degrada para lista vazia', async () => {
    svc.getTables.mockResolvedValue({ data: [] });
    const { result } = renderHook(() => useLeadTasks('lead-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.tasks).toEqual([]);
    expect(result.current.tasksTableId).toBeNull();
  });

  it('useLeadAttachments: sem lead fica vazio; com lead busca; trocar de lead busca de novo', async () => {
    crm.CrmService.listAttachments.mockImplementation(async (_k: string, id: string) => ({ data: [{ id: 'a-' + id }] }));
    const { result, rerender } = renderHook(({ id }) => useLeadAttachments(id), { initialProps: { id: '' } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.attachments).toEqual([]);
    expect(crm.CrmService.listAttachments).not.toHaveBeenCalled();
    rerender({ id: 'L1' });
    await waitFor(() => expect(result.current.attachments).toEqual([{ id: 'a-L1' }]));
    rerender({ id: 'L2' });
    await waitFor(() => expect(result.current.attachments).toEqual([{ id: 'a-L2' }]));
    expect(result.current.loading).toBe(false);
  });

  it('useCrmAnalytics: trocar o período busca de novo e retry refaz o pedido atual', async () => {
    crm.CrmService.getAnalytics.mockResolvedValue({ data: { cards: [], funnel: [], source: [], status: [], bant: [], proposals: [], activities: [] } });
    const { result } = renderHook(() => useCrmAnalytics());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(crm.CrmService.getAnalytics).toHaveBeenLastCalledWith('thisYear');
    act(() => result.current.setDatePreset('last30Days' as never));
    await waitFor(() => expect(crm.CrmService.getAnalytics).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => { await result.current.retry(); });
    expect(crm.CrmService.getAnalytics).toHaveBeenCalledTimes(3);
  });
});

describe('useMinuteClock', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('devolve o minuto atual e avança quando o minuto vira', () => {
    vi.setSystemTime(new Date('2026-12-17T10:00:10Z'));
    const { result } = renderHook(() => useMinuteClock());
    expect(result.current).toBe(new Date('2026-12-17T10:00:00Z').getTime());
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current).toBe(new Date('2026-12-17T10:01:00Z').getTime());
  });
});

describe('modais de captura do CRM', () => {
  it('NoShowCaptureModal: reabrir volta ao padrão', () => {
    const { rerender } = render(<NoShowCaptureModal isOpen canRevert onCancel={() => {}} onConfirm={() => {}} />);
    fireEvent.click(screen.getByRole('radio', { name: /revert|reverter|voltar/i }));
    rerender(<NoShowCaptureModal isOpen={false} canRevert onCancel={() => {}} onConfirm={() => {}} />);
    rerender(<NoShowCaptureModal isOpen canRevert onCancel={() => {}} onConfirm={() => {}} />);
    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(radios[0].checked).toBe(true);
  });

  it('MeetingCaptureModal: data passada não habilita; data futura habilita; reabrir limpa', () => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const props = { stageName: 'Reunião', onCancel: () => {}, onConfirm: () => {} };
    const { rerender, container } = render(<MeetingCaptureModal isOpen {...props} />);
    const input = () => container.ownerDocument.querySelector('input[type="datetime-local"]') as HTMLInputElement;
    const confirm = () => screen.getByRole('button', { name: /agendar|confirm/i }) as HTMLButtonElement;
    fireEvent.change(input(), { target: { value: fmt(new Date(Date.now() - 3600_000)) } });
    expect(confirm().disabled).toBe(true);
    fireEvent.change(input(), { target: { value: fmt(new Date(Date.now() + 3600_000)) } });
    expect(confirm().disabled).toBe(false);
    rerender(<MeetingCaptureModal isOpen={false} {...props} />);
    rerender(<MeetingCaptureModal isOpen {...props} />);
    expect(input().value).toBe('');
  });
});
