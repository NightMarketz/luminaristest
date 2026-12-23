/**
 * L-20261216-235839-fcde: fechar o widget com a conversa ainda carregando marcava a conversa como ativa depois de
 * desmontado, e nada a desmarcava.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const h = vi.hoisted(() => ({ getOrCreate: vi.fn(), listMessages: vi.fn() }));
vi.mock('@/lib/services/chat.service', () => ({
  ChatService: { getOrCreateInstance: h.getOrCreate, listMessages: h.listMessages },
  ChatApiError: class extends Error {},
}));

import { useDocumentChatInstance } from '../hooks/useDocumentChatInstance';

const onActivated = vi.fn();
const props = {
  currentWidgetInstanceId: 'w_A',
  activeChatInstanceIdsRef: { current: new Set<string>() },
  onInstanceActivatedRef: { current: onActivated },
  onInstanceDeactivatedRef: { current: vi.fn() },
};

beforeEach(() => {
  vi.clearAllMocks();
  h.listMessages.mockResolvedValue([]);
});

describe('useDocumentChatInstance: widget fechado durante a carga', () => {
  it('a resposta que chega depois não marca a conversa como ativa', async () => {
    let resolve!: (value: { id: string; title: string }) => void;
    h.getOrCreate.mockReturnValue(new Promise((r) => { resolve = r; }));
    const { unmount } = renderHook(() => useDocumentChatInstance(props));
    await act(async () => {});
    expect(h.getOrCreate).toHaveBeenCalledTimes(1);

    unmount();
    await act(async () => resolve({ id: 'ci_A', title: 'A' }));

    expect(onActivated).not.toHaveBeenCalled();
    expect(h.listMessages).not.toHaveBeenCalled();
  });

  it('fechado antes de a carga começar, não pede nem ativa a conversa', async () => {
    h.getOrCreate.mockResolvedValue({ id: 'ci_A', title: 'A' });
    const { unmount } = renderHook(() => useDocumentChatInstance(props));

    unmount();
    await act(async () => {});

    expect(h.getOrCreate).not.toHaveBeenCalled();
    expect(onActivated).not.toHaveBeenCalled();
  });
});
