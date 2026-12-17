/**
 * Chat geral: a conversa A está aberta, a pessoa escolhe B e o servidor falha ao abrir B (L-20261216-235829-21c7).
 * Usa a tela e os hooks reais; só o serviço, os cookies e a tradução são falsos.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const i18n = vi.hoisted(() => ({ t: (key: string, d?: unknown) => (typeof d === 'string' ? d : key) }));
vi.mock('next-i18next', () => ({ useTranslation: () => i18n }));
vi.mock('cookies-next', () => ({ getCookie: vi.fn(), setCookie: vi.fn(), deleteCookie: vi.fn() }));

const h = vi.hoisted(() => ({ getOrCreate: vi.fn(), sendMessage: vi.fn(), listInstances: vi.fn() }));
vi.mock('@/lib/services/chat.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/services/chat.service')>()),
  ChatService: {
    getOrCreateInstance: h.getOrCreate,
    listInstances: h.listInstances,
    listMessages: async () => [],
    sendMessage: h.sendMessage,
  },
}));

import GenericChatWidget from '../GenericChatWidget';

const instance = (letter: 'A' | 'B') => ({
  id: `ci_${letter}`, widgetInstanceId: `w_${letter}`, title: `Conversa ${letter}`, type: 'GENERIC', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
});
let bFails = true;

const field = () => screen.getByLabelText('Mensagem') as HTMLTextAreaElement;
const sendButton = () => screen.getByRole('button', { name: 'Enviar' });
const sentTo = () => h.sendMessage.mock.calls.map(([body]) => (body as { chatInstanceId: string }).chatInstanceId);

/** Abre a lista pelo título do topo e escolhe a conversa pelo nome. */
async function choose(title: string) {
  await act(async () => { fireEvent.click(screen.getAllByRole('button')[0]); });
  const options = await screen.findAllByText(title);
  await act(async () => { fireEvent.click(options[options.length - 1]); });
}

/** A aberta, B escolhida e recusada pelo servidor. */
async function openAThenFailB() {
  render(<GenericChatWidget id="w_A" />);
  await waitFor(() => expect(field()).toBeEnabled());
  await choose('Conversa B');
  await screen.findByText('servidor fora do ar');
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  Element.prototype.scrollIntoView = vi.fn();
  bFails = true;
  h.listInstances.mockResolvedValue([instance('A'), instance('B')]);
  h.sendMessage.mockResolvedValue({ answer: 'ok' });
  h.getOrCreate.mockImplementation(async ({ widgetInstanceId }: { widgetInstanceId: string }) => {
    if (widgetInstanceId === 'w_B' && bFails) throw new Error('servidor fora do ar');
    return instance(widgetInstanceId === 'w_B' ? 'B' : 'A');
  });
});

describe('GenericChatWidget: falha ao abrir a conversa escolhida', () => {
  it('com B em erro, nada é enviado para A e o texto digitado continua no campo', async () => {
    await openAThenFailB();

    fireEvent.change(field(), { target: { value: 'só para B' } });
    await act(async () => { fireEvent.keyDown(field(), { key: 'Enter' }); });
    await act(async () => { fireEvent.click(sendButton()); });

    expect(sentTo()).toEqual([]);
    expect(field().value).toBe('só para B');
    expect(sendButton()).toBeDisabled();
  });

  it('escolher B de novo refaz o pedido, e o texto guardado vai para B', async () => {
    await openAThenFailB();
    fireEvent.change(field(), { target: { value: 'só para B' } });

    bFails = false;
    await choose('Conversa B');
    await waitFor(() => expect(sendButton()).toBeEnabled());
    expect(screen.queryByText('servidor fora do ar')).not.toBeInTheDocument();
    await act(async () => { fireEvent.click(sendButton()); });

    expect(sentTo()).toEqual(['ci_B']);
    expect(field().value).toBe('');
  });

  it('voltar para A reabre A, e só então a mensagem vai para A', async () => {
    await openAThenFailB();

    await choose('Conversa A');
    await waitFor(() => expect(field()).toBeEnabled());
    expect(screen.queryByText('servidor fora do ar')).not.toBeInTheDocument();
    fireEvent.change(field(), { target: { value: 'agora para A' } });
    await act(async () => { fireEvent.click(sendButton()); });

    expect(sentTo()).toEqual(['ci_A']);
  });

  it('escolher de novo a conversa que já está aberta não a recarrega', async () => {
    render(<GenericChatWidget id="w_A" />);
    await waitFor(() => expect(field()).toBeEnabled());

    await choose('Conversa A');

    expect(h.getOrCreate).toHaveBeenCalledTimes(1);
  });
});
