import OpenAI from 'openai';
import { createHash } from 'crypto';
import { logger } from '../logger';
import { toProviderError } from '../llm/OpenAiLlmProvider';
import { reasoningEffortFor } from '../llm/openAiReasoningEffort';
import { triggersFallback } from '../llm/LlmProvider';
import {
  buildEnumResponseFormat,
  buildEnumSetResponseFormat,
  parseEnumChoice,
  parseEnumSetChoice,
  TRUNCATED_REPLY_NOTICE,
} from '../llm/structuredChoice';
import { AnthropicService, ANTHROPIC_FALLBACK_MODEL } from '../anthropic/AnthropicService';
import type { LlmUsage } from './llmUsage';

// Os helpers de saída estruturada moraram aqui; seguem exportados daqui para quem já os importa.
export {
  buildEnumResponseFormat,
  buildEnumSetResponseFormat,
  parseEnumChoice,
  parseEnumSetChoice,
  TRUNCATED_REPLY_NOTICE,
} from '../llm/structuredChoice';

// Named constants for per-call output token ceilings (R11 cost guardrails)
export const MAX_TOKENS_CHAT = 1024;        // RAG chat calls (gpt-6-luna)
export const MAX_TOKENS_AGENT = 2048;       // Agent / tool calls (gpt-6-luna)

// Global configuration for token limits and models
const CONFIG = {
  // Maximum tokens to process in a single request (system-wide limit)
  MAX_TOKENS_PER_REQUEST: 100000,

  // Maximum characters per chunk to stay within token limits
  // Approximately 1 token = 4 characters in English
  MAX_CHARS_PER_CHUNK: 3000,

  // Model selection. A OpenAI desativou a família gpt-3.5 (404 model_not_found em 2026-10-24). Desde 2026-12-11
  // todos os papéis usam 'gpt-6-luna' (decisão do dono); a reserva fora da OpenAI é o Haiku da Anthropic
  // (`AnthropicService`, `ANTHROPIC_FALLBACK_MODEL`), usada em erro transitório ou modelo inexistente (404).
  MODELS: {
    // Default model for structured data extraction
    DEFAULT: 'gpt-6-luna',

    // Structured outputs (classifyIntoEnum*, completeWithJsonSchema)
    FALLBACK: 'gpt-6-luna',

    // Model for chat completions (RAG chat, interview, customization, tabular check)
    CHAT: 'gpt-6-luna',

    // Model for tool usage (requires tool capabilities)
    TOOLS: 'gpt-6-luna'
  },

  // Output token limit per API call
  MAX_OUTPUT_TOKENS: 4096,

  // Flag to enable fallback to more powerful model
  ENABLE_FALLBACK: true
};

// Coalesces concurrent identical requests: a second call with the same key reuses the in-flight promise.
class RequestLock {
  private static locks = new Map<string, Promise<unknown>>();

  static async acquire<T>(key: string, fn: () => Promise<T>): Promise<T> {
    if (this.locks.has(key)) {
      logger.debug('[RequestLock] reusing in-flight request', { key });
      return this.locks.get(key) as Promise<T>;
    }

    logger.debug('[RequestLock] new request', { key });
    const promise = fn().finally(() => {
      logger.debug('[RequestLock] released', { key });
      this.locks.delete(key);
    });

    this.locks.set(key, promise);
    return promise;
  }
}

/**
 * Best-effort repair of malformed JSON returned by an LLM (trailing commas, unquoted keys, smart
 * quotes). Returns the valid/repaired string, or null if it cannot be parsed. Pure — exported for tests.
 */
export function tryFixMalformedJson(jsonString: string): string | null {
  try {
    JSON.parse(jsonString);
    return jsonString; // already valid
  } catch {
    // fall through and attempt repairs
  }
  try {
    let fixed = jsonString.replace(/,\s*]/g, ']').replace(/,\s*}/g, '}'); // trailing commas
    fixed = fixed.replace(/(\{|,)\s*([a-zA-Z0-9_]+)\s*:/g, '$1"$2":'); // unquoted keys
    fixed = fixed.replace(/[“”]/g, '"'); // smart double quotes → straight (old regex had straight quotes — a no-op)
    JSON.parse(fixed);
    return fixed;
  } catch {
    return null;
  }
}

type ChoiceLike = { finish_reason?: string | null; message?: { content?: string | null } | null } | undefined;

function withTruncationNotice(choice: ChoiceLike): string | null {
  const content = choice?.message?.content ?? null;
  return choice?.finish_reason === 'length' && content ? content + TRUNCATED_REPLY_NOTICE : content;
}

function withTruncatedMessageNotice<M extends { content: string | null }>(
  choice: { finish_reason?: string | null; message: M } | undefined,
): M | null {
  if (!choice) return null;
  const content = withTruncationNotice(choice);
  return content === choice.message.content ? choice.message : { ...choice.message, content };
}

export class OpenAIService {
  private openai: OpenAI;
  private static instance: OpenAIService;

  constructor() {
    if (!process.env.OPENAI_API_KEY) {
      logger.error('[OpenAIService] OPENAI_API_KEY is not set');
      throw new Error('OpenAI API key not configured.');
    }
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      // SDK-level resilience: bounded timeout + retries so a slow/transient failure fails cleanly.
      timeout: 60_000,
      maxRetries: 2,
    });
  }

  // Singleton pattern
  public static getInstance(): OpenAIService {
    if (!OpenAIService.instance) {
      OpenAIService.instance = new OpenAIService();
    }
    return OpenAIService.instance;
  }

  /**
   * Vai para a reserva da Anthropic? Só com `ENABLE_FALLBACK`, `ANTHROPIC_API_KEY` presente e erro transitório
   * (429, 5xx, cota, timeout) ou modelo inexistente (404). Erro de autenticação ou pedido inválido NÃO troca de provedor.
   */
  private static shouldFallBack(error: unknown): boolean {
    if (!CONFIG.ENABLE_FALLBACK || !AnthropicService.isConfigured()) return false;
    if (error instanceof OpenAI.APIError && error.status === 404) return true;
    return triggersFallback(toProviderError(error));
  }

  /**
   * Roda `primary` na OpenAI; se falhar com erro que justifica reserva, roda `fallback` no `AnthropicService`.
   * Sem reserva, relança como antes: `toProviderError` quando `mapError`, o erro cru quando não (classify/json schema).
   */
  private static async withFallback<T>(
    op: string,
    primary: () => Promise<T>,
    fallback: (anthropic: AnthropicService) => Promise<T>,
    mapError: boolean,
  ): Promise<T> {
    try {
      return await primary();
    } catch (error) {
      if (!OpenAIService.shouldFallBack(error)) throw mapError ? toProviderError(error) : error;
      // Gate P5 (integração de saída): cada desvio vira uma linha contável — custo extra na Anthropic.
      logger.event('warn', 'integration.failed', 'llm fallback to anthropic', {
        integration: 'openai',
        op,
        kind: toProviderError(error).kind,
        status: error instanceof OpenAI.APIError ? error.status : undefined,
        fallbackModel: ANTHROPIC_FALLBACK_MODEL,
      });
      return fallback(AnthropicService.getInstance());
    }
  }

  /**
   * `onUsage` (opcional) recebe o uso da chamada (I11). Chamadas coalescidas pelo RequestLock contam UMA vez:
   * só o `onUsage` de quem disparou a chamada é invocado; quem reaproveitou a promise em voo recebe 0 dela.
   */
  public async getChatCompletion(
    userMessage: string,
    systemPrompt: string = "You are a helpful assistant.",
    onUsage?: (usage: LlmUsage) => void
  ): Promise<string | null> {
    // Criar um identificador único baseado na mensagem e no prompt do sistema
    const requestId = this.createRequestHash(userMessage, systemPrompt);

    // Usar o mecanismo de lock para garantir apenas uma chamada concorrente
    return RequestLock.acquire(requestId, async function () {
      return OpenAIService.withFallback(
        'getChatCompletion',
        async () => {
          try {
            logger.debug('[OpenAIService] calling OpenAI', { requestId: requestId.substring(0, 8) });

            const instance = OpenAIService.getInstance();
            const completion = await instance.openai.chat.completions.create({
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userMessage },
              ],
              model: CONFIG.MODELS.CHAT,
              max_completion_tokens: MAX_TOKENS_CHAT,
            });
            OpenAIService.reportUsage(completion, onUsage);
            return withTruncationNotice(completion.choices[0]);
          } catch (error) {
            logger.error('Error getting chat completion from OpenAI', { error });
            throw error;
          }
        },
        (anthropic) => anthropic.getChatCompletion(userMessage, systemPrompt, onUsage),
        true,
      );
    });
  }

  /** Lê `completion.usage`/`completion.model` para o `onUsage`; `usage` ausente → 0 com aviso. */
  private static reportUsage(
    completion: { model: string; usage?: { prompt_tokens: number; completion_tokens: number } | null },
    onUsage?: (usage: LlmUsage) => void
  ): void {
    if (!onUsage) return;
    if (!completion.usage) {
      logger.warn('[OpenAIService] completion without usage; counting 0 tokens', { model: completion.model });
    }
    onUsage({
      model: completion.model,
      promptTokens: completion.usage?.prompt_tokens ?? 0,
      completionTokens: completion.usage?.completion_tokens ?? 0,
    });
  }

  /**
   * Cria um hash simples para identificar unicamente uma requisição
   */
  private createRequestHash(userMessage: string, systemPrompt: string): string {
    // SHA-256: um hash de 32 bits colidia ("Aa" × "BB") e entregava a resposta de outro pedido.
    return `request-${createHash('sha256').update(JSON.stringify([systemPrompt, userMessage])).digest('hex')}`;
  }

  public async getChatCompletionWithHistory(
    messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
    model: string = CONFIG.MODELS.CHAT,
    onUsage?: (usage: LlmUsage) => void
  ): Promise<string | null> {
    return OpenAIService.withFallback(
      'getChatCompletionWithHistory',
      async () => {
        try {
          const completion = await this.openai.chat.completions.create({
            messages: messages,
            model: model,
            max_completion_tokens: MAX_TOKENS_CHAT,
          });
          OpenAIService.reportUsage(completion, onUsage);
          return withTruncationNotice(completion.choices[0]);
        } catch (error) {
          logger.error('Error getting chat completion from OpenAI with history', { error });
          throw error;
        }
      },
      (anthropic) => anthropic.getChatCompletionWithHistory(messages, undefined, onUsage),
      true,
    );
  }

  public async getChatCompletionWithTools(
    userMessage: string,
    systemPrompt: string,
    tools: OpenAI.Chat.Completions.ChatCompletionTool[],
    model: string = CONFIG.MODELS.TOOLS
  ): Promise<OpenAI.Chat.Completions.ChatCompletionMessage | null> {
    return this.getChatCompletionWithToolsAndHistory(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
      tools,
      model
    );
  }

  public async getChatCompletionWithToolsAndHistory(
    messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
    tools: OpenAI.Chat.Completions.ChatCompletionTool[],
    model: string = CONFIG.MODELS.TOOLS,
    onUsage?: (usage: LlmUsage) => void
  ): Promise<OpenAI.Chat.Completions.ChatCompletionMessage | null> {
    return OpenAIService.withFallback(
      'getChatCompletionWithToolsAndHistory',
      async () => {
        try {
          const completion = await this.openai.chat.completions.create({
            messages: messages,
            model: model,
            tools: tools,
            tool_choice: "auto",
            max_completion_tokens: MAX_TOKENS_AGENT,
            ...reasoningEffortFor(model, tools),
          });
          OpenAIService.reportUsage(completion, onUsage);
          return withTruncatedMessageNotice(completion.choices[0]);
        } catch (error) {
          logger.error('Error getting chat completion from OpenAI with tools and history', { error });
          throw error;
        }
      },
      (anthropic) => anthropic.getChatCompletionWithToolsAndHistory(messages, tools, undefined, onUsage),
      true,
    );
  }

  /**
   * Escolhe uma das `options` para o `input` (ou `null`), com a saída restrita pelo schema (BE-INCR-KIT-SETOR-EMENDA-1
   * PR-K3, item 7c; L1 de 13/10). Modelo = `FALLBACK` (`gpt-6-luna`), com reserva no Haiku da Anthropic.
   * Erro da API sobe para o chamador (a sugestão fiscal o trata como "sem sugestão").
   */
  public async classifyIntoEnum(input: string, systemPrompt: string, options: readonly string[]): Promise<string | null> {
    if (options.length === 0) return null;
    return OpenAIService.withFallback(
      'classifyIntoEnum',
      async () => {
        const completion = await this.openai.chat.completions.create({
          model: CONFIG.MODELS.FALLBACK,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: input },
          ],
          response_format: buildEnumResponseFormat(options),
          max_completion_tokens: 50,
        });
        return parseEnumChoice(completion.choices[0]?.message?.content, options);
      },
      (anthropic) => anthropic.classifyIntoEnum(input, systemPrompt, options),
      false,
    );
  }

  /**
   * Escolhe ZERO OU MAIS `options` para o `input`, com a saída restrita pelo schema (W5 item 9 — irmão do
   * `classifyIntoEnum`, mesmo modelo `FALLBACK`). Erro da API sobe para o chamador.
   */
  public async classifyIntoEnumSet(input: string, systemPrompt: string, options: readonly string[]): Promise<string[]> {
    if (options.length === 0) return [];
    return OpenAIService.withFallback(
      'classifyIntoEnumSet',
      async () => {
        const completion = await this.openai.chat.completions.create({
          model: CONFIG.MODELS.FALLBACK,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: input },
          ],
          response_format: buildEnumSetResponseFormat(options),
          max_completion_tokens: 100,
        });
        return parseEnumSetChoice(completion.choices[0]?.message?.content, options);
      },
      (anthropic) => anthropic.classifyIntoEnumSet(input, systemPrompt, options),
      false,
    );
  }

  /**
   * Conversa com saída presa a um `json_schema` strict (W6 item 6, F-W6-4 a — mesma técnica do `classifyIntoEnum`,
   * mesmo modelo `FALLBACK`). Devolve o conteúdo cru; quem chama relê com Zod. Erro da API sobe para o chamador.
   */
  public async completeWithJsonSchema(
    messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
    responseFormat: OpenAI.ResponseFormatJSONSchema,
  ): Promise<string | null> {
    return OpenAIService.withFallback(
      'completeWithJsonSchema',
      async () => {
        const completion = await this.openai.chat.completions.create({
          model: CONFIG.MODELS.FALLBACK,
          messages,
          response_format: responseFormat,
          max_completion_tokens: MAX_TOKENS_CHAT,
        });
        return completion.choices[0]?.message?.content ?? null;
      },
      (anthropic) => anthropic.completeWithJsonSchema(messages, responseFormat),
      false,
    );
  }
}
