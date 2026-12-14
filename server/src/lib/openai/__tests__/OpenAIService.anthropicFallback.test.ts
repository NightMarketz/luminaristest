/**
 * Reserva do OpenAIService na Anthropic (decisão do dono, 2026-12-11): gpt-6-luna primário, claude-haiku-5-5 de
 * reserva. Troca de provedor só com `ANTHROPIC_API_KEY` presente e erro transitório (429, 5xx) ou modelo ausente
 * (404). 401 e 400 NÃO trocam. Sem chave, o erro sobe como antes (BRD F-56.1).
 */
import { APIError } from 'openai';
import { OpenAIService } from '../OpenAIService';
import { AnthropicService } from '../../anthropic/AnthropicService';
import { LlmProviderError } from '../../llm/LlmProvider';
import { logger } from '../../logger';

const apiError = (status: number) => new APIError(status, { message: `e${status}` }, `e${status}`, new Headers());

function openAiRejecting(error: unknown): OpenAIService {
  const anterior = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = anterior ?? 'teste';
  const service = new OpenAIService();
  process.env.OPENAI_API_KEY = anterior;
  const create = jest.fn(async () => {
    throw error;
  });
  Object.assign(service as unknown as { openai: unknown }, { openai: { chat: { completions: { create } } } });
  // `getChatCompletion` lê o singleton (RequestLock), não `this`.
  Object.assign(OpenAIService as unknown as { instance: unknown }, { instance: service });
  return service;
}

function fakeAnthropic() {
  const fake = {
    getChatCompletion: jest.fn(async () => 'haiku-chat'),
    getChatCompletionWithHistory: jest.fn(async () => 'haiku-hist'),
    getChatCompletionWithToolsAndHistory: jest.fn(async () => ({ role: 'assistant', content: 'haiku-tools', refusal: null })),
    classifyIntoEnum: jest.fn(async () => 'A'),
    classifyIntoEnumSet: jest.fn(async () => ['A']),
    completeWithJsonSchema: jest.fn(async () => '{"ok":true}'),
  };
  Object.assign(AnthropicService as unknown as { instance: unknown }, { instance: fake });
  return fake;
}

describe('OpenAIService → reserva Anthropic (claude-haiku-5-5)', () => {
  const anterior = process.env.ANTHROPIC_API_KEY;
  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'teste';
  });
  afterEach(() => {
    if (anterior === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = anterior;
    Object.assign(AnthropicService as unknown as { instance: unknown }, { instance: undefined });
    Object.assign(OpenAIService as unknown as { instance: unknown }, { instance: undefined });
  });

  it.each([429, 500, 503, 404])('OpenAI %i com chave ⇒ responde o Haiku', async (status) => {
    const fake = fakeAnthropic();
    const s = openAiRejecting(apiError(status));
    await expect(s.getChatCompletionWithHistory([{ role: 'user', content: `x${status}` }])).resolves.toBe('haiku-hist');
    await expect(s.getChatCompletion(`q-fallback-${status}`, 'sys')).resolves.toBe('haiku-chat');
    await expect(s.getChatCompletionWithToolsAndHistory([{ role: 'user', content: 'x' }], [])).resolves.toMatchObject({ content: 'haiku-tools' });
    await expect(s.classifyIntoEnum('x', 'sys', ['A'])).resolves.toBe('A');
    await expect(s.classifyIntoEnumSet('x', 'sys', ['A'])).resolves.toEqual(['A']);
    await expect(
      s.completeWithJsonSchema([{ role: 'user', content: 'x' }], { type: 'json_schema', json_schema: { name: 'n' } }),
    ).resolves.toBe('{"ok":true}');
    expect(fake.getChatCompletionWithHistory).toHaveBeenCalledTimes(1);
  });

  it('cada desvio emite integration.failed (gate P5) com tipo, status e modelo da reserva', async () => {
    fakeAnthropic();
    const spy = jest.spyOn(logger, 'event');
    try {
      await openAiRejecting(apiError(429)).getChatCompletionWithHistory([{ role: 'user', content: 'log' }]);
      expect(spy).toHaveBeenCalledWith('warn', 'integration.failed', 'llm fallback to anthropic', {
        integration: 'openai',
        op: 'getChatCompletionWithHistory',
        kind: 'RATE_LIMIT',
        status: 429,
        fallbackModel: 'claude-haiku-5-5',
      });
    } finally {
      spy.mockRestore();
    }
  });

  it.each([401, 400])('OpenAI %i NÃO troca de provedor', async (status) => {
    const fake = fakeAnthropic();
    const err = await openAiRejecting(apiError(status))
      .getChatCompletionWithHistory([{ role: 'user', content: 'x' }])
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LlmProviderError);
    expect(fake.getChatCompletionWithHistory).not.toHaveBeenCalled();
  });

  it('sem ANTHROPIC_API_KEY o 429 sobe como RATE_LIMIT (comportamento anterior)', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const fake = fakeAnthropic();
    const err = await openAiRejecting(apiError(429))
      .getChatCompletionWithHistory([{ role: 'user', content: 'x' }])
      .catch((e: unknown) => e);
    expect((err as LlmProviderError).kind).toBe('RATE_LIMIT');
    expect(fake.getChatCompletionWithHistory).not.toHaveBeenCalled();
  });
});
