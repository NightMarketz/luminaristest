import Anthropic from '@anthropic-ai/sdk';
import type OpenAI from 'openai';
import { logger } from '../logger';
import type { LlmMessage, LlmToolDef } from '../llm/LlmProvider';
import { toArgsRecord } from '../llm/LlmProvider';
import {
  fromAnthropicResponse,
  toAnthropicRequest,
  toProviderError as toAnthropicProviderError,
  type AnthropicMessageResponse,
  type AnthropicRequest,
} from '../llm/AnthropicLlmProvider';
import {
  buildEnumResponseFormat,
  buildEnumSetResponseFormat,
  parseEnumChoice,
  parseEnumSetChoice,
  TRUNCATED_REPLY_NOTICE,
} from '../llm/structuredChoice';
import type { LlmUsage } from '../openai/llmUsage';

/**
 * Espelho do `OpenAIService` sobre a Anthropic (mesmos métodos públicos, mesmos tipos de entrada e saída no formato
 * OpenAI), usado como RESERVA quando o modelo primário da OpenAI falha com erro transitório ou some (404).
 * Chave da plataforma em `ANTHROPIC_API_KEY` (opcional: sem ela não há reserva). Embeddings NÃO existem na Anthropic e
 * seguem só na OpenAI.
 */
export const ANTHROPIC_FALLBACK_MODEL = 'claude-haiku-5-5';

const MAX_TOKENS_CHAT = 1024; // mesmo teto do OpenAIService (R11)
const MAX_TOKENS_AGENT = 2048;

type ToolChoice = { type: 'auto' } | { type: 'tool'; name: string };
type ServiceRequest = AnthropicRequest & { tool_choice?: ToolChoice };
type ServiceResponse = AnthropicMessageResponse & { stop_reason?: string | null };

/** Fatia do cliente que o serviço usa: o teste injeta um falso no campo `anthropic`. */
export interface AnthropicServiceClient {
  messages: { create(body: ServiceRequest): Promise<ServiceResponse> };
}

type OpenAiMessageParam = OpenAI.Chat.Completions.ChatCompletionMessageParam;
type OpenAiTool = OpenAI.Chat.Completions.ChatCompletionTool;
type OpenAiAssistantMessage = OpenAI.Chat.Completions.ChatCompletionMessage;

/** Texto de um `content` OpenAI (string ou lista de partes); partes que não são texto são ignoradas. */
function textOf(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((p) => (p && typeof p === 'object' && (p as { type?: unknown }).type === 'text' ? String((p as { text?: unknown }).text ?? '') : ''))
    .join('');
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    return toArgsRecord(JSON.parse(raw));
  } catch {
    return {};
  }
}

/** Converte o histórico no formato OpenAI para a porta `LlmMessage`. */
export function fromOpenAiMessages(messages: readonly OpenAiMessageParam[]): LlmMessage[] {
  const out: LlmMessage[] = [];
  for (const m of messages) {
    if (m.role === 'system' || m.role === 'developer') out.push({ role: 'system', content: textOf(m.content) });
    else if (m.role === 'user') out.push({ role: 'user', content: textOf(m.content) });
    else if (m.role === 'tool') out.push({ role: 'tool', toolCallId: m.tool_call_id, content: textOf(m.content) });
    else if (m.role === 'assistant') {
      const toolCalls = (m.tool_calls ?? []).flatMap((c) =>
        c.type === 'function' ? [{ id: c.id, name: c.function.name, arguments: parseArgs(c.function.arguments) }] : [],
      );
      out.push({ role: 'assistant', content: textOf(m.content) || null, ...(toolCalls.length ? { toolCalls } : {}) });
    }
    // `function` (legado) não tem equivalente: descartado.
  }
  return out;
}

function fromOpenAiTools(tools: readonly OpenAiTool[]): LlmToolDef[] {
  return tools.flatMap((t) =>
    t.type === 'function'
      ? [{ name: t.function.name, description: t.function.description ?? '', parameters: (t.function.parameters ?? { type: 'object', properties: {} }) as Record<string, unknown> }]
      : [],
  );
}

export class AnthropicService {
  private anthropic: AnthropicServiceClient;
  private static instance: AnthropicService | undefined;

  constructor(private readonly model: string = ANTHROPIC_FALLBACK_MODEL) {
    if (!process.env.ANTHROPIC_API_KEY) {
      logger.error('[AnthropicService] ANTHROPIC_API_KEY is not set');
      throw new Error('Anthropic API key not configured.');
    }
    this.anthropic = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
      timeout: 60_000,
      maxRetries: 2,
    }) as unknown as AnthropicServiceClient;
  }

  public static getInstance(): AnthropicService {
    if (!AnthropicService.instance) AnthropicService.instance = new AnthropicService();
    return AnthropicService.instance;
  }

  /** Há chave para a reserva? Não lê nem expõe o valor. */
  public static isConfigured(): boolean {
    return Boolean(process.env.ANTHROPIC_API_KEY);
  }

  private async call(
    messages: LlmMessage[],
    maxTokens: number,
    extra: { tools?: LlmToolDef[]; toolChoice?: ToolChoice } = {},
    onUsage?: (usage: LlmUsage) => void,
  ): Promise<{ res: ServiceResponse; result: ReturnType<typeof fromAnthropicResponse> }> {
    const body: ServiceRequest = {
      ...toAnthropicRequest({ apiKey: '', model: this.model, messages, tools: extra.tools, maxTokens }),
      ...(extra.toolChoice ? { tool_choice: extra.toolChoice } : {}),
    };
    let res: ServiceResponse;
    try {
      res = await this.anthropic.messages.create(body);
    } catch (error) {
      logger.error('Error getting completion from Anthropic', { error });
      throw toAnthropicProviderError(error);
    }
    const result = fromAnthropicResponse(res);
    onUsage?.(result.usage);
    return { res, result };
  }

  private static withTruncation(res: ServiceResponse, content: string | null): string | null {
    return res.stop_reason === 'max_tokens' && content ? content + TRUNCATED_REPLY_NOTICE : content;
  }

  /** Saída estruturada: um tool forçado cujo `input_schema` é o schema; devolve o input como JSON. */
  private async structured(
    messages: LlmMessage[],
    name: string,
    schema: Record<string, unknown>,
    maxTokens: number,
  ): Promise<string | null> {
    const { res } = await this.call(
      messages,
      maxTokens,
      { tools: [{ name, description: 'Responda chamando esta ferramenta.', parameters: schema }], toolChoice: { type: 'tool', name } },
    );
    const block = res.content.find((b) => b.type === 'tool_use' && b.name === name);
    return block ? JSON.stringify(block.input ?? null) : null;
  }

  public async getChatCompletion(
    userMessage: string,
    systemPrompt: string = 'You are a helpful assistant.',
    onUsage?: (usage: LlmUsage) => void,
  ): Promise<string | null> {
    return this.getChatCompletionWithHistory(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
      undefined,
      onUsage,
    );
  }

  /** `_model` existe só para manter a assinatura do `OpenAIService`; a reserva usa sempre o modelo do serviço. */
  public async getChatCompletionWithHistory(
    messages: OpenAiMessageParam[],
    _model?: string,
    onUsage?: (usage: LlmUsage) => void,
  ): Promise<string | null> {
    const { res, result } = await this.call(fromOpenAiMessages(messages), MAX_TOKENS_CHAT, {}, onUsage);
    return AnthropicService.withTruncation(res, result.message.content);
  }

  public async getChatCompletionWithTools(
    userMessage: string,
    systemPrompt: string,
    tools: OpenAiTool[],
    _model?: string,
  ): Promise<OpenAiAssistantMessage | null> {
    return this.getChatCompletionWithToolsAndHistory(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
      tools,
    );
  }

  public async getChatCompletionWithToolsAndHistory(
    messages: OpenAiMessageParam[],
    tools: OpenAiTool[],
    _model?: string,
    onUsage?: (usage: LlmUsage) => void,
  ): Promise<OpenAiAssistantMessage | null> {
    const defs = fromOpenAiTools(tools);
    const { res, result } = await this.call(
      fromOpenAiMessages(messages),
      MAX_TOKENS_AGENT,
      defs.length ? { tools: defs, toolChoice: { type: 'auto' } } : {},
      onUsage,
    );
    const { toolCalls } = result.message;
    return {
      role: 'assistant',
      content: AnthropicService.withTruncation(res, result.message.content),
      refusal: null,
      ...(toolCalls?.length
        ? {
            tool_calls: toolCalls.map((c) => ({
              id: c.id,
              type: 'function' as const,
              function: { name: c.name, arguments: JSON.stringify(c.arguments) },
            })),
          }
        : {}),
    };
  }

  public async classifyIntoEnum(input: string, systemPrompt: string, options: readonly string[]): Promise<string | null> {
    if (options.length === 0) return null;
    const { json_schema } = buildEnumResponseFormat(options);
    const raw = await this.structured(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: input },
      ],
      json_schema.name,
      json_schema.schema,
      200,
    );
    return parseEnumChoice(raw, options);
  }

  public async classifyIntoEnumSet(input: string, systemPrompt: string, options: readonly string[]): Promise<string[]> {
    if (options.length === 0) return [];
    const { json_schema } = buildEnumSetResponseFormat(options);
    const raw = await this.structured(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: input },
      ],
      json_schema.name,
      json_schema.schema as unknown as Record<string, unknown>,
      300,
    );
    return parseEnumSetChoice(raw, options);
  }

  public async completeWithJsonSchema(
    messages: OpenAiMessageParam[],
    responseFormat: OpenAI.ResponseFormatJSONSchema,
  ): Promise<string | null> {
    const { name, schema } = responseFormat.json_schema;
    return this.structured(
      fromOpenAiMessages(messages),
      name,
      (schema ?? { type: 'object', properties: {} }) as Record<string, unknown>,
      MAX_TOKENS_CHAT,
    );
  }
}
