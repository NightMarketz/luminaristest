import { useState, useEffect, useCallback, useRef } from 'react';
import { ChatInstance, BackendMessage, Message } from '../types/chat.types'; // Updated import
import { ChatApiError, ChatService } from '@/lib/services/chat.service';
import { useLatestRequest } from '@/lib/hooks/useLatestRequest';
// Importação de persistência de chat removida

/**
 * Props para o hook useDocumentChatInstance.
 */
interface UseChatInstanceProps {
  /** ID da instância do widget atual à qual este chat está associado. */
  currentWidgetInstanceId: string | null;
  /** Ref para um Set contendo os IDs de todas as instâncias de chat ativas em outros widgets. Usado para detectar duplicatas. */
  activeChatInstanceIdsRef: React.RefObject<ReadonlySet<string>>;
  /** Callback invocado quando uma nova instância de chat é ativada por este hook. */
  onInstanceActivatedRef: React.RefObject<(chatInstanceId: string) => void>;
  /** Callback invocado quando a instância de chat previamente ativa deste widget é desativada (ex: ao trocar de chat). */
  onInstanceDeactivatedRef: React.RefObject<(chatInstanceId: string) => void>;
}

/**
 * Valores retornados pelo hook useDocumentChatInstance.
 */
interface UseChatInstanceReturn {
  /** ID da instância de chat atualmente carregada. Null se nenhuma estiver carregada ou durante o carregamento inicial. */
  chatInstanceId: string | null;
  /** ID da conversa aberta de fato: null enquanto a conversa pedida não chegou (`chatInstanceId` ainda é o da anterior). */
  openChatInstanceId: string | null;
  /** Título da instância de chat atual. */
  chatTitle: string | null;
  /** Função para definir o título da instância de chat (usado para atualizações otimistas ou externas). */
  setChatTitle: React.Dispatch<React.SetStateAction<string | null>>;
  /** Array de mensagens para a instância de chat atual. */
  messages: Message[];
  /** Função para definir as mensagens (usado para atualizações otimistas ou externas). */
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  /** Booleano indicando se a instância de chat está atualmente carregando. */
  isInstanceLoading: boolean;
  /** Mensagem de erro relacionada ao carregamento ou gerenciamento da instância. Null se não houver erro. */
  errorInstance: string | null;
  /** Booleano indicando se a instância de chat carregada é uma duplicata de uma já ativa em outro widget. */
  isDuplicateInstance: boolean;
  /** Função para inicializar/carregar uma instância de chat para um dado widgetId. Usada para carregar o chat inicial ou trocar de chat. */
  initializeChat: (widgetId: string) => Promise<void>;
  /** Função para resetar o estado da instância de chat. */
  resetChat: () => void;
}

/**
 * Hook customizado para gerenciar o ciclo de vida de uma instância de chat.
 * Responsável por:
 * - Buscar ou criar uma instância de chat (`ChatInstance`) para um `widgetInstanceId`.
 * - Carregar as mensagens (`ChatMessage`) para essa instância.
 * - Lidar com a ativação e desativação de instâncias para evitar duplicatas.
 * - Manter o estado da instância (ID, título, mensagens, estado de carregamento, erros).
 */
export function useDocumentChatInstance({
  currentWidgetInstanceId,
  activeChatInstanceIdsRef,
  onInstanceActivatedRef,
  onInstanceDeactivatedRef,
}: UseChatInstanceProps): UseChatInstanceReturn {
  const [chatInstanceId, setChatInstanceId] = useState<string | null>(null);
  const [chatTitle, setChatTitle] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isInstanceLoading, setIsInstanceLoading] = useState<boolean>(currentWidgetInstanceId !== null);
  const [errorInstance, setErrorInstance] = useState<string | null>(null);
  const [isDuplicateInstance, setIsDuplicateInstance] = useState<boolean>(false);
  const [seenWidgetId, setSeenWidgetId] = useState<string | null>(currentWidgetInstanceId);

  // Refs para rastrear o estado interno da última tentativa de inicialização deste hook para um widget específico.
  // Isso ajuda a `initializeChat` a saber se deve desativar uma instância anterior que *este hook* carregou.
  const internalPreviousChatIdRef = useRef<string | null>(null);
  const internalWasPreviouslyDuplicateRef = useRef<boolean>(false);
  const [isAwaitingInstance, setIsAwaitingInstance] = useState<boolean>(false);
  // Só o último pedido de conversa grava estado; resposta de pedido anterior, ou depois de desmontar, é descartada.
  const beginRequest = useLatestRequest();

  // Troca de conversa pela prop: zera o estado no próprio render (padrão "ajustar o estado quando a entrada muda").
  if (seenWidgetId !== currentWidgetInstanceId) {
    setSeenWidgetId(currentWidgetInstanceId);
    if (currentWidgetInstanceId) {
      setIsInstanceLoading(true);
      setIsAwaitingInstance(true);
      setIsDuplicateInstance(false);
      setMessages([]);
      setErrorInstance(null);
      setChatTitle(null);
    }
  }

  /**
   * Busca uma instância existente ou cria uma nova para o widgetId, carrega suas mensagens,
   * e lida com a lógica de ativação/desativação para evitar duplicatas.
   * Não grava estado antes do primeiro `await` (o efeito a chama) e só grava se este ainda for o último pedido.
   */
  const loadChat = useCallback(async function loadChat(widgetIdToInitialize: string) {
    const isCurrent = beginRequest();
    const previousChatIdForThisWidget = internalPreviousChatIdRef.current;
    const wasDuplicateForThisWidget = internalWasPreviouslyDuplicateRef.current;

    let newChatInstanceId: string | null = null;

    try {
      // Desativa a instância anterior gerenciada por ESTE hook para ESTE widget, se não era duplicata.
      if (previousChatIdForThisWidget && !wasDuplicateForThisWidget) {
        // console.debug(`useDocumentChatInstance (${widgetIdToInitialize}): Deactivating previous instance ${previousChatIdForThisWidget}.`);
        onInstanceDeactivatedRef.current?.(previousChatIdForThisWidget);
      }

      // Idempotent init: get-or-create returns the existing instance for this widget or creates one.
      // Rejects with the server `message`, or `Failed to get/create chat instance (status N)`.
      const instance = await ChatService.getOrCreateInstance<ChatInstance>({ widgetInstanceId: widgetIdToInitialize, type: 'DOCUMENT' });
      if (!isCurrent()) return; // Resposta atrasada de uma conversa que já não é a pedida: descarta.
      newChatInstanceId = instance.id;
      // console.debug(`useDocumentChatInstance (${widgetIdToInitialize}): Obtained instance ID ${newChatInstanceId}.`);

      // Verifica se a instância recém-obtida já está ativa em outro lugar.
      // Log das instâncias ativas para diagnóstico
      const activeInstancesArray = Array.from(activeChatInstanceIdsRef.current || []);

      // Verificamos se a instância já está ativa em outro widget diferente
      // Criterios para considerar duplicada:
      // 1. A instância atual é válida (tem um ID)
      // 2. Existe pelo menos uma instância ativa
      // 3. A instância atual está na lista de instâncias ativas
      // 4. Não estamos recarregando a mesma instância que já estava ativa neste widget
      if (newChatInstanceId &&
        activeInstancesArray.length > 0 &&
        activeInstancesArray.includes(newChatInstanceId) &&
        newChatInstanceId !== internalPreviousChatIdRef.current) {
        setErrorInstance('Este chat já está aberto em outro widget.');
        setIsDuplicateInstance(true);
        setChatInstanceId(newChatInstanceId);
        setIsAwaitingInstance(false);
        internalPreviousChatIdRef.current = newChatInstanceId;
        internalWasPreviouslyDuplicateRef.current = true;
      } else if (newChatInstanceId) { // Procede se newChatInstanceId não for nulo e não for duplicata
        // console.debug(`useDocumentChatInstance (${widgetIdToInitialize}): Instance ${newChatInstanceId} is NOT a duplicate. Activating.`);
        setIsDuplicateInstance(false);
        internalWasPreviouslyDuplicateRef.current = false;
        internalPreviousChatIdRef.current = newChatInstanceId;
        setChatInstanceId(newChatInstanceId);
        setIsAwaitingInstance(false);
        setChatTitle(instance.title);

        // Notifica o componente pai que este hook ativou esta instância de chat.
        onInstanceActivatedRef.current?.(newChatInstanceId);

        try {
          const backendMessages = await ChatService.listMessages<BackendMessage>(newChatInstanceId);
          if (!isCurrent()) return;

          if (backendMessages.length === 0) {
            setMessages([]);
          } else {

            const formattedMessages: Message[] = backendMessages.map(function mapMessage(bm) {
              return {
                id: bm.id,
                role: bm.role.toLowerCase() as 'user' | 'assistant',
                content: bm.content,
                timestamp: new Date(bm.createdAt).getTime(),
              };
            });

            // Garantimos que as mensagens estão ordenadas por timestamp
            formattedMessages.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
            setMessages(formattedMessages);
          }
        } catch (error) {
          if (!isCurrent()) return;
          if (error instanceof ChatApiError && error.status !== undefined) {
            // Resposta não-OK: message do servidor ou `Falha ao carregar mensagens (status N)`.
            console.error(`Erro ao carregar mensagens para ${newChatInstanceId}:`, error.message);

            // Definimos uma mensagem de erro para o usuário, mas continuamos sem lançar erro
            setMessages([{
              role: 'assistant',
              content: `Erro: ${error.message}`,
              timestamp: Date.now()
            }]);
          } else {
            console.error(`Erro inesperado ao carregar mensagens para ${newChatInstanceId}:`, error);

            // Definimos uma mensagem de erro para o usuário
            setMessages([{
              role: 'assistant',
              content: `Erro: Falha ao carregar o histórico de mensagens. ${error instanceof Error ? error.message : ''}`,
              timestamp: Date.now()
            }]);
          }
        }
      }
    } catch (err: unknown) {
      if (!isCurrent()) return;
      // console.error(`useDocumentChatInstance (${widgetIdToInitialize}): Error during chat initialization:`, err);
      setErrorInstance(err instanceof Error ? err.message : 'Falha ao inicializar o chat.');
      setMessages([{ role: 'assistant', content: `Erro: ${err instanceof Error ? err.message : 'Falha ao inicializar o chat.'}` }]);
      if (newChatInstanceId) internalPreviousChatIdRef.current = newChatInstanceId;
      internalWasPreviouslyDuplicateRef.current = false;
    } finally {
      if (isCurrent()) setIsInstanceLoading(false);
    }
  }, [activeChatInstanceIdsRef, onInstanceActivatedRef, onInstanceDeactivatedRef, beginRequest]);

  /**
   * Inicializa uma instância de chat para o widgetId fornecido (troca de conversa por callback).
   * Zera o estado e pede a conversa; um pedido novo vence o anterior ainda em voo.
   */
  const initializeChat = useCallback(function initializeChat(widgetIdToInitialize: string): Promise<void> {
    setIsInstanceLoading(true);
    setIsAwaitingInstance(true);
    setIsDuplicateInstance(false);
    setMessages([]);
    setErrorInstance(null);
    setChatTitle(null);
    return loadChat(widgetIdToInitialize);
  }, [loadChat]);

  // Inicializa a instância de chat quando o widgetInstanceId muda ou quando o hook é montado pela primeira vez.
  useEffect(function initializeChatOnWidgetIdChange() {
    // Somente inicializar se tivermos um widgetInstanceId válido
    if (currentWidgetInstanceId) {
      // loadChat trata os próprios erros (catch interno) e nunca rejeita.
      // Começa no próximo microtask: o estado já nasce "carregando" pela troca de prop (reset na renderização).
      // Desmontado antes do microtask, nem começa: a conversa seria ativada sem ninguém para desativar.
      let cancelled = false;
      void Promise.resolve().then(function startLoad() { if (!cancelled) return loadChat(currentWidgetInstanceId); });
      return function cancelLoad() { cancelled = true; };
    }
  }, [currentWidgetInstanceId, loadChat]);

  /** Função para limpar o estado do chat. */
  const resetChat = useCallback(() => {
    beginRequest(); // Descarta a resposta de qualquer pedido ainda em voo.
    setIsAwaitingInstance(false);
    setChatInstanceId(null);
    setChatTitle(null);
    setMessages([]);
    setErrorInstance(null);
    setIsDuplicateInstance(false);
    internalPreviousChatIdRef.current = null;
    internalWasPreviouslyDuplicateRef.current = false;
  }, [beginRequest]);

  return {
    chatInstanceId,
    openChatInstanceId: isAwaitingInstance ? null : chatInstanceId,
    chatTitle,
    setChatTitle,
    messages,
    setMessages,
    isInstanceLoading,
    errorInstance,
    isDuplicateInstance,
    initializeChat,
    resetChat,
  };
} 