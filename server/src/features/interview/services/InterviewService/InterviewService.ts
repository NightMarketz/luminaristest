import { logger } from '../../../../lib/logger';
import { OpenAIService } from '../../../../lib/openai/OpenAIService';
import { IMessage, InterviewStage, IInterviewTurnResult, ProcessableStage, CreationChoice, InterviewModuleOption, SummaryChoice, SummaryChoiceReason, SUMMARY_CONFIRMATION, ENTITIES_SUFFICIENCY } from '../../models/InterviewTypes';
import { PresetMatcher } from './PresetMatcher';
import { ModuleSuggester } from './ModuleSuggester';
import { StageHandlers } from './StageHandlers';
import { stageConfig } from './PromptConfig';
import { CustomizationService } from '../CustomizationService/CustomizationService';
import type { PresetService } from '../../../dynamicTables/public/presetService';
import { MODULE_REGISTRY, type ModuleSelector } from '../../../dynamicTables/public/presets';
import { isInterviewSessionError } from '../../models/InterviewSession.model';
import { DEFAULT_INTERVIEW_LOCALE, INTERVIEW_TEXT, replyIn, type InterviewLocale } from '../../models/interviewText';

/** Como toda confirmação de resumo começa, em cada idioma: o que vem antes do resumo em `confirmSummary`. */
const SUMMARY_OPENINGS = Object.values(INTERVIEW_TEXT).map((text) => text.confirmSummary('\u0000').split('\u0000')[0]);

/** A última fala da IA que é um resumo; depois dele o histórico pode ter texto de erro. */
const lastSummaryQuestion = (messages: IMessage[]): string | undefined =>
  messages.filter((m) => m.role === 'assistant' && SUMMARY_OPENINGS.some((opening) => m.content.startsWith(opening))).pop()?.content;

/**
 * Serviço responsável por orquestrar todo o processo de entrevista com IA.
 * W4: construído pelo factory (`getInterviewService`) com o `CustomizationService` sobre a sessão persistida.
 */
export class InterviewService {
  private openaiService: OpenAIService;
  private presetMatcher: PresetMatcher;
  private moduleSuggester: ModuleSuggester;
  private stageHandlers: StageHandlers;
  private customizationService: CustomizationService;

  constructor(
    customizationService: CustomizationService,
    private readonly presets: PresetService,
    openaiService: OpenAIService = OpenAIService.getInstance(),
  ) {
    this.openaiService = openaiService;
    this.customizationService = customizationService;
    this.presetMatcher = new PresetMatcher(this.openaiService);
    this.moduleSuggester = new ModuleSuggester(this.openaiService);
    this.stageHandlers = new StageHandlers(this.openaiService, this.customizationService);
    logger.info('[InterviewService] Initialized');
  }

  /**
   * W5 item 12: `moduleOptions` do turno MATCHING_PRESET. Suíte fora do registro ou erro inesperado ⇒ sem o campo
   * (o turno segue como antes).
   */
  private async suggestModules(messages: IMessage[], presetKey: string): Promise<InterviewModuleOption[] | undefined> {
    const suite = this.presets.getPresetByKey(presetKey);
    if (!suite) return undefined;
    try {
      return await this.moduleSuggester.suggest(messages, suite);
    } catch (error) {
      logger.error(`[InterviewService] Sugestão de módulos falhou para '${presetKey}': ${error}`);
      return undefined;
    }
  }

  /**
   * Verifica se um estágio é processável com lógica específica
   */
  private isProcessableStage(stage: InterviewStage): stage is ProcessableStage {
    return Object.keys(stageConfig).includes(stage);
  }

  /**
   * W3 (F-W3-1): saída fechada do classificador. `null` = não decidiu; `'error'` = a chamada falhou
   * (o turno não encerra a entrevista, F-W3-C2 a).
   */
  private async classifyClosed<T extends string>(input: string, prompt: string, options: readonly T[]): Promise<T | null | 'error'> {
    try {
      const answer = await this.openaiService.classifyIntoEnum(input, prompt, options);
      return options.find((option) => option === answer) ?? null;
    } catch (error) {
      logger.error('[InterviewService] Classificação da entrevista falhou', { error });
      return 'error';
    }
  }

  /** Repete a pergunta de confirmação com o mesmo resumo e os botões. */
  private askSummaryAgain(messages: IMessage[], reason: SummaryChoiceReason, locale: InterviewLocale): IInterviewTurnResult {
    const question = lastSummaryQuestion(messages);
    return {
      response: question || INTERVIEW_TEXT[locale].confirmSummaryAgain,
      nextStage: 'CONFIRMING_BUSINESS',
      choicePrompt: { kind: 'business_summary', reason },
    };
  }

  /**
   * Processa um turno da entrevista, avançando o estágio se necessário
   */
  public async processTurn(
    stage: InterviewStage,
    messages: IMessage[],
    userId: string,
    presetKey?: string,
    sessionId?: string,
    choice?: CreationChoice,
    modules?: ModuleSelector[],
    locale: InterviewLocale = DEFAULT_INTERVIEW_LOCALE,
    summaryChoice?: SummaryChoice
  ): Promise<IInterviewTurnResult> {
    const tx = INTERVIEW_TEXT[locale];
    try {
      logger.info(`[InterviewService] Processando turno no estágio: ${stage}`);
      
      // Estágios especiais que não seguem o fluxo padrão
      if (stage === 'GREETING') {
        return {
          response: tx.greeting,
          nextStage: 'DISCOVERING_BUSINESS'
        };
      } 
      
      else if (stage === 'MATCHING_PRESET') {
        const matchedPreset = await this.presetMatcher.findMatchingPreset(messages);
        
        if (!matchedPreset) {
          return {
            response: tx.noPreset,
            nextStage: 'IDENTIFYING_ENTITIES'
          };
        }
        
        const tablesInfo = this.presetMatcher.extractTablesInfo(matchedPreset.aiDescription);
        const tablesFormatted = tablesInfo.length > 0 ? 
          `Ele inclui as seguintes tabelas principais: ${tablesInfo.join(', ')}.` : '';

        // W5 itens 10–12 (c12 do I8): módulos sugeridos para a suíte casada. A sugestão nunca derruba o turno.
        const moduleOptions = await this.suggestModules(messages, matchedPreset.key);
        const suggestedNames = (moduleOptions ?? []).filter((m) => m.suggested && !m.locked).map((m) => m.name[locale]);
        // F-W5-4 (sim/não latente): a suíte não traz a base fixa da categoria (ex.: CRM-0) → perguntar se quer CRM.
        const asksForCrm = (moduleOptions ?? []).some((m) => !m.locked && MODULE_REGISTRY[m.key].fixed);
        const modulesPrompt = [
          suggestedNames.length > 0
            ? `\n\nPela conversa, você também sugere ativar estes módulos: ${suggestedNames.join(', ')}. Cite-os pelo nome e diga que ele pode desmarcá-los antes de criar.`
            : '',
          asksForCrm
            ? '\n\nPergunte também se o negócio quer usar um CRM (funil de vendas para acompanhar clientes em potencial).'
            : '',
        ].join('');
        
        // Criar um prompt para a IA gerar uma mensagem amigável
        const systemPrompt = `Você é um assistente especializado em sistemas de gestão para pequenos negócios.

Um cliente acabou de descrever seu negócio, e você identificou o sistema "${matchedPreset.name}" como ideal para ele.

Este sistema inclui as seguintes funcionalidades: ${tablesInfo.join(', ')}.

Crie uma mensagem acolhedora e entusiasmada (em primeira pessoa) explicando ao cliente que você encontrou este sistema, destacando o que ele poderá fazer com ele em termos práticos para o negócio dele (sem mencionar "tabelas", apenas funcionalidades).

Ao final, pergunte se ele gostaria de criar o sistema diretamente ou customizá-lo primeiro.

Sua mensagem deve ter tom conversacional, ser breve (máximo 5 linhas) e incluir as opções em negrito: **criar o sistema agora** ou **customizar**${locale === 'en' ? ' (em inglês: **create the system now** ou **customize**)' : ''}.${modulesPrompt}

${replyIn(locale)}`;
        
        // Obter resposta da IA
        const aiResponse = await this.stageHandlers.getAiResponseWithHistory(systemPrompt, []);
        
        // Fallback se a IA não responder corretamente
        const response = aiResponse || tx.presetFallback(matchedPreset.name, tablesInfo.slice(0, 3).join(', '), suggestedNames);
        
        return { 
          response, 
          nextStage: 'AWAITING_CREATION_TYPE_CONFIRMATION', 
          presetKey: matchedPreset.key,
          choicePrompt: { kind: 'creation_type', reason: 'initial' },
          ...(moduleOptions ? { moduleOptions } : {}),
        };
      } 
      
      else if (stage === 'AWAITING_CREATION_TYPE_CONFIRMATION' && presetKey) {
        return await this.stageHandlers.handleCreationTypeConfirmation(messages, presetKey, userId, choice, modules, locale);
      }

      else if (stage === 'CUSTOMIZATION_IN_PROGRESS' && sessionId) {
        return await this.customizationService.processCustomizationStep(sessionId, userId, messages, locale);
      }
      
      // W3 (F-W3-1): o botão decide a confirmação do resumo sem chamar a IA.
      else if (stage === 'CONFIRMING_BUSINESS' && summaryChoice === 'confirm') {
        return this.processTurn(stageConfig.CONFIRMING_BUSINESS.nextStage, messages, userId, undefined, undefined, undefined, undefined, locale);
      }

      else if (stage === 'CONFIRMING_BUSINESS' && summaryChoice === 'correct') {
        return { response: tx.summaryWhatIsDifferent, nextStage: 'DISCOVERING_BUSINESS' };
      }

      else if (stage === 'CUSTOMIZATION_COMPLETED') {
        return {
          response: tx.customizationCompletedStage,
          nextStage: 'CUSTOMIZATION_COMPLETED' // Mantém o estágio para evitar ciclos indesejados
        };
      }
      

      else if (this.isProcessableStage(stage)) {
        const config = stageConfig[stage];
        let aiResponse = await this.stageHandlers.getAiResponseWithHistory(`${config.systemPrompt} ${replyIn(locale)}`, messages);

        if (!aiResponse) {
          // A próxima classificação lê a última fala da IA como o resumo: a desculpa não pode tomar o lugar dele.
          if (stage === 'CONFIRMING_BUSINESS') return this.askSummaryAgain(messages, 'error', locale);
          return { response: tx.aiUnavailable, nextStage: stage };
        }

        let isCompleted = false;
        if (stage === 'DISCOVERING_BUSINESS') {
          // Verifica se a resposta contém o marcador SUMMARY:, indicando que a IA coletou informações suficientes
          isCompleted = aiResponse.includes('SUMMARY:');
        } else if (stage === 'CONFIRMING_BUSINESS') {
          // W3 (F-W3-1): o texto livre passa por classificação estruturada em três saídas.
          const answer = messages.filter((m) => m.role === 'user').pop()?.content;
          if (!answer) return this.askSummaryAgain(messages, 'unclear', locale);

          const summary = lastSummaryQuestion(messages) ?? '';
          const verdict = await this.classifyClosed(
            `Resumo apresentado: ${summary}\nResposta do usuário: ${answer}`,
            config.completionCheckPrompt,
            SUMMARY_CONFIRMATION
          );
          if (verdict === 'error') return this.askSummaryAgain(messages, 'error', locale);
          // Negar refaz o resumo: o histórico já leva a correção para a descoberta.
          if (verdict === 'rejected') {
            return this.processTurn('DISCOVERING_BUSINESS', messages, userId, undefined, undefined, undefined, undefined, locale);
          }
          if (verdict !== 'confirmed') return this.askSummaryAgain(messages, 'unclear', locale);
          isCompleted = true;
        } else {
          const verdict = await this.classifyClosed(
            messages.map((m) => `${m.role}: ${m.content}`).join('\n'),
            config.completionCheckPrompt,
            ENTITIES_SUFFICIENCY
          );
          isCompleted = verdict === 'enough';
        }

        if (isCompleted) {
          if (stage === 'DISCOVERING_BUSINESS') {
            // Extrai o resumo do negócio e cria uma pergunta de confirmação
            const summaryIndex = aiResponse.indexOf('SUMMARY:');
            // O template já põe o ponto: o do modelo sairia duplicado ("planilhas.. Isso está correto?").
            const summaryText = aiResponse.substring(summaryIndex + 'SUMMARY:'.length).trim().replace(/[.\s]+$/, '');
            const confirmationQuestion = tx.confirmSummary(summaryText);
            return {
              response: confirmationQuestion,
              nextStage: 'CONFIRMING_BUSINESS',
              choicePrompt: { kind: 'business_summary', reason: 'initial' },
            };
          }
          
          // Para outros estágios completos, avança para o próximo estágio configurado
          // Processa imediatamente o próximo estágio (importante para CONFIRMING_BUSINESS -> MATCHING_PRESET)
          return this.processTurn(config.nextStage, messages, userId, undefined, undefined, undefined, undefined, locale);
        }

        return { response: aiResponse, nextStage: stage };
      }

      // Estágio não processável (segue padrão de chat normal)
      else {
        const standardPrompt = `Você é um assistente especializado em configuração de sistemas. 
        Ajude o usuário a entender e configurar seu sistema da melhor maneira possível. ${replyIn(locale)}`;
        
        const aiResponse = await this.stageHandlers.getAiResponseWithHistory(standardPrompt, messages);
        
        return {
          response: aiResponse || tx.genericFallback,
          nextStage: stage
        };
      }
    } catch (error) {
      // W4 item 5/12: 404/409 da sessão saem com o code próprio — não viram 200 CANNOT_PROCEED.
      if (isInterviewSessionError(error)) throw error;
      logger.error(`[InterviewService] Erro ao processar turno: ${error}`);
      return {
        response: tx.turnError,
        nextStage: 'CANNOT_PROCEED'
      };
    }
  }
}
