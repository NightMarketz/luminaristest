import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, renderHook, act, fireEvent, cleanup } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;
// `t` e o objeto devolvido são estáveis (como no next-i18next real): se mudassem a cada render, o useMemo do
// calendário recalcularia sozinho e esconderia a falta de `nowMs` nas dependências.
const i18n = vi.hoisted(() => {
  const t = (_k: string, d?: unknown) => (typeof d === 'string' ? d : _k);
  return { value: { t, i18n: { language: 'pt' } } };
});
vi.mock('next-i18next', () => ({ useTranslation: () => i18n.value }));
const svc = vi.hoisted(() => ({ getTables: vi.fn() }));
vi.mock('../../lib/services/dynamic-table.service', () => ({ DynamicTableService: svc }));
const fetchRows = vi.hoisted(() => ({ fetchAllRows: vi.fn() }));
vi.mock('../../features/crm/lib/crmFetch', () => fetchRows);
// usePipelineBoard → useOwnerFilter → useAuth (fora de AuthProvider lançaria).
vi.mock('../../lib/context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
const crm = vi.hoisted(() => ({ CrmService: { getAnalytics: vi.fn() } }));
vi.mock('../../lib/services/crm.service', () => crm);
// FullCalendar não precisa renderizar de verdade: o teste lê a lista `events` que a tela entrega.
const cal = vi.hoisted(() => ({ events: [] as Array<{ id: string }> }));
vi.mock('@fullcalendar/react', () => ({
  default: (props: { events: Array<{ id: string }> }) => {
    cal.events = props.events;
    return null;
  },
}));
vi.mock('@fullcalendar/daygrid', () => ({ default: {} }));
vi.mock('@fullcalendar/timegrid', () => ({ default: {} }));
vi.mock('@fullcalendar/interaction', () => ({ default: {} }));
vi.mock('@fullcalendar/core/locales/pt-br', () => ({ default: {} }));

import { useCrmTable } from '../../features/crm/hooks/useCrmTable';
import { useLeadTasks } from '../../features/crm/hooks/useLeadTasks';
import { useCrmAnalytics } from '../../features/crm/hooks/useCrmAnalytics';
import { usePipelineBoard, type PipelineBoardConfig } from '../../features/crm/hooks/usePipelineBoard';
import { NoShowCaptureModal } from '../../features/crm/components/NoShowCaptureModal';
import { MeetingsCalendar } from '../../features/crm/components/MeetingsCalendar';
import { LeadConvertModal } from '../../features/crm/components/LeadConvertModal';
import { OpportunityCreateModal } from '../../features/crm/components/OpportunityCreateModal';

/** Promessa que o teste resolve na hora que quiser: segura o hook em "carregando". */
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(() => {
  svc.getTables.mockReset();
  fetchRows.fetchAllRows.mockReset();
  crm.CrmService.getAnalytics.mockReset();
});
afterEach(() => cleanup());

// M1 do #1689 (Revisor): cada teste abaixo fica vermelho se o trecho citado for removido.
describe('trechos que a revisão do #1689 achou sem teste', () => {
  it('NoShowCaptureModal (reset ao reabrir): data digitada e opção voltam ao padrão', () => {
    const props = { canRevert: true, onCancel: () => {}, onConfirm: () => {} };
    const { rerender, container } = render(<NoShowCaptureModal isOpen {...props} />);
    const dateInput = () => container.ownerDocument.querySelector('input[type="datetime-local"]') as HTMLInputElement;
    fireEvent.change(dateInput(), { target: { value: '2030-01-01T10:00' } });
    expect(dateInput().value).toBe('2030-01-01T10:00');
    fireEvent.click(screen.getAllByRole('radio')[1]);
    expect((screen.getAllByRole('radio')[1] as HTMLInputElement).checked).toBe(true);
    rerender(<NoShowCaptureModal isOpen={false} {...props} />);
    rerender(<NoShowCaptureModal isOpen {...props} />);
    expect((screen.getAllByRole('radio')[0] as HTMLInputElement).checked).toBe(true);
    expect((screen.getAllByRole('radio')[1] as HTMLInputElement).checked).toBe(false);
    expect(dateInput().value).toBe('');
  });

  it('MeetingsCalendar (nowMs nas dependências): reunião some quando o minuto vira', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-17T09:59:10Z'));
      svc.getTables.mockResolvedValue({
        data: [
          { id: 'ta', internalName: 'leadActivities' },
          { id: 'tl', internalName: 'leads' },
        ],
      });
      fetchRows.fetchAllRows.mockImplementation(async (id: string) =>
        id === 'ta'
          ? [{ id: 'm1', data: { type: 'meeting', leadId: 'L1', when: '2026-12-17T10:00:30Z' } }]
          : [{ id: 'L1', data: { leadName: 'Acme' } }],
      );
      render(<MeetingsCalendar />);
      await act(async () => {});
      expect(cal.events.map((e) => e.id)).toEqual(['m1']);
      // 10:00:10 → o minuto é 10:00:00; a reunião (10:00:30) ainda é futura.
      await act(async () => { vi.advanceTimersByTime(60_000); });
      expect(cal.events.map((e) => e.id)).toEqual(['m1']);
      // 10:01:10 → o minuto virou 10:01:00; a reunião passou e sai da lista sem nenhuma outra mudança.
      await act(async () => { vi.advanceTimersByTime(60_000); });
      expect(cal.events).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('useCrmTable (reset na troca de tabela): volta a carregando e limpa o erro', async () => {
    svc.getTables.mockRejectedValueOnce(new Error('boom'));
    const { result, rerender } = renderHook(({ name }) => useCrmTable(name), { initialProps: { name: 'a' } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('boom');
    const second = deferred<{ data: unknown[] }>();
    svc.getTables.mockReturnValueOnce(second.promise);
    rerender({ name: 'b' });
    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBeNull();
    await act(async () => { second.resolve({ data: [] }); });
    await waitFor(() => expect(result.current.loading).toBe(false));
  });

  it('useLeadTasks (reload): mostra carregando e limpa o erro antes de buscar', async () => {
    svc.getTables.mockRejectedValueOnce(new Error('falhou'));
    const { result } = renderHook(() => useLeadTasks('L1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('falhou');
    const second = deferred<{ data: unknown[] }>();
    svc.getTables.mockReturnValueOnce(second.promise);
    let pending!: Promise<void>;
    act(() => { pending = result.current.reload(); });
    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBeNull();
    await act(async () => { second.resolve({ data: [] }); await pending; });
    expect(result.current.loading).toBe(false);
  });

  it('useCrmAnalytics (reset na troca de período): volta a carregando e limpa o erro', async () => {
    crm.CrmService.getAnalytics.mockRejectedValueOnce(new Error('analytics fora'));
    const { result } = renderHook(() => useCrmAnalytics());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('analytics fora');
    const second = deferred<{ data: unknown }>();
    crm.CrmService.getAnalytics.mockReturnValueOnce(second.promise);
    act(() => result.current.setDatePreset('last30Days' as never));
    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBeNull();
    await act(async () => { second.resolve({ data: undefined }); });
    await waitFor(() => expect(result.current.loading).toBe(false));
  });
});

// Fatia 8: os três trechos convertidos agora.
describe('fatia 8 do CRM', () => {
  it('LeadConvertModal: reabrir limpa o formulário e repõe o nome do lead; trocar o lead aberto também', () => {
    const props = { onClose: () => {}, leadId: 'L1', onConverted: () => {} };
    svc.getTables.mockResolvedValue({ data: [] });
    const { rerender } = render(<LeadConvertModal isOpen leadName="Acme" {...props} />);
    const name = () => screen.getByLabelText(/Nome da conta/) as HTMLInputElement;
    expect(name().value).toBe('Acme');
    fireEvent.change(name(), { target: { value: 'Outro nome' } });
    fireEvent.change(screen.getByLabelText('Website'), { target: { value: 'x.com' } });
    rerender(<LeadConvertModal isOpen={false} leadName="Acme" {...props} />);
    rerender(<LeadConvertModal isOpen leadName="Acme" {...props} />);
    expect(name().value).toBe('Acme');
    expect((screen.getByLabelText('Website') as HTMLInputElement).value).toBe('');
    rerender(<LeadConvertModal isOpen leadName="Beta" {...props} />);
    expect(name().value).toBe('Beta');
  });

  it('OpportunityCreateModal: reabrir limpa o formulário; a conta padrão acompanha defaultAccountId', async () => {
    svc.getTables.mockResolvedValue({
      data: [
        { id: 'tp', internalName: 'leadPipelines' },
        { id: 'tc', internalName: 'crmAccounts' },
      ],
    });
    fetchRows.fetchAllRows.mockImplementation(async (id: string) =>
      id === 'tp' ? [{ id: 'p1', data: { name: 'Funil' } }] : [{ id: 'c1', data: { name: 'Conta 1' } }, { id: 'c2', data: { name: 'Conta 2' } }],
    );
    const props = { onClose: () => {}, leadId: 'L1', leadName: 'Acme', onCreated: () => {} };
    const { rerender } = render(<OpportunityCreateModal isOpen defaultAccountId="c1" {...props} />);
    await act(async () => {});
    const name = () => screen.getByLabelText(/^Nome/) as HTMLInputElement;
    const account = () => screen.getByLabelText('Conta') as HTMLSelectElement;
    expect(name().value).toBe('Acme');
    expect(account().value).toBe('c1');
    fireEvent.change(name(), { target: { value: 'Negócio X' } });
    fireEvent.change(account(), { target: { value: 'c2' } });
    rerender(<OpportunityCreateModal isOpen={false} defaultAccountId="c1" {...props} />);
    rerender(<OpportunityCreateModal isOpen defaultAccountId="c1" {...props} />);
    await act(async () => {});
    expect(name().value).toBe('Acme');
    expect(account().value).toBe('c1');
    rerender(<OpportunityCreateModal isOpen defaultAccountId="c2" {...props} />);
    expect(account().value).toBe('c2');
  });

  it('usePipelineBoard: o espelho local copia os registros na montagem e quando a lista muda', () => {
    const rec = (id: string) => ({ id, data: { stageId: 's1', pipelineId: 'p1' } }) as never;
    const base: PipelineBoardConfig = {
      records: [rec('a')],
      recordsTableId: null,
      stages: [],
      pipelines: [],
      loading: false,
      error: null,
      reload: async () => {},
      advance: async () => ({}),
      logLabel: 'teste',
    };
    const { result, rerender } = renderHook(({ cfg }) => usePipelineBoard(cfg), { initialProps: { cfg: base } });
    expect([...result.current.recordById.keys()]).toEqual(['a']);
    rerender({ cfg: { ...base, records: [rec('a'), rec('b')] } });
    expect([...result.current.recordById.keys()]).toEqual(['a', 'b']);
    rerender({ cfg: { ...base, records: [rec('b')] } });
    expect([...result.current.recordById.keys()]).toEqual(['b']);
  });
});
