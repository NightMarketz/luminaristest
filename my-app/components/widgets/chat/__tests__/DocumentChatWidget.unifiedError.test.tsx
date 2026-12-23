/**
 * Erro unificado do DocumentChatWidget: o primeiro erro presente entre as fontes aparece no mesmo render em que
 * chega e some 5 s depois (o timer reinicia quando alguma fonte muda).
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const state = { errorInstance: null as string | null, sendMessageError: null as string | null };
const messages: unknown[] = [];
vi.mock('../hooks/useDocumentChatInstance', () => ({
  useDocumentChatInstance: () => ({
    chatInstanceId: 'ci_1', chatTitle: 'Conversa', messages, setMessages: vi.fn(), isInstanceLoading: false,
    errorInstance: state.errorInstance, isDuplicateInstance: false, initializeChat: vi.fn(), resetChat: vi.fn(),
  }),
}));
vi.mock('../hooks/useDocumentChatMessages', () => ({
  useDocumentChatMessages: () => ({ handleSendMessage: vi.fn(), isSendingMessage: false, sendMessageError: state.sendMessageError, clearSendMessageError: vi.fn(), messagesEndRef: { current: null } }),
}));
vi.mock('../../shared/hooks/useChatInstances', () => ({
  useChatInstances: () => ({
    allChatInstances: [], isDropdownOpen: false, toggleDropdown: vi.fn(), handleSelectInstance: vi.fn(), handleInitiateNewChat: vi.fn(),
    instanceIdPendingDelete: null, isDeletingInstance: false, deleteInstanceError: null, requestDeleteConfirmation: vi.fn(),
    cancelDeleteConfirmation: vi.fn(), confirmDeleteInstance: vi.fn(), loadInstancesError: null, isLoadingInstances: false,
  }),
}));
vi.mock('../components/DocumentSelector', () => ({ DocumentSelector: () => null }));

import DocumentChatWidget from '../components/DocumentChatWidget';

const widget = () => (
  <DocumentChatWidget id="w1" onInstanceActivated={vi.fn()} onInstanceDeactivated={vi.fn()} activeChatInstanceIds={new Set()} />
);

beforeEach(() => {
  vi.useFakeTimers();
  state.errorInstance = null;
  state.sendMessageError = null;
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => vi.useRealTimers());

describe('DocumentChatWidget: erro unificado', () => {
  it('erro presente na montagem aparece e some depois de 5 s', () => {
    state.errorInstance = 'falha na instância';
    render(widget());
    expect(screen.getAllByText('falha na instância').length).toBeGreaterThan(0);
    act(() => void vi.advanceTimersByTime(4999));
    expect(screen.getAllByText('falha na instância').length).toBeGreaterThan(0);
    act(() => void vi.advanceTimersByTime(2));
    expect(screen.queryByText('falha na instância')).not.toBeInTheDocument();
  });

  it('erro que chega depois (outra fonte) aparece e o timer recomeça', () => {
    const { rerender } = render(widget());
    expect(screen.queryByText('falha ao enviar')).not.toBeInTheDocument();
    state.sendMessageError = 'falha ao enviar';
    rerender(widget());
    expect(screen.getAllByText('falha ao enviar').length).toBeGreaterThan(0);
    act(() => void vi.advanceTimersByTime(5001));
    expect(screen.queryByText('falha ao enviar')).not.toBeInTheDocument();
  });

  it('fonte que limpa antes dos 5 s não deixa o aviso preso (reenvio ou reabrir a lista)', () => {
    const { rerender } = render(widget());
    state.sendMessageError = 'falha ao enviar';
    rerender(widget());
    expect(document.querySelector('.bg-red-100')).not.toBeNull();
    act(() => void vi.advanceTimersByTime(1000));
    state.sendMessageError = null;
    rerender(widget());
    act(() => void vi.advanceTimersByTime(60000));
    expect(document.querySelector('.bg-red-100')).toBeNull();
    expect(screen.queryByText('falha ao enviar')).not.toBeInTheDocument();
  });

  it('erro novo depois de o anterior sumir aparece de novo e some em 5 s', () => {
    const { rerender } = render(widget());
    state.sendMessageError = 'primeiro';
    rerender(widget());
    state.sendMessageError = null;
    rerender(widget());
    act(() => void vi.advanceTimersByTime(60000));
    state.sendMessageError = 'segundo';
    rerender(widget());
    expect(screen.getAllByText('segundo').length).toBeGreaterThan(0);
    act(() => void vi.advanceTimersByTime(5001));
    expect(screen.queryByText('segundo')).not.toBeInTheDocument();
  });
});
