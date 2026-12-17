import { useState, useCallback, useEffect, useRef } from 'react';
import { useLatestRef } from '@/lib/hooks/useLatestRef';
import { Message, BackendMessage, ChatProposal } from '../types/chat.types';
import { ChatService } from '@/lib/services/chat.service';

/** Reply payload of POST /chat as this hook reads it. */
interface ChatReply {
  response?: string;
  answer?: string;
  content?: string;
  type?: 'TEXT' | 'ACTION_PROPOSAL';
  proposal?: ChatProposal;
}

const SCROLL_BEHAVIOR = 'smooth' as const;

/**
 * Props para o hook useChatMessages.
 */
interface UseChatMessagesProps {
  chatInstanceId: string | null;
  isInstanceLoading: boolean;
  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  inputRef: React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  selectedDocumentIds: string[];
}

/**
 * Valores retornados pelo hook useChatMessages.
 */
interface UseChatMessagesReturn {
  /** Função para processar e enviar uma nova mensagem. Recebe o valor do input. */
  handleSendMessage: (inputValue: string, confirmedProposalId?: string) => Promise<void>;
  /** Booleano indicando se uma mensagem está atualmente sendo enviada. */
  isSendingMessage: boolean;
  /** Mensagem de erro relacionada ao envio da última mensagem. Null se não houver erro. */
  sendMessageError: string | null;
  /** Função para limpar o `sendMessageError`. */
  clearSendMessageError: () => void;
  /** Ref para ser anexado ao final da lista de mensagens para habilitar o scroll automático. */
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
}

/**
 * Hook customizado para gerenciar o envio de mensagens e o comportamento de scroll em um chat.
 * Responsabilidades:
 * - Enviar uma nova mensagem para o backend.
 * - Atualizar optimisticamente a lista de mensagens com a mensagem do usuário.
 * - Adicionar a resposta do assistente (ou erro) à lista de mensagens.
 * - Gerenciar o estado de carregamento (`isSendingMessage`) e erro (`sendMessageError`) do envio.
 * - Lidar com o scroll automático para a última mensagem.
 */
export function useChatMessages({
  chatInstanceId,
  isInstanceLoading,
  messages,
  setMessages,
  inputRef,
  selectedDocumentIds,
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

  /**
   * Rola a visão para o final da lista de mensagens.
   */
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: SCROLL_BEHAVIOR });
  }, []);

  // Efeito para rolar para baixo quando novas mensagens são adicionadas.
  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  /**
   * Limpa qualquer erro de envio de mensagem armazenado.
   */
  const clearSendMessageError = useCallback(() => {
    setSendError(null);
  }, []);

  /**
   * Processa e envia uma mensagem do usuário.
   * Adiciona a mensagem do usuário à UI optimisticamente, envia para a API,
   * e então adiciona a resposta do assistente ou uma mensagem de erro.
   */
  const handleSendMessage = useCallback(async function handleSendMessage(inputValue: string, confirmedProposalId?: string) {
    const trimmedInput = inputValue.trim();
    // Não envia se não houver input (nem proposta a confirmar), se já estiver enviando, ou se a instância não estiver pronta.
    if ((!trimmedInput && !confirmedProposalId) || isSendingMessage || !chatInstanceId || isInstanceLoading) return;

    // Safeguard: Prevent sending if chatInstanceId looks like a temporary frontend ID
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
      // Rejects with the server `message`, or `Falha ao enviar mensagem (status N)`.
      // The service unwraps { success, data } and falls back to the raw body.
      const payload = await ChatService.sendMessage<ChatReply>({
        query: confirmedProposalId ? (trimmedInput || '[Confirmado]') : trimmedInput,
        chatInstanceId: chatInstanceId,
        documentIds: selectedDocumentIds,
        confirmedProposalId,
      });
      const responseContent = payload.response || payload.answer || payload.content || 'Não foi possível obter uma resposta';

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
      inputRef.current?.focus(); // Foca o input após o término do envio (sucesso ou falha).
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