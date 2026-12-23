/**
 * Chat de documentos: mesmo caso do chat geral (L-20261216-235829-21c7). A está aberta, B falha ao abrir.
 * Aqui o campo e o botão já ficam desligados enquanto B está em erro; o teste protege esse comportamento.
 * Usa a tela e os hooks reais; só o serviço, os cookies, a tradução e o seletor de documentos são falsos.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

const i18n = vi.hoisted(() => ({ t: (key: string, d?: unknown) => (typeof d === 'string' ? d : key) }));
vi.mock('next-i18next', () => ({ useTranslation: () => i18n }));
vi.mock('cookies-next', () => ({ getCookie: vi.fn(), setCookie: vi.fn(), deleteCookie: vi.fn() }));
vi.mock('../components/DocumentSelector', () => ({ DocumentSelector: () => null }));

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

import DocumentChatWidget from '../components/DocumentChatWidget';

const instance = (letter: 'A' | 'B') => ({
  id: `ci_${letter}`, widgetInstanceId: `w_${letter}`, title: `Conversa ${letter}`, type: 'DOCUMENT', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
});
let bFails = true;

const field = () => screen.getByLabelText('Message input') as HTMLTextAreaElement;
const sendButton = () => screen.getByRole('button', { name: 'Send message' });
const sentTo = () => h.sendMessage.mock.calls.map(([body]) => (body as { chatInstanceId: string }).chatInstanceId);

async function choose(title: string) {
  await act(async () => { fireEvent.click(screen.getAllByRole('button')[0]); });
  const options = await screen.findAllByText(title);
  await act(async () => { fireEvent.click(options[options.length - 1]); });
}

/** A aberta com um texto no campo, B escolhida e recusada pelo servidor. */
async function openAThenFailB() {
  render(<DocumentChatWidget id="w_A" onInstanceActivated={vi.fn()} onInstanceDeactivated={vi.fn()} activeChatInstanceIds={new Set()} />);
  await waitFor(() => expect(field()).toBeEnabled());
  fireEvent.change(field(), { target: { value: 'rascunho' } });
  await choose('Conversa B');
  await screen.findByText('Erro: servidor fora do ar');
}

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  bFails = true;
  h.listInstances.mockResolvedValue([instance('A'), instance('B')]);
  h.sendMessage.mockResolvedValue({ answer: 'ok' });
  h.getOrCreate.mockImplementation(async ({ widgetInstanceId }: { widgetInstanceId: string }) => {
    if (widgetInstanceId === 'w_B' && bFails) throw new Error('servidor fora do ar');
    return instance(widgetInstanceId === 'w_B' ? 'B' : 'A');
  });
});

describe('DocumentChatWidget: falha ao abrir a conversa escolhida', () => {
  it('com B em erro, o campo e o botão ficam desligados, nada vai para A e o texto continua lá', async () => {
    await openAThenFailB();

    expect(field()).toBeDisabled();
    expect(sendButton()).toBeDisabled();
    await act(async () => { fireEvent.click(sendButton()); });

    expect(sentTo()).toEqual([]);
    expect(field().value).toBe('rascunho');
  });

  it.each([['B', 'ci_B'], ['A', 'ci_A']] as const)('escolher %s depois da falha reabre a conversa e envia para ela', async (letter, id) => {
    await openAThenFailB();

    bFails = false;
    await choose(`Conversa ${letter}`);
    await waitFor(() => expect(sendButton()).toBeEnabled(), { timeout: 7000 });
    await act(async () => { fireEvent.click(sendButton()); });

    expect(sentTo()).toEqual([id]);
  }, 10000);
});
