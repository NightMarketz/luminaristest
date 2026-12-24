import { ISchemaField } from '../../dynamicTables/models/DynamicTable.model';
import type { TableLock, ModuleKey } from '../../dynamicTables/public/presets.types';
import type { IFieldHistoryEntry, IPendingProposal } from './FieldCustomizationTypes';
import type { CustomCreationDraft } from '../dtos/CustomCreationDraft.dto';

/**
 * Tipos compartilhados entre InterviewService e CustomizationService
 */

/**
 * Estágios do processo de entrevista
 */
export type InterviewStage = 
  | 'GREETING' 
  | 'DISCOVERING_BUSINESS' 
  | 'CONFIRMING_BUSINESS'
  | 'MATCHING_PRESET'
  | 'AWAITING_CREATION_TYPE_CONFIRMATION'
  | 'CUSTOMIZATION_INTRO'
  | 'CUSTOMIZATION_IN_PROGRESS'
  | 'CUSTOMIZATION_COMPLETED'
  | 'IDENTIFYING_ENTITIES'
  | 'CANNOT_PROCEED'
  | 'COMPLETED';

/**
 * Estágios que podem ser processados com lógica especializada
 */
export type ProcessableStage = 'DISCOVERING_BUSINESS' | 'CONFIRMING_BUSINESS' | 'IDENTIFYING_ENTITIES';

/**
 * Mensagem trocada entre usuário e assistente
 */
export interface IMessage {
  role: 'user' | 'assistant';
  content: string;
}

/**
 * Resultado do processamento de um turno da entrevista
 */
/** W3 (b): por que a escolha criar × customizar está sendo pedida — o front decide botões e modal por isto. */
export type CreationChoiceReason = 'initial' | 'unclear' | 'declined_customize' | 'error';
export type CreationChoice = 'create' | 'customize';

/** W3 (F-W3-1): por que a confirmação do resumo está sendo pedida, e o botão que a decide (F-W3-C1 a). */
export type SummaryChoiceReason = 'initial' | 'unclear' | 'error';
export type SummaryChoice = 'confirm' | 'correct';
export type ChoicePrompt =
  | { kind: 'creation_type'; reason: CreationChoiceReason }
  | { kind: 'business_summary'; reason: SummaryChoiceReason };

/** Saídas fechadas do classificador da entrevista (`classifyIntoEnum`). */
export const SUMMARY_CONFIRMATION = ['confirmed', 'rejected', 'unclear'] as const;
export const ENTITIES_SUFFICIENCY = ['enough', 'not_enough'] as const;

export interface IInterviewTurnResult {
  response: string;
  nextStage: InterviewStage;
  presetKey?: string;
  startCustomization?: boolean;
  sessionId?: string;
  customizationState?: ICustomizationState;
  /** `creation_type` com nextStage AWAITING_CREATION_TYPE_CONFIRMATION; `business_summary` com CONFIRMING_BUSINESS. */
  choicePrompt?: ChoicePrompt;
  /** W5/I8-c12: só no turno MATCHING_PRESET com preset casado. */
  moduleOptions?: InterviewModuleOption[];
  /** W1 (F-W1-2 a): só no turno `done` da customização, com nextStage COMPLETED — o servidor consolida a sessão. */
  creation?: CustomCreationDraft;
}

/**
 * W5/I8-c12: um módulo do registro oferecido no turno MATCHING_PRESET, na ordem do registro.
 */
export interface InterviewModuleOption {
  key: ModuleKey;
  name: { pt: string; en: string };
  dependsOn: ModuleKey[];
  /** A suíte já instala (padrão ∪ dependências fixas): o FE não deixa desmarcar. */
  locked: boolean;
  /** locked ∪ escolha da IA, fechada pelas dependências. */
  suggested: boolean;
}

/**
 * Interface para representar uma tabela que pode ser customizada
 */
export interface ICustomizableTable {
  /** W6: histórico do painel de campos, por tabela, no servidor (F-W6-3 a); `system` = decisão, não vai ao modelo. */
  conversationHistory: IFieldHistoryEntry[];
  /** W6 (§2.4): a proposta da IA que espera Aplicar/Descartar — uma por tabela. */
  pendingProposal?: IPendingProposal;
  name: string;          // Nome amigável da tabela (ex: "Clientes")
  key: string;           // Identificador único (ex: "customers")
  description: string;   // Descrição breve (ex: "Cadastro de clientes")
  isSelected: boolean;   // Se está selecionada na customização
  isCore: boolean;       // Se é uma tabela essencial que não pode ser removida (W2: derivado de `lock !== null`)
  /** W2: por que a tabela do preset não pode sair (`null` = removível); ausente em tabela adicionada pelo usuário. */
  lock?: TableLock | null;
  fields?: ISchemaField[];        // Campos da tabela quando disponíveis (do preset real)
}

/**
 * Estado da customização em andamento
 */
export interface ICustomizationState {
  presetKey: string;             // Chave do preset base
  presetName: string;            // Nome amigável do preset
  tables: ICustomizableTable[];  // Tabelas disponíveis para customização
  customMessages: IMessage[];    // Histórico de mensagens durante a customização
  currentAction?: 'adding' | 'removing' | null;  // Ação atual sendo realizada
  isCompleted: boolean;          // Se o processo de customização foi concluído
  /**
   * W1 (F-W1-6 a): módulos instalados com a sessão (padrão da suíte ∪ escolha do front, fechado pelas dependências).
   * As tabelas deles entram em `tables`. Ausente = sessão anterior ao W1 (só tabelas do preset).
   */
  modules?: ModuleKey[];
}
