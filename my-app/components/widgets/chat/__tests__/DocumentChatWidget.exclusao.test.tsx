/**
 * L-20261216-235838-97a4: excluir a conversa A e abrir a B antes de a exclusão terminar apagava a B da tela, porque
 * a comparação usava o id aberto no clique. Usa a tela e os hooks reais; só o serviço, os cookies, a tradução e o
 * seletor de documentos são falsos.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const i18n = vi.hoisted(() => ({ t: (key: string, d?: unknown) => (typeof d === 'string' ? d : key) }));
vi.mock('next-i18next', () => ({ useTranslation: () => i18n }));
vi.mock('cookies-next', () => ({ getCookie: vi.fn(), setCookie: vi.fn(), deleteCookie: vi.fn() }));
vi.mock('../components/DocumentSelector', () => ({ DocumentSelector: () => null }));

const h = vi.hoisted(() => ({ getOrCreate: vi.fn(), sendMessage: vi.fn(), listInstances: vi.fn(), listMessages: vi.fn(), deleteInstance: vi.fn() }));
vi.mock('@/lib/services/chat.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/services/chat.service')>()),
  ChatService: {
    getOrCreateInstance: h.getOrCreate,
    listInstances: h.listInstances,
    listMessages: h.listMessages,
    sendMessage: h.sendMessage,
    deleteInstance: h.deleteInstance,
  },
}));

import DocumentChatWidget from '../components/DocumentChatWidget';

const instance = (letter: 'A' | 'B') => ({
  id: `ci_${letter}`, widgetInstanceId: `w_${letter}`, title: `Conversa ${letter}`, type: 'DOCUMENT', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

const field = () => screen.getByLabelText('Message input') as HTMLTextAreaElement;
const sendButton = () => screen.getByRole('button', { name: 'Send message' });
const sentTo = () => h.sendMessage.mock.calls.map(([body]) => (body as { chatInstanceId: string }).chatInstanceId);

async function openWidgetOnA() {
  render(<DocumentChatWidget id="w_A" onInstanceActivated={vi.fn()} onInstanceDeactivated={vi.fn()} activeChatInstanceIds={new Set()} />);
  await waitFor(() => expect(h.getOrCreate).toHaveBeenCalled());
}

/** Abre a lista e confirma a exclusão de A; a lista fica aberta e a exclusão, em voo. */
async function startDeletingA() {
  await act(async () => { fireEvent.click(screen.getAllByRole('button')[0]); });
  const trash = await screen.findAllByRole('button', { name: 'Deletar conversa' });
  await act(async () => { fireEvent.click(trash[0]); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Excluir' })); });
  await waitFor(() => expect(h.deleteInstance).toHaveBeenCalledWith('ci_A'));
}

async function sendHello() {
  await waitFor(() => expect(field()).toBeEnabled());
  fireEvent.change(field(), { target: { value: 'oi' } });
  await act(async () => { fireEvent.click(sendButton()); });
}

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  h.listInstances.mockResolvedValue([instance('A'), instance('B')]);
  h.listMessages.mockResolvedValue([]);
  h.sendMessage.mockResolvedValue({ answer: 'ok' });
  h.getOrCreate.mockImplementation(async ({ widgetInstanceId }: { widgetInstanceId: string }) =>
    instance(widgetInstanceId === 'w_B' ? 'B' : 'A'));
});

describe('DocumentChatWidget: exclusão que termina depois de trocar de conversa', () => {
  it('com B já carregada, B continua na tela e recebe a mensagem', async () => {
    const deletion = deferred<void>();
    h.deleteInstance.mockReturnValue(deletion.promise);
    await openWidgetOnA();
    await waitFor(() => expect(field()).toBeEnabled());
    await startDeletingA();

    await act(async () => { fireEvent.click(screen.getByTitle('Conversa B', { selector: 'button' })); });
    await waitFor(() => expect(field()).toBeEnabled());
    await act(async () => { deletion.resolve(); });

    await sendHello();
    expect(sentTo()).toEqual(['ci_B']);
  });

  it('com B ainda carregando, B termina de abrir e recebe a mensagem', async () => {
    const deletion = deferred<void>();
    const openingB = deferred<ReturnType<typeof instance>>();
    h.deleteInstance.mockReturnValue(deletion.promise);
    h.getOrCreate.mockImplementation(async ({ widgetInstanceId }: { widgetInstanceId: string }) =>
      (widgetInstanceId === 'w_B' ? openingB.promise : instance('A')));
    await openWidgetOnA();
    await waitFor(() => expect(field()).toBeEnabled());
    await startDeletingA();

    await act(async () => { fireEvent.click(screen.getByTitle('Conversa B', { selector: 'button' })); });
    await act(async () => { deletion.resolve(); });
    await act(async () => { openingB.resolve(instance('B')); });

    await sendHello();
    expect(sentTo()).toEqual(['ci_B']);
  });

  it.each([['carregada', false], ['com as mensagens ainda carregando', true]])('excluir a conversa que segue aberta (%s) limpa a tela', async (_, pendingMessages) => {
    const deletion = deferred<void>();
    h.deleteInstance.mockReturnValue(deletion.promise);
    if (pendingMessages) h.listMessages.mockReturnValue(new Promise(() => {}));
    await openWidgetOnA();
    await screen.findByText('Conversa A', { selector: 'button *, button' });
    await startDeletingA();

    await act(async () => { deletion.resolve(); });

    await waitFor(() => expect(screen.queryByLabelText('Message input')).toBeNull());
  });
});
