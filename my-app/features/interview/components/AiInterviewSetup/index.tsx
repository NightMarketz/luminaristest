import React from 'react';
import { useTranslation } from 'next-i18next';
import { useAiInterview } from '../../hooks/useAiInterview';
import { usePresetName } from '../../hooks/usePresetName';
import ChatArea from './ChatArea';
import InputArea from './InputArea';
import CreationArea from './CreationArea';
import FiscalQuestion from './FiscalQuestion';
import CreationChoice from './CreationChoice';
import SummaryConfirmation from './SummaryConfirmation';
import ModuleChecklist from './ModuleChecklist';
import LeftSidebar from '../LeftSidebar';
import RightSidebar from '../RightSidebar';

const markdownStyles = `
  .markdown-content h1 {
    font-size: 1.5rem;
    font-weight: 600;
    margin-top: 1rem;
    margin-bottom: 0.5rem;
  }
  .markdown-content h2 {
    font-size: 1.25rem;
    font-weight: 600;
    margin-top: 1rem;
    margin-bottom: 0.5rem;
  }
  .markdown-content h3 {
    font-size: 1.125rem;
    font-weight: 600;
    margin-top: 0.75rem;
    margin-bottom: 0.5rem;
  }
  .markdown-content p {
    margin-bottom: 0.5rem;
  }
  .markdown-content ul, .markdown-content ol {
    padding-left: 1.5rem;
    margin-bottom: 0.5rem;
  }
  .markdown-content li {
    margin-bottom: 0.25rem;
  }
  .markdown-content strong {
    font-weight: 600;
  }
  .markdown-content blockquote {
    border-left: 3px solid #d1d5db;
    padding-left: 1rem;
    margin-left: 0;
    margin-right: 0;
    font-style: italic;
  }
`;

function AiInterviewSetup() {
  const { t } = useTranslation('common');
  const {
    messages,
    userInput,
    setUserInput,
    isLoading,
    isCreating,
    creationError,
    customizationState,
    showCustomizationPanel,
    setShowCustomizationPanel,
    showRightPanel,
    setShowRightPanel,
    selectedTable,
    chatEndRef,
    inputRef,
    sessionId,
    handleSendMessage,
    handleSelectTable,
    handleUpdateTable,
    handleSessionLost,
    handleRetry,
    backToConversation,
    presetKey,
    choicePrompt,
    sendCreationChoice,
    sendSummaryChoice,
    fiscalPendente,
    confirmarFiscal,
    moduleOptions,
    selectedModules,
    toggleModule,
    isSyncingModules
  } = useAiInterview();
  const presetName = usePresetName(presetKey);

  if (isCreating || creationError) {
    return (
      <CreationArea
        isCreating={isCreating}
        creationError={creationError}
        onRetry={handleRetry}
        onBackToConversation={backToConversation}
      />
    );
  }

  return (
    <div className="w-full relative">
      <style>{markdownStyles}</style>

      <LeftSidebar
        customizationState={customizationState}
        isVisible={showCustomizationPanel}
        onSelectTable={(table) => handleSelectTable(table as unknown as Parameters<typeof handleSelectTable>[0])}
        selectedTableName={selectedTable?.name}
      />

      <RightSidebar
        selectedTable={selectedTable}
        isVisible={showRightPanel}
        sessionId={sessionId}
        onUpdateTable={handleUpdateTable}
        onSessionLost={handleSessionLost}
        presetKey={presetKey}
      />

      {customizationState && (
        <button
          onClick={() => setShowCustomizationPanel(!showCustomizationPanel)}
          className={`fixed top-1/2 -translate-y-1/2 z-50 bg-blue-600 hover:bg-blue-700 text-white p-3 rounded-full shadow-lg transition-all duration-300 ease-in-out focus:outline-none`}
          style={{ left: showCustomizationPanel ? 'min(405px, calc(100vw - 60px))' : '20px' }}
          aria-label={showCustomizationPanel ? t('onboardingHideFeaturesPanel') : t('onboardingShowFeaturesPanel')}
        >
          {showCustomizationPanel ? (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          )}
        </button>
      )}

      {customizationState && (
        <button
          onClick={() => setShowRightPanel(!showRightPanel)}
          className={`fixed top-1/2 -translate-y-1/2 z-50 bg-blue-600 hover:bg-blue-700 text-white p-3 rounded-full shadow-lg transition-all duration-300 ease-in-out focus:outline-none`}
          style={{ right: showRightPanel ? 'min(505px, calc(100vw - 60px))' : '20px' }}
          aria-label={showRightPanel ? t('onboardingHideCustomizePanel') : t('onboardingShowCustomizePanel')}
        >
          {showRightPanel ? (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19l7-7-7-7" />
            </svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 5l-7 7 7 7" />
            </svg>
          )}
        </button>
      )}

      <div className="mx-auto w-full max-w-2xl bg-white dark:bg-neutral-800 shadow-lg rounded-2xl p-6 border border-neutral-200 dark:border-neutral-700 flex flex-col h-[600px]">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-2xl font-bold text-neutral-900 dark:text-white text-center flex-grow">{t('onboardingInterviewTitle')}</h2>
        </div>
        <ChatArea
          messages={messages}
          isLoading={isLoading}
          chatEndRef={chatEndRef}
        />
        {/* W1 (F-W1-6 a + sincronização): a lista segue visível durante a customização e regrava a sessão. */}
        {(choicePrompt?.kind === 'creation_type' || (sessionId && customizationState)) && !fiscalPendente && moduleOptions.length > 0 && (
          <ModuleChecklist options={moduleOptions} selected={selectedModules} disabled={isLoading || isCreating || isSyncingModules} onToggle={toggleModule} />
        )}
        {choicePrompt?.kind === 'creation_type' && !fiscalPendente && (
          <CreationChoice prompt={choicePrompt} presetName={presetName} disabled={isLoading || isCreating} onChoose={sendCreationChoice} />
        )}
        {choicePrompt?.kind === 'business_summary' && !fiscalPendente && (
          <SummaryConfirmation disabled={isLoading || isCreating} onChoose={sendSummaryChoice} />
        )}
        {fiscalPendente ? (
          <FiscalQuestion onConfirm={confirmarFiscal} />
        ) : (
          <InputArea
            userInput={userInput}
            setUserInput={setUserInput}
            handleSendMessage={handleSendMessage}
            isLoading={isLoading}
            isCreating={isCreating}
            inputRef={inputRef}
          />
        )}
      </div>
    </div>
  );
}

export default AiInterviewSetup;
