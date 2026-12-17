import { useState, useEffect, useCallback, useRef } from 'react';
import { ChatApiError, ChatService } from '@/lib/services/chat.service';

// Shared types for both Document and Generic chats
export interface ChatInstance {
    id: string;
    widgetInstanceId: string;
    title: string | null;
    type: 'DOCUMENT' | 'GENERIC';
    createdAt: string;
    updatedAt: string;
}

export interface BackendMessage {
    id: string;
    content: string;
    role: 'USER' | 'ASSISTANT';
    chatInstanceId: string;
    createdAt: string;
    metadata?: Record<string, unknown>; // Para armazenar metadados da proposta se necessário
}

export interface Message {
    id?: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
    timestamp?: number;
    type?: 'TEXT' | 'ACTION_PROPOSAL';
    proposal?: {
        id: string;
        action: 'CREATE' | 'UPDATE' | 'DELETE';
        tableName: string;
        tableLabel: string;
        data: Record<string, unknown>;
    };
}

export interface UseChatInstanceProps {
    chatType: 'DOCUMENT' | 'GENERIC';
    currentWidgetInstanceId: string | null;
}

export interface UseChatInstanceReturn {
    chatInstanceId: string | null;
    chatTitle: string | null;
    setChatTitle: React.Dispatch<React.SetStateAction<string | null>>;
    messages: Message[];
    setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
    isInstanceLoading: boolean;
    errorInstance: string | null;
    initializeChat: (widgetId: string) => Promise<void>;
}

const DEBUG = true;
function log(...args: unknown[]) {
    if (DEBUG) console.log('[useChatInstance]', ...args);
}

/**
 * Hook simplificado para gerenciar instâncias de chat.
 * Usa o endpoint getOrCreate para evitar duplicatas.
 *
 * Cada pedido de conversa recebe um número de sequência; só o último pedido pode gravar estado. A resposta
 * atrasada de uma conversa anterior é descartada (antes, trocar A→B com A ainda carregando era ignorado).
 */
export function useChatInstance({
    chatType,
    currentWidgetInstanceId,
}: UseChatInstanceProps): UseChatInstanceReturn {
    const [chatInstanceId, setChatInstanceId] = useState<string | null>(null);
    const [chatTitle, setChatTitle] = useState<string | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [isInstanceLoading, setIsInstanceLoading] = useState<boolean>(currentWidgetInstanceId !== null);
    const [errorInstance, setErrorInstance] = useState<string | null>(null);
    const [seenWidgetId, setSeenWidgetId] = useState<string | null>(currentWidgetInstanceId);

    // Refs: último pedido válido, id em voo e último id já carregado (evitam pedido duplicado).
    const requestSeqRef = useRef(0);
    const inFlightIdRef = useRef<string | null>(null);
    const lastInitializedIdRef = useRef<string | null>(null);

    // Troca de conversa pela prop: zera o estado no próprio render (padrão "ajustar o estado quando a entrada muda").
    if (seenWidgetId !== currentWidgetInstanceId) {
        setSeenWidgetId(currentWidgetInstanceId);
        if (currentWidgetInstanceId) {
            setIsInstanceLoading(true);
            setMessages([]);
            setErrorInstance(null);
            setChatTitle(null);
        }
    }

    // Busca a conversa e o histórico. Só grava estado em callbacks, e só se este ainda for o último pedido.
    const loadChat = useCallback(function loadChat(widgetIdToInitialize: string): Promise<void> {
        const seq = ++requestSeqRef.current;
        const isCurrent = () => seq === requestSeqRef.current;
        inFlightIdRef.current = widgetIdToInitialize;
        lastInitializedIdRef.current = null;

        log('🚀 Iniciando chat com widgetId:', widgetIdToInitialize, 'type:', chatType);

        return ChatService.getOrCreateInstance<ChatInstance>({
            widgetInstanceId: widgetIdToInitialize,
            type: chatType,
        })
            .catch((requestError: unknown): never => {
                // Este hook mostra só o status, nunca a message do servidor.
                if (requestError instanceof ChatApiError && requestError.status !== undefined) {
                    log('❌ Erro na resposta:', requestError.status, requestError.serverMessage);
                    throw new Error(`Failed to get/create chat instance (status ${requestError.status})`);
                }
                throw requestError;
            })
            .then((instance) => {
                if (!isCurrent()) {
                    log('⏭️ Resposta atrasada descartada:', widgetIdToInitialize);
                    return undefined;
                }
                log('✅ Instância recebida:', {
                    id: instance.id,
                    widgetInstanceId: instance.widgetInstanceId,
                    title: instance.title,
                });
                lastInitializedIdRef.current = widgetIdToInitialize;
                setChatInstanceId(instance.id);
                setChatTitle(instance.title);

                // Carrega mensagens existentes. Falha não vira erro na UI, só log.
                return ChatService.listMessages<BackendMessage>(instance.id).then(
                    (backendMessages) => {
                        if (!isCurrent()) return;
                        log('📨 Mensagens carregadas:', backendMessages.length);
                        const formattedMessages: Message[] = backendMessages.map((bm) => ({
                            id: bm.id,
                            role: bm.role.toLowerCase() as 'user' | 'assistant',
                            content: bm.content,
                            timestamp: new Date(bm.createdAt).getTime(),
                        }));
                        formattedMessages.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
                        setMessages(formattedMessages);
                    },
                    (error: unknown) => {
                        log('⚠️ Erro ao carregar mensagens:', error);
                    },
                );
            })
            .catch((err: unknown) => {
                if (!isCurrent()) return;
                log('❌ Erro ao inicializar:', err);
                // Sem a conversa pedida não há conversa ativa: manter a anterior mandaria o texto para ela.
                setChatInstanceId(null);
                setErrorInstance(err instanceof Error ? err.message : 'Falha ao inicializar o chat.');
            })
            .finally(() => {
                if (!isCurrent()) return;
                inFlightIdRef.current = null;
                setIsInstanceLoading(false);
            });
    }, [chatType]);

    // Ignora o pedido igual ao que já está em voo ou já carregado (StrictMode, efeito + callback).
    const startLoad = useCallback(function startLoad(widgetId: string): Promise<void> {
        if (widgetId === inFlightIdRef.current || widgetId === lastInitializedIdRef.current) {
            log('⚠️ Mesmo ID já inicializado ou em andamento, ignorando:', widgetId);
            return Promise.resolve();
        }
        return loadChat(widgetId);
    }, [loadChat]);

    // Chamada direta (troca por callback): zera o estado e pede a conversa. Um pedido novo vence o anterior em voo.
    const initializeChat = useCallback(function initializeChat(widgetIdToInitialize: string): Promise<void> {
        if (widgetIdToInitialize === inFlightIdRef.current || widgetIdToInitialize === lastInitializedIdRef.current) {
            log('⚠️ Mesmo ID já inicializado ou em andamento, ignorando:', widgetIdToInitialize);
            return Promise.resolve();
        }
        setIsInstanceLoading(true);
        setMessages([]);
        setErrorInstance(null);
        setChatTitle(null);
        return loadChat(widgetIdToInitialize);
    }, [loadChat]);

    // Inicializa quando o widgetInstanceId muda
    useEffect(function initializeChatOnWidgetIdChange() {
        if (currentWidgetInstanceId) {
            log('📌 useEffect disparado com widgetId:', currentWidgetInstanceId);
            void startLoad(currentWidgetInstanceId);
        }
    }, [currentWidgetInstanceId, startLoad]);

    return {
        chatInstanceId,
        chatTitle,
        setChatTitle,
        messages,
        setMessages,
        isInstanceLoading,
        errorInstance,
        initializeChat,
    };
}
