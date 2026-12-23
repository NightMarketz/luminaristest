'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useDocumentChatInstance } from '../hooks/useDocumentChatInstance';
import { useDocumentChatMessages } from '../hooks/useDocumentChatMessages';
import { useChatInput } from '../hooks/useChatInput';
import { useChatInstances } from '../../shared/hooks/useChatInstances';
import { useProposalToConfirm } from '../../shared/hooks/useProposalToConfirm';

// Importar subcomponentes
import { ChatHeader } from './ChatHeader';
import { ChatMessageList } from './ChatMessageList';
import { ChatMessageInput } from './ChatMessageInput';
import { DocumentSelector, DocumentOption } from './DocumentSelector';
import { CommandConfirmationModal } from '../../generic-chat/components/CommandConfirmationModal';
import type { ChatProposal } from '../types/chat.types';

interface DocumentChatWidgetProps {
  id: string;
  onClose?: (id: string) => void;
  onInstanceActivated: (chatId: string) => void;
  onInstanceDeactivated: (chatId: string) => void;
  activeChatInstanceIds: ReadonlySet<string>;
  onDocumentAnalysis?: (documents: DocumentOption[]) => void;
  onGenerateChart?: (query: string, chatInstanceId: string, documentIds?: string[]) => void;
  lastAssistantMessage?: { chatInstanceId: string; message: string; timestamp: number } | null;
}

/**
 * Widget de chat para conversar sobre documentos vetorizados (Qdrant).
 * Permite selecionar documentos e fazer perguntas sobre seu conteúdo.
 */
function DocumentChatWidget({
  id: widgetInstanceId,
  onClose,
  onInstanceActivated,
  onInstanceDeactivated,
  activeChatInstanceIds,
  onDocumentAnalysis,
  onGenerateChart,
  lastAssistantMessage,
}: DocumentChatWidgetProps) {

  const [unifiedError, setUnifiedError] = useState<string | null>(null);
  const [selectedDocuments, setSelectedDocuments] = useState<DocumentOption[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Refs para estabilizar callbacks
  const onInstanceActivatedRef = useRef(onInstanceActivated);
  const onInstanceDeactivatedRef = useRef(onInstanceDeactivated);
  const activeChatInstanceIdsRef = useRef(activeChatInstanceIds);

  useEffect(() => {
    onInstanceActivatedRef.current = onInstanceActivated;
    onInstanceDeactivatedRef.current = onInstanceDeactivated;
    activeChatInstanceIdsRef.current = activeChatInstanceIds;
  }, [onInstanceActivated, onInstanceDeactivated, activeChatInstanceIds]);

  // Hook para gerenciar a instância de chat ativa (mensagens, título, etc.)
  const {
    chatInstanceId,
    openChatInstanceId,
    chatTitle,
    messages,
    setMessages,
    isInstanceLoading,
    errorInstance,
    isDuplicateInstance,
    initializeChat,
    resetChat,
  } = useDocumentChatInstance({
    currentWidgetInstanceId: widgetInstanceId,
    activeChatInstanceIdsRef,
    onInstanceActivatedRef,
    onInstanceDeactivatedRef,
  });

  // Resposta ACTION_PROPOSAL abre o modal de confirmação (mesmo fluxo do GenericChatWidget).
  const [proposalToConfirm, setProposalToConfirm] = useProposalToConfirm<ChatProposal, (typeof messages)[number]>(messages, isInstanceLoading ? null : chatInstanceId);

  // Hook para gerenciar as instâncias de chat (dropdown)
  const {
    allChatInstances,
    isDropdownOpen,
    toggleDropdown,
    handleSelectInstance,
    handleInitiateNewChat,
    instanceIdPendingDelete,
    isDeletingInstance,
    deleteInstanceError,
    requestDeleteConfirmation,
    cancelDeleteConfirmation,
    confirmDeleteInstance,
    loadInstancesError,
    isLoadingInstances,
  } = useChatInstances({
    chatType: 'DOCUMENT',
    currentWidgetInstanceId: openChatInstanceId,
    onSelectChatInstance: initializeChat,
    onActiveInstanceDeleted: resetChat,
  });

  const handleDocumentSelectionChange = useCallback(function handleDocSelection(docs: DocumentOption[]) {
    setSelectedDocuments(docs);
    if (onDocumentAnalysis) onDocumentAnalysis(docs);
  }, [onDocumentAnalysis]);

  // Hook para enviar mensagens
  const {
    handleSendMessage,
    isSendingMessage,
    sendMessageError,
    messagesEndRef,
  } = useDocumentChatMessages({
    chatInstanceId,
    isInstanceLoading,
    messages,
    setMessages,
    inputRef,
    selectedDocumentIds: selectedDocuments.map(doc => doc.id),
  });

  const handleConfirmProposal = useCallback(async function confirmProposal() {
    if (!proposalToConfirm) return;
    const proposalId = proposalToConfirm.id;
    setProposalToConfirm(null);
    await handleSendMessage('', proposalId);
  }, [proposalToConfirm, setProposalToConfirm, handleSendMessage]);

  // Hook para o campo de entrada de texto
  const {
    inputValue,
    handleInputChange,
    handleInputKeyPress,
    clearInput,
  } = useChatInput({
    isSendingMessage,
    onSubmitMessage: handleSendMessage, // Envia diretamente, pois o chat já deve existir
    inputRef,
  });



  // Unifica os erros: quando uma das fontes muda, o primeiro erro presente vira o exibido (ajuste no render, no lugar
  // de um efeito com setState; a primeira passada também confere, como o efeito de montagem).
  const errorSources = [errorInstance, sendMessageError, loadInstancesError, deleteInstanceError];
  const [errorShownCount, setErrorShownCount] = useState(0);
  const [seenErrorSources, setSeenErrorSources] = useState<typeof errorSources | null>(null);
  if (seenErrorSources === null || seenErrorSources.some((value, i) => value !== errorSources[i])) {
    setSeenErrorSources(errorSources);
    const error = errorInstance || sendMessageError || loadInstancesError || deleteInstanceError;
    if (error) {
      setUnifiedError(error);
      setErrorShownCount((count) => count + 1);
    }
  }

  // O erro some 5 s depois de aparecer (a contagem reinicia o timer a cada erro novo). O timer não depende das
  // fontes: se a fonte limpar antes dos 5 s (reenvio, reabrir a lista), o aviso ainda assim some.
  useEffect(() => {
    if (!unifiedError) return;
    const timer = setTimeout(() => setUnifiedError(null), 5000);
    return () => clearTimeout(timer);
  }, [unifiedError, errorShownCount]);

  // Efeito de cleanup para desativar a instância ao desmontar
  useEffect(function cleanupOnUnmount() {
    return function cleanupInstance() {
      if (chatInstanceId && !isDuplicateInstance) {
        onInstanceDeactivated(chatInstanceId);
      }
    };
  }, [chatInstanceId, isDuplicateInstance, onInstanceDeactivated]);

  const handleCloseWidget = useCallback(function closeWidget() {
    if (onClose) {
      onClose(widgetInstanceId);
    }
  }, [onClose, widgetInstanceId]);

  return (
    <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-lg flex flex-col h-full w-full overflow-hidden border border-slate-200 dark:border-neutral-700">
      <ChatHeader
        chatTitle={chatTitle || "Selecione ou crie uma conversa"}
        onClose={handleCloseWidget}
        // Props para o dropdown de instâncias
        isDropdownOpen={isDropdownOpen}
        toggleDropdown={toggleDropdown}
        instances={allChatInstances}
        onSelectInstance={handleSelectInstance}
        onInitiateNewChat={handleInitiateNewChat}
        instanceIdPendingDelete={instanceIdPendingDelete}
        isDeletingInstance={isDeletingInstance}
        deleteInstanceError={deleteInstanceError}
        requestDeleteConfirmation={requestDeleteConfirmation}
        cancelDeleteConfirmation={cancelDeleteConfirmation}
        confirmDeleteInstance={confirmDeleteInstance}
        isLoadingInstances={isLoadingInstances}
        loadInstancesError={loadInstancesError}
      />

      <div className="flex-grow flex flex-col overflow-y-hidden">
        {chatInstanceId ? (
          <>
            <ChatMessageList
              messages={messages}
              isSendingMessage={isSendingMessage}
              messagesEndRef={messagesEndRef}
              isDuplicateInstance={isDuplicateInstance}
              errorInstance={errorInstance}
              isInstanceLoading={isInstanceLoading}
            />
          </>
        ) : (
          <div className="flex-grow flex items-center justify-center text-center text-neutral-500 dark:text-neutral-400 px-4">
            <p>Selecione uma conversa no menu acima para começar.</p>
          </div>
        )}
      </div>

      {chatInstanceId && (
        <ChatMessageInput
          inputValue={inputValue}
          handleInputChange={handleInputChange}
          handleInputKeyPress={handleInputKeyPress}
          clearInput={clearInput}
          inputRef={inputRef}
          isSendingMessage={isSendingMessage}
          isInstanceLoading={isInstanceLoading}
          isDuplicateInstance={isDuplicateInstance}
          errorInstance={errorInstance}
          onSendMessage={handleSendMessage}
          generalWidgetError={unifiedError}
          documentSelector={
            <DocumentSelector onSelectionChange={handleDocumentSelectionChange} />
          }
        />
      )}

      {proposalToConfirm && (
        <CommandConfirmationModal
          isOpen={!!proposalToConfirm}
          proposal={proposalToConfirm}
          onClose={() => setProposalToConfirm(null)}
          onConfirm={handleConfirmProposal}
        />
      )}

      {unifiedError && (
        <div className="p-2 bg-red-100 text-red-700 text-sm absolute bottom-0 w-full">
          {unifiedError}
        </div>
      )}
    </div>
  );
}

export default DocumentChatWidget;