import React from 'react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// W3 (F-W3-1): os blocos de criação só aparecem no turno criar × customizar, não na pergunta do resumo.
(globalThis as unknown as { React: typeof React }).React = React;
const state = vi.hoisted(() => ({ choicePrompt: null as unknown, sessionId: null as string | null, customizationState: null as unknown }));
vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'pt' } }) }));
vi.mock('../../../hooks/usePresetName', () => ({ usePresetName: () => null }));
vi.mock('../CreationChoice', () => ({ default: () => <div>creation-choice</div> }));
vi.mock('../SummaryConfirmation', () => ({ default: () => <div>summary-confirmation</div> }));
vi.mock('../InputArea', () => ({ default: () => <div>input-area</div> }));
vi.mock('../ModuleChecklist', () => ({ default: () => <div>module-checklist</div> }));
vi.mock('../../LeftSidebar', () => ({ default: () => null }));
vi.mock('../../RightSidebar', () => ({ default: () => null }));
vi.mock('../../../hooks/useAiInterview', () => ({
  useAiInterview: () => ({
    messages: [], userInput: '', setUserInput: vi.fn(), isLoading: false, isCreating: false, creationError: null,
    customizationState: state.customizationState, showCustomizationPanel: false, setShowCustomizationPanel: vi.fn(),
    showRightPanel: false, setShowRightPanel: vi.fn(), selectedTable: null,
    chatEndRef: { current: null }, inputRef: { current: null }, sessionId: state.sessionId,
    handleSendMessage: vi.fn(), handleSelectTable: vi.fn(), handleUpdateTable: vi.fn(),
    handleRetry: vi.fn(), backToConversation: vi.fn(), presetKey: null, choicePrompt: state.choicePrompt,
    sendCreationChoice: vi.fn(), sendSummaryChoice: vi.fn(), fiscalPendente: false, confirmarFiscal: vi.fn(),
    moduleOptions: [{ key: 'crm', name: { pt: 'CRM', en: 'CRM' }, locked: false }], selectedModules: [], toggleModule: vi.fn(), isSyncingModules: false,
  }),
}));

import AiInterviewSetup from '..';

describe('AiInterviewSetup (W3): choicePrompt por kind', () => {
  beforeEach(() => Object.assign(state, { choicePrompt: null, sessionId: null, customizationState: null }));

  it.each(['initial', 'unclear', 'error'])('business_summary (%s) não mostra os blocos de criação', (reason) => {
    state.choicePrompt = { kind: 'business_summary', reason };
    render(<AiInterviewSetup />);
    expect(screen.queryByText('creation-choice')).toBeNull();
    expect(screen.queryByText('module-checklist')).toBeNull();
  });

  it('creation_type mostra os dois', () => {
    state.choicePrompt = { kind: 'creation_type', reason: 'initial' };
    render(<AiInterviewSetup />);
    expect(screen.getByText('creation-choice')).toBeTruthy();
    expect(screen.getByText('module-checklist')).toBeTruthy();
  });

  it('na customização o checklist continua, sem choicePrompt', () => {
    Object.assign(state, { sessionId: 's1', customizationState: { presetKey: 'salon', presetName: 'Salão', tables: [] } });
    render(<AiInterviewSetup />);
    expect(screen.getByText('module-checklist')).toBeTruthy();
    expect(screen.queryByText('creation-choice')).toBeNull();
  });

  it('business_summary mostra os botões do resumo e mantém o campo de texto', () => {
    state.choicePrompt = { kind: 'business_summary', reason: 'initial' };
    render(<AiInterviewSetup />);
    expect(screen.getByText('summary-confirmation')).toBeTruthy();
    expect(screen.getByText('input-area')).toBeTruthy();
  });

  it('creation_type não mostra os botões do resumo', () => {
    state.choicePrompt = { kind: 'creation_type', reason: 'initial' };
    render(<AiInterviewSetup />);
    expect(screen.queryByText('summary-confirmation')).toBeNull();
  });
});
