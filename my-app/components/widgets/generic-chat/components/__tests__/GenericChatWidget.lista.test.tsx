/** Lista de conversas do chat geral: estados, renomear e apagar. Os hooks de dados são dublês. */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import GenericChatWidget from '../GenericChatWidget';

(globalThis as unknown as { React: typeof React }).React = React;

const i18n = vi.hoisted(() => ({ t: (key: string, d?: unknown) => (typeof d === 'string' ? d : key) }));
vi.mock('next-i18next', () => ({ useTranslation: () => i18n }));
vi.mock('cookies-next', () => ({ getCookie: vi.fn(), setCookie: vi.fn(), deleteCookie: vi.fn() }));

// `messages` estável, como o estado do hook real.
const h = vi.hoisted(() => ({ list: {} as Record<string, unknown>, messages: [] as never[] }));
vi.mock('../../../shared/hooks', () => ({
  useChatInstance: () => ({
    chatInstanceId: 'ci_1', chatTitle: null, messages: h.messages, setMessages: vi.fn(),
    isInstanceLoading: false, errorInstance: null, initializeChat: vi.fn(),
  }),
  useChatMessages: () => ({ handleSendMessage: vi.fn(), isSendingMessage: false, sendMessageError: null, messagesEndRef: { current: null } }),
  useChatInstances: () => h.list,
}));

const conversa = { id: 'db1', widgetInstanceId: 'w_x', title: 'Vendas', updatedAt: '2026-12-01T00:00:00Z' };

const open = (over: Record<string, unknown> = {}) => {
  h.list = {
    allChatInstances: [conversa], isDropdownOpen: true, toggleDropdown: vi.fn(), isLoadingInstances: false,
    instanceIdPendingDelete: null, isDeletingInstance: false, requestDeleteConfirmation: vi.fn(),
    cancelDeleteConfirmation: vi.fn(), confirmDeleteInstance: vi.fn(), instanceIdBeingRenamed: null,
    isRenamingInstance: false, startRename: vi.fn(), cancelRename: vi.fn(), confirmRename: vi.fn(), fetchInstances: vi.fn(),
    ...over,
  };
  const view = render(<GenericChatWidget id="w1" />);
  return { list: h.list as Record<string, ReturnType<typeof vi.fn>>, view };
};

beforeEach(() => { vi.spyOn(console, 'log').mockImplementation(() => {}); });

describe('GenericChatWidget: lista de conversas', () => {
  it('mostra carregando e, sem conversas, o vazio', () => {
    const { view } = open({ isLoadingInstances: true });
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    view.unmount();
    open({ allChatInstances: [] });
    expect(screen.getByText('No conversations')).toBeInTheDocument();
  });

  it('o lápis começa a renomear e a lixeira pede confirmação, sem selecionar a conversa', () => {
    const { list } = open();
    fireEvent.click(screen.getByTitle('Renomear'));
    expect(list.startRename).toHaveBeenCalledWith('db1');
    fireEvent.click(screen.getByTitle('Delete'));
    expect(list.requestDeleteConfirmation).toHaveBeenCalledWith('db1');
    expect(list.toggleDropdown).not.toHaveBeenCalled();
  });

  it('renomeando, Enter e Salvar confirmam o texto digitado; Esc e Cancelar desistem', () => {
    const { list } = open({ instanceIdBeingRenamed: 'db1' });
    const input = screen.getByPlaceholderText('Novo nome...');
    fireEvent.change(input, { target: { value: 'Compras' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(screen.getByText('Save'));
    expect(list.confirmRename.mock.calls).toEqual([['db1', 'Compras'], ['db1', 'Compras']]);
    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.click(screen.getByText('Cancel'));
    expect(list.cancelRename).toHaveBeenCalledTimes(2);
  });

  it('apagando, só a confirmação apaga; durante a operação o botão trava', () => {
    const { list, view } = open({ instanceIdPendingDelete: 'db1' });
    expect(list.confirmDeleteInstance).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(list.confirmDeleteInstance).toHaveBeenCalledWith('db1');
    fireEvent.click(screen.getByText('Cancel'));
    expect(list.cancelDeleteConfirmation).toHaveBeenCalled();
    view.unmount();
    open({ instanceIdPendingDelete: 'db1', isDeletingInstance: true });
    expect(screen.getByRole('button', { name: '...' })).toBeDisabled();
  });
});
