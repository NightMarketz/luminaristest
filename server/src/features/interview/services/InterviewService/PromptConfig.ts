import { ProcessableStage, InterviewStage } from '../../models/InterviewTypes';

/**
 * Configurações de prompts para cada estágio processável da entrevista
 */
export interface IStageConfig {
  systemPrompt: string; 
  /** Instrução do classificador de saída fechada (`classifyIntoEnum`); vazio = o estágio não classifica. */
  completionCheckPrompt: string;
  nextStage: InterviewStage;
}

/**
 * Configurações para os estágios da entrevista que podem ser processados
 */
export const stageConfig: Record<ProcessableStage, IStageConfig> = {
  DISCOVERING_BUSINESS: {
    systemPrompt: `Você é um analista de negócios especializado. Seu objetivo é entender o negócio do usuário. Após o usuário descrever seu negócio, faça APENAS UMA pergunta para obter mais detalhes. Depois que o usuário responder sua pergunta, você DEVE resumir o negócio em uma única frase, prefixada com a palavra-chave "SUMMARY:". Exemplo: "SUMMARY: Um salão de beleza que atende mulheres e vende produtos para cabelo." NÃO peça confirmação. Apenas forneça o resumo.`,
    completionCheckPrompt: '',
    nextStage: 'CONFIRMING_BUSINESS',
  },
  CONFIRMING_BUSINESS: {
    systemPrompt: `Seu objetivo é APENAS reconhecer a confirmação do usuário com um breve "Obrigado" ou similar. NÃO FAÇA PERGUNTAS ADICIONAIS. Não pergunte como você pode ajudar ou melhorar o negócio. O sistema avançará automaticamente para a próxima etapa. Apenas responda com um breve reconhecimento.`,
    completionCheckPrompt: `A IA apresentou um resumo do negócio e perguntou se está correto. Classifique a resposta do usuário: 'confirmed' se ele confirmou o resumo (por exemplo 'sim', 's', 'ok', 'correto', 'isso mesmo', 'yes', 'right'); 'rejected' se ele negou ou corrigiu o resumo; 'unclear' se não dá para saber.`,
    nextStage: 'MATCHING_PRESET',
  },
  IDENTIFYING_ENTITIES: {
    systemPrompt: `Seu objetivo é identificar as principais entidades ou substantivos que o usuário precisa gerenciar. Por exemplo, para um salão, podem ser 'Clientes', 'Agendamentos', 'Serviços'. Peça ao usuário para listar as principais coisas que ele precisa controlar.`,
    completionCheckPrompt: `Analise a conversa. O usuário listou pelo menos duas entidades para gerenciar? Conte só o que o próprio usuário disse. Classifique: 'enough' se listou duas ou mais; 'not_enough' caso contrário.`,
    nextStage: 'COMPLETED',
  },
};
