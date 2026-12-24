/**
 * Modelo de conversa que gera o contexto do documento, por provedor (RAG-PR-D item 26). O BRIEF não fixa; escolha do
 * Maestro de 24/12, provisória até o dono confirmar. Todos aqui e só aqui.
 */
import { ANTHROPIC_FALLBACK_MODEL } from '@/lib/anthropic/AnthropicService';
import type { LlmProviderId } from '@/lib/llm/LlmProvider';

export const DOCUMENT_CONTEXT_MODELS: Record<LlmProviderId, string> = {
  openai: 'gpt-6-luna',
  anthropic: ANTHROPIC_FALLBACK_MODEL,
  gemini: 'gemini-3.5-flash-lite',
};
