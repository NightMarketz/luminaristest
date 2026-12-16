/**
 * GenericChatWidget: teste de componente (a fatia 3 do #1627 trocou o efeito da proposta por
 * `useProposalToConfirm`; o widget não tinha cobertura própria). Os hooks de dados são trocados por
 * dublês com `messages` estável, como o estado do hook real.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const tStable = (_k: string, d?: string | Record<string, unknown>) => (typeof d === 'string' ? d : _k);
const i18nStable = { t: tStable };
vi.mock('next-i18next', () => ({ useTranslation: () => i18nStable }));

const cookies = vi.hoisted(() => ({ getCookie: vi.fn(), setCookie: vi.fn(), deleteCookie: vi.fn() }));
vi.mock('cookies-next', () => cookies);

const PROPOSAL = { id: 'p1', action: 'CREATE' as const, tableName: 'customers', tableLabel: 'Clientes', data: { nome: 'Joana' } };

type Msg = { id?: string; role: string; content: string; type?: string; proposal?: typeof PROPOSAL };
const h = vi.hoisted(() => ({
  messages: [] as Msg[],
  chatInstanceId: 'ci_1' as string | null,
  chatTitle: null as string | null,
  errorInstance: null as string | null,
  sendMessageError: null as string | null,
  isDropdownOpen: false,
  allChatInstances: [] as Array<{ id: string; widgetInstanceId: string; title: string; updatedAt: string }>,
  setMessages: vi.fn(),
  handleSendMessage: vi.fn(),
  toggleDropdown: vi.fn(),
  initializeChat: vi.fn(),
  useChatInstance: vi.fn(),
  useChatInstances: vi.fn(),
}));

vi.mock('../../../shared/hooks', () => ({
  useChatInstance: (args: unknown) => {
    h.useChatInstance(args);
    return {
      chatInstanceId: h.chatInstanceId,
      chatTitle: h.chatTitle,
      messages: h.messages,
      setMessages: h.setMessages,
      isInstanceLoading: false,
      errorInstance: h.errorInstance,
      initializeChat: h.initializeChat,
    };
  },
  useChatMessages: () => ({
    handleSendMessage: h.handleSendMessage,
    isSendingMessage: false,
    sendMessageError: h.sendMessageError,
    messagesEndRef: { current: null },
  }),
  useChatInstances: (args: unknown) => {
    h.useChatInstances(args);
    return {
      allChatInstances: h.allChatInstances,
      isDropdownOpen: h.isDropdownOpen,
      toggleDropdown: h.toggleDropdown,
      isLoadingInstances: false,
      instanceIdPendingDelete: null,
      isDeletingInstance: false,
      requestDeleteConfirmation: vi.fn(),
      cancelDeleteConfirmation: vi.fn(),
      confirmDeleteInstance: vi.fn(),
      instanceIdBeingRenamed: null,
      isRenamingInstance: false,
      startRename: vi.fn(),
      cancelRename: vi.fn(),
      confirmRename: vi.fn(),
      fetchInstances: vi.fn(),
    };
  },
}));

import GenericChatWidget from '../GenericChatWidget';

const lastChatArgs = () => h.useChatInstance.mock.calls.at(-1)?.[0] as { currentWidgetInstanceId: string };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  cookies.getCookie.mockReturnValue(undefined);
  h.messages = [];
  h.chatInstanceId = 'ci_1';
  h.chatTitle = null;
  h.errorInstance = null;
  h.sendMessageError = null;
  h.isDropdownOpen = false;
  h.allChatInstances = [];
  h.handleSendMessage.mockResolvedValue(undefined);
});

describe('GenericChatWidget', () => {
  it('sem mensagens mostra o estado vazio e o placeholder do input', () => {
    render(<GenericChatWidget id="w1" inputPlaceholder="Pergunte aqui" />);
    expect(screen.getByText('Ask anything!')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Pergunte aqui')).toBeInTheDocument();
  });

  it('lista as mensagens e mostra o erro da instância', () => {
    h.messages = [{ id: 'm1', role: 'user', content: 'oi' }, { id: 'm2', role: 'assistant', content: 'olá' }];
    h.errorInstance = 'falhou ao carregar';
    render(<GenericChatWidget id="w1" />);
    expect(screen.getByText('oi')).toBeInTheDocument();
    expect(screen.getByText('olá')).toBeInTheDocument();
    expect(screen.getByText('falhou ao carregar')).toBeInTheDocument();
  });

  it('o id inicial vem do cookie da última conversa; sem cookie usa o id da prop', () => {
    cookies.getCookie.mockReturnValue('widget-salvo');
    const { unmount } = render(<GenericChatWidget id="w1" />);
    expect(lastChatArgs().currentWidgetInstanceId).toBe('widget-salvo');
    unmount();

    cookies.getCookie.mockReturnValue(undefined);
    render(<GenericChatWidget id="w1" />);
    expect(lastChatArgs().currentWidgetInstanceId).toBe('w1');
  });

  it('grava o cookie quando a instância existe e não grava sem ela', () => {
    const { unmount } = render(<GenericChatWidget id="w1" />);
    expect(cookies.setCookie).toHaveBeenCalledWith('last_generic_chat_id', 'w1', expect.objectContaining({ maxAge: 60 * 60 * 24 * 30 }));
    unmount();

    cookies.setCookie.mockClear();
    h.chatInstanceId = null;
    render(<GenericChatWidget id="w1" />);
    expect(cookies.setCookie).not.toHaveBeenCalled();
  });

  it('Enter envia a mensagem e limpa o campo; Shift+Enter e texto vazio não enviam', async () => {
    render(<GenericChatWidget id="w1" inputPlaceholder="msg" />);
    const input = screen.getByPlaceholderText('msg') as HTMLTextAreaElement;

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(h.handleSendMessage).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'olá mundo' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    expect(h.handleSendMessage).not.toHaveBeenCalled();

    await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
    expect(h.handleSendMessage).toHaveBeenCalledWith('olá mundo');
    expect(input.value).toBe('');
  });

  it('última mensagem ACTION_PROPOSAL abre o modal; Confirmar manda o id e fecha', async () => {
    h.messages = [
      { id: 'm1', role: 'user', content: 'cria a cliente Joana' },
      { id: 'm2', role: 'assistant', content: 'confirme no modal', type: 'ACTION_PROPOSAL', proposal: PROPOSAL },
    ];
    render(<GenericChatWidget id="w1" />);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Confirmar e Aplicar/ })); });

    expect(h.handleSendMessage).toHaveBeenCalledWith('', 'p1');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Esc no modal descarta a proposta sem enviar nada e ela não volta no re-render', () => {
    h.messages = [{ id: 'm2', role: 'assistant', content: 'x', type: 'ACTION_PROPOSAL', proposal: PROPOSAL }];
    const { rerender } = render(<GenericChatWidget id="w1" />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    rerender(<GenericChatWidget id="w1" />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(h.handleSendMessage).not.toHaveBeenCalled();
  });

  it('mensagem normal ao final não abre o modal', () => {
    h.messages = [{ id: 'm1', role: 'assistant', content: 'só texto' }];
    render(<GenericChatWidget id="w1" />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('"Nova conversa" troca para um id novo e fecha o dropdown', () => {
    h.isDropdownOpen = true;
    render(<GenericChatWidget id="w1" />);

    fireEvent.click(screen.getByText('New Conversation'));

    expect(lastChatArgs().currentWidgetInstanceId).toMatch(/^generic-chat-\d+$/);
    expect(h.toggleDropdown).toHaveBeenCalledTimes(1);
  });

  it('selecionar uma conversa da lista troca o id ativo', () => {
    h.isDropdownOpen = true;
    h.allChatInstances = [{ id: 'db1', widgetInstanceId: 'widget-antigo', title: 'Conversa antiga', updatedAt: '2026-12-01T00:00:00Z' }];
    render(<GenericChatWidget id="w1" />);

    fireEvent.click(screen.getByText('Conversa antiga'));

    expect(lastChatArgs().currentWidgetInstanceId).toBe('widget-antigo');
    expect(h.toggleDropdown).toHaveBeenCalledTimes(1);
  });

  it('apagar a conversa ativa limpa o cookie e volta ao id da prop', () => {
    cookies.getCookie.mockReturnValue('widget-salvo');
    render(<GenericChatWidget id="w1" />);
    expect(lastChatArgs().currentWidgetInstanceId).toBe('widget-salvo');

    const { onActiveInstanceDeleted } = h.useChatInstances.mock.calls.at(-1)?.[0] as { onActiveInstanceDeleted: () => void };
    act(() => { onActiveInstanceDeleted(); });

    expect(cookies.deleteCookie).toHaveBeenCalledWith('last_generic_chat_id');
    expect(lastChatArgs().currentWidgetInstanceId).toBe('w1');
  });

  it('o botão de fechar chama onClose com o id', () => {
    const onClose = vi.fn();
    render(<GenericChatWidget id="w1" onClose={onClose} />);
    fireEvent.click(screen.getByTitle('Close'));
    expect(onClose).toHaveBeenCalledWith('w1');
  });
});
