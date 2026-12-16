/**
 * "Carregando" e erro da lista de conversas. O reset (carregando = true, erro limpo) acontece no render, quando a
 * busca (chatType) ou a abertura do dropdown mudam; o efeito só busca.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const listInstances = vi.fn();
vi.mock('@/lib/services/chat.service', () => ({
  ChatService: { listInstances: (...a: unknown[]) => listInstances(...a), deleteInstance: vi.fn(), updateInstance: vi.fn() },
}));
vi.mock('cookies-next', () => ({ setCookie: vi.fn() }));

import { useChatInstances } from '../useChatInstances';

const props = { chatType: 'DOCUMENT' as const, currentWidgetInstanceId: 'w1', onSelectChatInstance: vi.fn() };
const row = { id: 'c1', widgetInstanceId: 'w1', title: 'A', createdAt: '', updatedAt: '' };

beforeEach(() => {
  listInstances.mockReset();
});

describe('useChatInstances: carregando e erro', () => {
  it('já nasce carregando e termina com a lista', async () => {
    listInstances.mockResolvedValue([row]);
    const { result } = renderHook(() => useChatInstances(props));
    expect(result.current.isLoadingInstances).toBe(true);
    await waitFor(() => expect(result.current.isLoadingInstances).toBe(false));
    expect(result.current.allChatInstances).toEqual([row]);
    expect(result.current.loadInstancesError).toBeNull();
  });

  it('falha da busca vira erro e para de carregar', async () => {
    listInstances.mockRejectedValue(new Error('caiu'));
    const { result } = renderHook(() => useChatInstances(props));
    await waitFor(() => expect(result.current.isLoadingInstances).toBe(false));
    expect(result.current.loadInstancesError).toBe('caiu');
    expect(result.current.allChatInstances).toEqual([]);
  });

  it('abrir o dropdown busca de novo, limpa o erro e marca carregando no mesmo render', async () => {
    listInstances.mockRejectedValueOnce(new Error('caiu')).mockResolvedValue([row]);
    const { result } = renderHook(() => useChatInstances(props));
    await waitFor(() => expect(result.current.loadInstancesError).toBe('caiu'));
    act(() => result.current.toggleDropdown());
    expect(result.current.isLoadingInstances).toBe(true);
    expect(result.current.loadInstancesError).toBeNull();
    await waitFor(() => expect(result.current.isLoadingInstances).toBe(false));
    expect(result.current.allChatInstances).toEqual([row]);
    expect(listInstances).toHaveBeenCalledTimes(2);
  });

  it('fechar o dropdown não busca nem marca carregando', async () => {
    listInstances.mockResolvedValue([row]);
    const { result } = renderHook(() => useChatInstances(props));
    await waitFor(() => expect(result.current.isLoadingInstances).toBe(false));
    act(() => result.current.toggleDropdown());
    await waitFor(() => expect(result.current.isLoadingInstances).toBe(false));
    const calls = listInstances.mock.calls.length;
    act(() => result.current.toggleDropdown());
    expect(result.current.isLoadingInstances).toBe(false);
    await act(async () => {});
    expect(listInstances).toHaveBeenCalledTimes(calls);
  });

  it('fetchInstances (chamada pelo código) marca carregando e limpa o erro antes de buscar', async () => {
    listInstances.mockRejectedValueOnce(new Error('caiu')).mockResolvedValue([row]);
    const { result } = renderHook(() => useChatInstances(props));
    await waitFor(() => expect(result.current.loadInstancesError).toBe('caiu'));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.fetchInstances();
    });
    expect(result.current.isLoadingInstances).toBe(true);
    expect(result.current.loadInstancesError).toBeNull();
    await act(async () => {
      await pending;
    });
    expect(result.current.isLoadingInstances).toBe(false);
    expect(result.current.allChatInstances).toEqual([row]);
  });
});
