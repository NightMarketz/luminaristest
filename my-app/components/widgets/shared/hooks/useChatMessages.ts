import { useState, useCallback, useEffect, useRef } from 'react';
import { useLatestRef } from '@/lib/hooks/useLatestRef';
import { Message, BackendMessage } from './useChatInstance';
import { ChatService } from '@/lib/services/chat.service';

/** Reply payload of POST /chat as this hook reads it. */
interface ChatReply {
    answer?: string;
    content?: string;
    response?: string;
    type?: Message['type'];
    proposal?: Message['proposal'];
}

const SCROLL_BEHAVIOR = 'smooth' as const;

/**
 * Props para o hook useChatMessages.
 */
export interface UseChatMessagesProps {
    chatInstanceId: string | null;
    isInstanceLoading: boolean;
    messages: Message[];
    setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
    inputRef: React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
    /** IDs dos documentos selecionados (apenas para DOCUMENT chat) */
    selectedDocumentIds?: string[];
}

/**
 * Valores retornados pelo hook useChatMessages.
 */
export interface UseChatMessagesReturn {
    handleSendMessage: (inputValue: string, confirmedProposalId?: string) => Promise<void>;
    isSendingMessage: boolean;
    sendMessageError: string | null;
    clearSendMessageError: () => void;
    messagesEndRef: React.RefObject<HTMLDivElement | null>;
}

/**
 * Hook compartilhado para gerenciar envio de mensagens.
 * Funciona para ambos DOCUMENT (com documentIds) e GENERIC (sem documentIds) chats.
 */
export function useChatMessages({
    chatInstanceId,
    isInstanceLoading,
    messages,
    setMessages,
    inputRef,
    selectedDocumentIds = [], // Default vazio para GenericChat
}: UseChatMessagesProps): UseChatMessagesReturn {
    // Envio e erro pertencem à conversa que enviou: trocar de conversa não mostra o envio/erro de outra.
    const [sendingIds, setSendingIds] = useState<string[]>([]);
    const [sendError, setSendError] = useState<{ chatId: string; message: string } | null>(null);
    const currentChatIdRef = useLatestRef(chatInstanceId);
    const isLoadingRef = useLatestRef(isInstanceLoading);
    // A tela mostra a conversa `sentChatId` agora? Durante a troca (carregando) ainda não.
    const isStillShowing = useCallback((sentChatId: string) => currentChatIdRef.current === sentChatId && !isLoadingRef.current, [currentChatIdRef, isLoadingRef]);
    const isSendingMessage = chatInstanceId !== null && sendingIds.includes(chatInstanceId);
    const sendMessageError = sendError !== null && sendError.chatId === chatInstanceId ? sendError.message : null;
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const scrollToBottom = useCallback(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: SCROLL_BEHAVIOR });
    }, []);

    useEffect(() => {
        scrollToBottom();
    }, [messages, scrollToBottom]);

    const clearSendMessageError = useCallback(() => {
        setSendError(null);
    }, []);

    const handleSendMessage = useCallback(async function handleSendMessage(inputValue: string, confirmedProposalId?: string) {
        const trimmedInput = inputValue.trim();
        if (!trimmedInput && !confirmedProposalId) return;
        if (isSendingMessage || !chatInstanceId || isInstanceLoading) return;

        // Prevent sending with temporary IDs
        if (chatInstanceId.startsWith('new-chat-')) {
            console.error('Attempted to send message with a temporary new chat ID:', chatInstanceId);
            const tempIdError = 'Ainda configurando o novo chat. Por favor, aguarde um momento e tente novamente.';
            setSendError({ chatId: chatInstanceId, message: tempIdError });
            setMessages(prevMessages => [...prevMessages, { role: 'assistant', content: `Erro: ${tempIdError}` }]);
            inputRef.current?.focus();
            return;
        }

        const newUserMessage: Message = {
            role: 'user',
            content: trimmedInput,
            timestamp: Date.now(),
        };

        setMessages(prevMessages => [...prevMessages, newUserMessage]);
        setSendingIds(prev => [...prev, chatInstanceId]);
        setSendError(prev => (prev?.chatId === chatInstanceId ? null : prev));

        try {
            // Send to the chat API. The server persists both the user message and the assistant reply.
            // If there are no documentIds, the backend answers directly with the LLM.
            // Rejects with the server `message`, or `Falha ao enviar mensagem (status N)`; the service
            // unwraps { success, data } and falls back to the raw body.
            const payload = await ChatService.sendMessage<ChatReply>({
                query: confirmedProposalId ? (trimmedInput || '[Confirmado]') : trimmedInput,
                chatInstanceId: chatInstanceId,
                documentIds: selectedDocumentIds.length > 0 ? selectedDocumentIds : undefined,
                confirmedProposalId,
            });
            const responseContent = payload.answer || payload.content || payload.response || 'Não foi possível obter uma resposta';

            const assistantMessage: Message = {
                role: 'assistant',
                content: responseContent,
                timestamp: Date.now(),
                type: payload.type,
                proposal: payload.proposal,
            };
            // Resposta tardia: se a tela já mostra outra conversa, descarta (o servidor guardou a resposta; ao voltar ela vem do histórico).
            if (isStillShowing(chatInstanceId)) {
                setMessages(prevMessages => {
                    const last = prevMessages[prevMessages.length - 1];
                    // Ida e volta A→B→A: o histórico recarregado pode já trazer esta resposta.
                    if (last?.role === 'assistant' && last.content === assistantMessage.content) return prevMessages;
                    return [...prevMessages, assistantMessage];
                });
            }
        } catch (error: unknown) {
            const errorMessageContent = `Erro: ${error instanceof Error ? error.message : error || 'Não foi possível enviar a mensagem.'}`;
            const networkErrorMessage: Message = {
                role: 'assistant',
                content: errorMessageContent,
            };
            if (isStillShowing(chatInstanceId)) {
                setMessages(prevMessages => [...prevMessages, networkErrorMessage]);
            }
            setSendError({ chatId: chatInstanceId, message: error instanceof Error ? error.message : errorMessageContent });
        } finally {
            setSendingIds(prev => {
                const at = prev.indexOf(chatInstanceId);
                return at === -1 ? prev : [...prev.slice(0, at), ...prev.slice(at + 1)];
            });
            inputRef.current?.focus();
        }
    }, [chatInstanceId, isInstanceLoading, setMessages, inputRef, selectedDocumentIds, isStillShowing]);

    return {
        handleSendMessage,
        isSendingMessage,
        sendMessageError,
        clearSendMessageError,
        messagesEndRef,
    };
}
