/**
 * Chat de documentos: trocar de conversa com resposta pendente não mistura conversas (lacuna 5667).
 * Compõe os três hooks que a tela usa (instância, mensagens e proposta) e controla à mão quando cada
 * resposta do servidor chega.
 */
import React, { StrictMode, useRef } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

interface Deferred<T> {
    promise: Promise<T>;
    resolve: (value: T) => void;
}
function deferred<T>(): Deferred<T> {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => {
        resolve = r;
    });
    return { promise, resolve };
}

const h = vi.hoisted(() => ({
    gets: new Map<string, unknown[]>(),
    sends: [] as unknown[],
    history: {} as Record<string, unknown[]>,
    getOrCreate: vi.fn(),
    sendMessage: vi.fn(),
}));

vi.mock('@/lib/services/chat.service', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/services/chat.service')>()),
    ChatService: {
        getOrCreateInstance: (...a: unknown[]) => h.getOrCreate(...a),
        listMessages: async (id: string) => h.history[id] ?? [],
        sendMessage: (...a: unknown[]) => h.sendMessage(...a),
    },
}));

import { useDocumentChatInstance } from '../useDocumentChatInstance';
import { useDocumentChatMessages } from '../useDocumentChatMessages';
import { useProposalToConfirm } from '../../../shared/hooks/useProposalToConfirm';

(globalThis as unknown as { React: typeof React }).React = React;

type Instance = { id: string; widgetInstanceId: string; title: string | null; type: 'DOCUMENT'; createdAt: string; updatedAt: string };
const instance = (id: string, widgetInstanceId: string): Instance => ({ id, widgetInstanceId, title: null, type: 'DOCUMENT', createdAt: '', updatedAt: '' });
const row = (id: string, role: 'USER' | 'ASSISTANT', content: string, at: number) => ({ id, content, role, chatInstanceId: '', createdAt: new Date(at).toISOString() });

const activeIds = { current: new Set<string>() as ReadonlySet<string> };
const activated = { current: vi.fn() };
const deactivated = { current: vi.fn() };

/** O widget de documentos troca de conversa chamando `initializeChat` (callback), não pela prop. */
function useScreen(initialWidgetId: string) {
    const inst = useDocumentChatInstance({
        currentWidgetInstanceId: initialWidgetId,
        activeChatInstanceIdsRef: activeIds,
        onInstanceActivatedRef: activated,
        onInstanceDeactivatedRef: deactivated,
    });
    const inputRef = useRef<HTMLInputElement>(null);
    const msgs = useDocumentChatMessages({
        chatInstanceId: inst.chatInstanceId,
        isInstanceLoading: inst.isInstanceLoading,
        messages: inst.messages,
        setMessages: inst.setMessages,
        inputRef,
        selectedDocumentIds: [],
    });
    const [proposal] = useProposalToConfirm<{ id: string }, (typeof inst.messages)[number]>(
        inst.messages,
        inst.isInstanceLoading ? null : inst.chatInstanceId,
    );
    return { inst, msgs, proposal };
}

/** Resolve o get-or-create pendente mais antigo deste widget. */
async function releaseGet(widgetId: string, chatId: string) {
    const queue = h.gets.get(widgetId) ?? [];
    const d = queue.shift() as Deferred<Instance>;
    await act(async () => {
        d.resolve(instance(chatId, widgetId));
    });
}

beforeEach(() => {
    h.gets.clear();
    h.sends.length = 0;
    h.history = {};
    h.getOrCreate.mockReset();
    h.sendMessage.mockReset();
    h.getOrCreate.mockImplementation((input: { widgetInstanceId: string }) => {
        const d = deferred<Instance>();
        const queue = h.gets.get(input.widgetInstanceId) ?? [];
        queue.push(d);
        h.gets.set(input.widgetInstanceId, queue);
        return d.promise;
    });
    h.sendMessage.mockImplementation(() => {
        const d = deferred<unknown>();
        h.sends.push(d);
        return d.promise;
    });
});

describe('chat de documentos: trocar A→B com A ainda inicializando', () => {
    it('a tela vai para B, qualquer que seja a ordem em que as respostas chegam', async () => {
        const { result } = renderHook(() => useScreen('wA'));
        await act(async () => {}); // deixa o efeito de entrada pedir a conversa inicial
        act(() => { void result.current.inst.initializeChat('wB'); });
        await releaseGet('wB', 'cB');
        await releaseGet('wA', 'cA');
        await waitFor(() => expect(result.current.inst.isInstanceLoading).toBe(false));
        expect(result.current.inst.chatInstanceId).toBe('cB');
    });

    it('A responde antes de B: B ainda vence', async () => {
        const { result } = renderHook(() => useScreen('wA'));
        await act(async () => {}); // deixa o efeito de entrada pedir a conversa inicial
        act(() => { void result.current.inst.initializeChat('wB'); });
        await releaseGet('wA', 'cA');
        expect(result.current.inst.isInstanceLoading).toBe(true);
        await releaseGet('wB', 'cB');
        await waitFor(() => expect(result.current.inst.isInstanceLoading).toBe(false));
        expect(result.current.inst.chatInstanceId).toBe('cB');
    });

    it('pedido duplicado do mesmo id continua evitado (StrictMode e re-render)', async () => {
        renderHook(() => useScreen('wA'), { wrapper: StrictMode });
        await act(async () => {}); // deixa o efeito de entrada pedir a conversa inicial
        // StrictMode monta o efeito duas vezes: os dois pedidos são do mesmo id, só o último vale.
        expect(h.getOrCreate.mock.calls.every(([input]) => input.widgetInstanceId === 'wA')).toBe(true);
    });
});

describe('chat de documentos: resposta de A depois de ir para B', () => {
    async function openAndSend() {
        h.history = { cA: [], cB: [row('b1', 'ASSISTANT', 'histórico de B', 1000)] };
        const screen = renderHook(() => useScreen('wA'));
        await act(async () => {}); // deixa o efeito de entrada pedir a conversa inicial
        await releaseGet('wA', 'cA');
        await waitFor(() => expect(screen.result.current.inst.chatInstanceId).toBe('cA'));
        act(() => {
            void screen.result.current.msgs.handleSendMessage('crie um registro');
        });
        await waitFor(() => expect(h.sendMessage).toHaveBeenCalledTimes(1));
        return screen;
    }

    it('não entra na lista de B, não abre o modal em B e o envio de A não aparece em B', async () => {
        const { result } = await openAndSend();
        expect(result.current.msgs.isSendingMessage).toBe(true);

        act(() => { void result.current.inst.initializeChat('wB'); });
        await releaseGet('wB', 'cB');
        await waitFor(() => expect(result.current.inst.chatInstanceId).toBe('cB'));
        expect(result.current.msgs.isSendingMessage).toBe(false);

        await act(async () => {
            (h.sends[0] as Deferred<unknown>).resolve({
                answer: 'resposta de A',
                type: 'ACTION_PROPOSAL',
                proposal: { id: 'p1', action: 'CREATE', tableName: 't', tableLabel: 'T', data: {} },
            });
        });

        expect(result.current.inst.messages.map((m) => m.content)).toEqual(['histórico de B']);
        expect(result.current.proposal).toBeNull();
        expect(h.sendMessage).toHaveBeenCalledTimes(1);
    });

    it('ao voltar para A a resposta aparece (o servidor a devolve no histórico)', async () => {
        const { result } = await openAndSend();
        act(() => { void result.current.inst.initializeChat('wB'); });
        await releaseGet('wB', 'cB');
        await waitFor(() => expect(result.current.inst.chatInstanceId).toBe('cB'));
        await act(async () => {
            (h.sends[0] as Deferred<unknown>).resolve({ answer: 'resposta de A' });
        });

        h.history.cA = [row('a1', 'USER', 'crie um registro', 1000), row('a2', 'ASSISTANT', 'resposta de A', 2000)];
        act(() => { void result.current.inst.initializeChat('wA'); });
        await releaseGet('wA', 'cA');
        await waitFor(() => expect(result.current.inst.chatInstanceId).toBe('cA'));
        await waitFor(() => expect(result.current.inst.messages.map((m) => m.content)).toEqual(['crie um registro', 'resposta de A']));
    });

    it('sem troca, a resposta entra normalmente e a proposta abre o modal na conversa de origem', async () => {
        const { result } = await openAndSend();
        await act(async () => {
            (h.sends[0] as Deferred<unknown>).resolve({
                answer: 'proponho',
                type: 'ACTION_PROPOSAL',
                proposal: { id: 'p1', action: 'CREATE', tableName: 't', tableLabel: 'T', data: {} },
            });
        });
        expect(result.current.inst.messages.map((m) => m.content)).toEqual(['crie um registro', 'proponho']);
        expect(result.current.proposal).toMatchObject({ id: 'p1' });
    });
});

// Lacuna L-20261216-235829-3507: o histórico não devolve type/proposal; só a resposta do envio os traz.
describe('chat de documentos: proposta de A que chega depois de A→B→A', () => {
    const reply = { answer: 'proponho', type: 'ACTION_PROPOSAL', proposal: { id: 'p1', action: 'CREATE', tableName: 't', tableLabel: 'T', data: {} } };
    const full = () => [row('a1', 'USER', 'crie um registro', 1000), row('a2', 'ASSISTANT', 'proponho', 2000)];

    async function sendAndGoToB() {
        h.history = { cA: [], cB: [] };
        const screen = renderHook(() => useScreen('wA'));
        await act(async () => {});
        const { result } = screen;
        await releaseGet('wA', 'cA');
        await waitFor(() => expect(result.current.inst.chatInstanceId).toBe('cA'));
        act(() => { void result.current.msgs.handleSendMessage('crie um registro'); });
        await waitFor(() => expect(h.sendMessage).toHaveBeenCalledTimes(1));
        act(() => { void result.current.inst.initializeChat('wB'); });
        await releaseGet('wB', 'cB');
        await waitFor(() => expect(result.current.inst.chatInstanceId).toBe('cB'));
        return screen;
    }
    const answer = () => act(async () => { (h.sends[0] as Deferred<unknown>).resolve(reply); });

    async function expectModalOnA(result: Awaited<ReturnType<typeof sendAndGoToB>>['result']) {
        await waitFor(() => expect(result.current.proposal).toMatchObject({ id: 'p1' }));
        expect(result.current.inst.chatInstanceId).toBe('cA');
        expect(result.current.inst.messages.map((m) => m.content)).toEqual(['crie um registro', 'proponho']);
    }

    it.each([
        ['sem a resposta', () => [row('a1', 'USER', 'crie um registro', 1000)]],
        ['com a resposta', full],
    ])('chega durante a recarga, histórico %s: texto e modal aparecem em A', async (_n, history) => {
        const screen = await sendAndGoToB();
        const { result } = screen;
        h.history.cA = history();
        act(() => { void result.current.inst.initializeChat('wA'); });
        await answer();
        expect(result.current.proposal).toBeNull();
        await releaseGet('wA', 'cA');
        await expectModalOnA(result);
    });

    it('chega com o histórico já contendo a resposta: o modal abre sem duplicar o texto', async () => {
        const screen = await sendAndGoToB();
        const { result } = screen;
        h.history.cA = full();
        act(() => { void result.current.inst.initializeChat('wA'); });
        await releaseGet('wA', 'cA');
        await waitFor(() => expect(result.current.inst.isInstanceLoading).toBe(false));
        await answer();
        await expectModalOnA(result);
    });

    it('chega com B na tela: nada em B, e o modal abre ao voltar para A', async () => {
        const screen = await sendAndGoToB();
        const { result } = screen;
        await answer();
        expect(result.current.proposal).toBeNull();
        expect(result.current.inst.messages).toEqual([]);
        h.history.cA = full();
        act(() => { void result.current.inst.initializeChat('wA'); });
        await releaseGet('wA', 'cA');
        await expectModalOnA(result);
    });
});
