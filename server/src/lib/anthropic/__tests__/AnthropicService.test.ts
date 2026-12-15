/**
 * Espelho Anthropic do `OpenAIService` (decisão do dono, 2026-12-11: gpt-6-luna em tudo, reserva no claude-haiku-5-5).
 * Trava: conversão do histórico OpenAI, tool_calls de volta no formato OpenAI, aviso de truncamento, saída estruturada
 * via tool forçado (enum, conjunto, json_schema) e erro do provedor com categoria.
 */
import { APIError } from '@anthropic-ai/sdk';
import {
  AnthropicService,
  ANTHROPIC_FALLBACK_MODEL,
  fromOpenAiMessages,
  type AnthropicServiceClient,
} from '../AnthropicService';
import { buildEnumResponseFormat, TRUNCATED_REPLY_NOTICE } from '../../llm/structuredChoice';
import { LlmProviderError } from '../../llm/LlmProvider';

type Create = jest.Mock<ReturnType<AnthropicServiceClient['messages']['create']>, Parameters<AnthropicServiceClient['messages']['create']>>;

function serviceWith(create: Create): AnthropicService {
  const anterior = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = 'teste';
  const service = new AnthropicService();
  if (anterior === undefined) delete process.env.ANTHROPIC_API_KEY;
  else process.env.ANTHROPIC_API_KEY = anterior;
  Object.assign(service as unknown as { anthropic: unknown }, { anthropic: { messages: { create } } });
  return service;
}

const text = (t: string, stop_reason = 'end_turn') => ({
  content: [{ type: 'text', text: t }],
  usage: { input_tokens: 7, output_tokens: 3 },
  stop_reason,
});
const toolUse = (name: string, input: unknown) => ({
  content: [{ type: 'tool_use', id: 'tu_1', name, input }],
  usage: { input_tokens: 5, output_tokens: 2 },
  stop_reason: 'tool_use',
});
const bodyOf = (create: Create, i = 0) => create.mock.calls[i][0] as unknown as Record<string, unknown>;

describe('AnthropicService (reserva do OpenAIService)', () => {
  it('sem ANTHROPIC_API_KEY o construtor recusa e isConfigured() é falso', () => {
    const anterior = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      expect(AnthropicService.isConfigured()).toBe(false);
      expect(() => new AnthropicService()).toThrow('Anthropic API key not configured.');
    } finally {
      if (anterior !== undefined) process.env.ANTHROPIC_API_KEY = anterior;
    }
  });

  it('fromOpenAiMessages: system/user/assistant com tool_calls/tool viram a porta LlmMessage', () => {
    expect(
      fromOpenAiMessages([
        { role: 'system', content: 'sys' },
        { role: 'user', content: [{ type: 'text', text: 'oi' }] },
        { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'f', arguments: '{"a":1}' } }] },
        { role: 'tool', tool_call_id: 'c1', content: 'ok' },
      ]),
    ).toEqual([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'oi' },
      { role: 'assistant', content: null, toolCalls: [{ id: 'c1', name: 'f', arguments: { a: 1 } }] },
      { role: 'tool', toolCallId: 'c1', content: 'ok' },
    ]);
  });

  it('getChatCompletion: usa o Haiku, separa o system e reporta o uso', async () => {
    const create: Create = jest.fn().mockResolvedValue(text('resposta'));
    const onUsage = jest.fn();
    await expect(serviceWith(create).getChatCompletion('pergunta', 'sys', onUsage)).resolves.toBe('resposta');
    const body = bodyOf(create);
    expect(body.model).toBe(ANTHROPIC_FALLBACK_MODEL);
    expect(ANTHROPIC_FALLBACK_MODEL).toBe('claude-haiku-5-5');
    expect(body.system).toBe('sys');
    expect(body.messages).toEqual([{ role: 'user', content: [{ type: 'text', text: 'pergunta' }] }]);
    expect(onUsage).toHaveBeenCalledWith(expect.objectContaining({ promptTokens: 7, completionTokens: 3 }));
  });

  it('stop_reason max_tokens acrescenta o aviso de resposta cortada', async () => {
    const create: Create = jest.fn().mockResolvedValue(text('meia resposta', 'max_tokens'));
    await expect(serviceWith(create).getChatCompletionWithHistory([{ role: 'user', content: 'x' }])).resolves.toBe(
      'meia resposta' + TRUNCATED_REPLY_NOTICE,
    );
  });

  it('getChatCompletionWithToolsAndHistory: tool_use volta como tool_calls no formato OpenAI', async () => {
    const create: Create = jest.fn().mockResolvedValue(toolUse('buscar', { termo: 'nf' }));
    const msg = await serviceWith(create).getChatCompletionWithToolsAndHistory(
      [{ role: 'user', content: 'x' }],
      [{ type: 'function', function: { name: 'buscar', description: 'd', parameters: { type: 'object', properties: {} } } }],
    );
    expect(msg?.tool_calls).toEqual([{ id: 'tu_1', type: 'function', function: { name: 'buscar', arguments: '{"termo":"nf"}' } }]);
    expect(bodyOf(create).tool_choice).toEqual({ type: 'auto' });
  });

  it('classifyIntoEnum: força o tool do schema e devolve a opção válida', async () => {
    const opcoes = ['A', 'B'] as const;
    const nome = buildEnumResponseFormat(opcoes).json_schema.name;
    const create: Create = jest.fn().mockResolvedValue(toolUse(nome, { key: 'B' }));
    await expect(serviceWith(create).classifyIntoEnum('x', 'sys', opcoes)).resolves.toBe('B');
    expect(bodyOf(create).tool_choice).toEqual({ type: 'tool', name: nome });
  });

  it('classifyIntoEnumSet: devolve só as opções válidas', async () => {
    const create: Create = jest.fn().mockImplementation(async (body) => toolUse(body.tool_choice && 'name' in body.tool_choice ? body.tool_choice.name : '', { keys: ['A', 'Z'] }));
    await expect(serviceWith(create).classifyIntoEnumSet('x', 'sys', ['A', 'B'])).resolves.toEqual(['A']);
  });

  it('completeWithJsonSchema: devolve o input do tool como JSON', async () => {
    const create: Create = jest.fn().mockResolvedValue(toolUse('w6', { ok: true }));
    await expect(
      serviceWith(create).completeWithJsonSchema([{ role: 'user', content: 'x' }], {
        type: 'json_schema',
        json_schema: { name: 'w6', schema: { type: 'object' } },
      }),
    ).resolves.toBe('{"ok":true}');
  });

  it('erro do SDK sobe como LlmProviderError com categoria', async () => {
    const create: Create = jest.fn().mockRejectedValue(new APIError(429, { type: 'error' }, 'slow', new Headers()));
    const err = await serviceWith(create).getChatCompletionWithHistory([{ role: 'user', content: 'x' }]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LlmProviderError);
    expect((err as LlmProviderError).kind).toBe('RATE_LIMIT');
  });
});
