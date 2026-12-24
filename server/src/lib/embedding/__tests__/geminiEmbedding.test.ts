/** RAG-PR-C item 19 — adaptador Gemini @768. A resposta do provedor é fixture: nenhuma chamada real. */
import { GeminiEmbeddingProvider, type GeminiEmbedClient } from '../GeminiEmbeddingProvider';
import { EmbeddingProvedorError } from '../EmbeddingProvider';
import { logger } from '@/lib/logger';

const values = (dims: number) => Array.from({ length: dims }, () => 0.5);
const clientWith = (embedContent: GeminiEmbedClient['models']['embedContent']) => () => ({ models: { embedContent } });

describe('GeminiEmbeddingProvider', () => {
  it('pede outputDimensionality 768 e devolve um vetor por texto, em lotes de 100', async () => {
    const embedContent = jest.fn(async ({ contents }: { contents: string[] }) => ({
      embeddings: contents.map(() => ({ values: values(768) })),
    }));
    const out = await new GeminiEmbeddingProvider(clientWith(embedContent)).embed({
      apiKey: 'k',
      texts: Array.from({ length: 101 }, () => 'abcdefgh'),
    });
    expect(embedContent).toHaveBeenCalledTimes(2);
    expect(embedContent).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'gemini-embedding-001', config: expect.objectContaining({ outputDimensionality: 768 }) }),
    );
    expect(out.vectors).toHaveLength(101);
    expect(out.vectors.every((v) => v.length === 768)).toBe(true);
    expect(out.promptTokens).toBe(202); // sem contagem do provedor: 4 caracteres por token
  });

  it('usa a contagem do provedor quando vem, e avisa a cada lote', async () => {
    const onBatch = jest.fn(async () => {});
    const embedContent = async ({ contents }: { contents: string[] }) => ({
      embeddings: contents.map(() => ({ values: values(768) })),
      usageMetadata: { promptTokenCount: contents.length * 3 },
    });
    const out = await new GeminiEmbeddingProvider(clientWith(embedContent)).embed({
      apiKey: 'k',
      texts: Array.from({ length: 101 }, () => 'abcdefgh'),
      onBatch,
    });
    expect(out.promptTokens).toBe(303);
    expect(onBatch.mock.calls).toEqual([[300], [3]]);
  });

  it('contagem estimada → aviso no log só com números; contagem do provedor → sem aviso', async () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation((() => logger) as never);
    const answer = (usageMetadata?: { promptTokenCount: number }) =>
      clientWith(async () => ({ embeddings: [{ values: values(768) }], usageMetadata }));
    await new GeminiEmbeddingProvider(answer({ promptTokenCount: 3 })).embed({ apiKey: 'CHAVE-X', texts: ['TEXTO-Y'] });
    expect(warn).not.toHaveBeenCalled();
    await new GeminiEmbeddingProvider(answer()).embed({ apiKey: 'CHAVE-X', texts: ['TEXTO-Y'] });
    expect(warn.mock.calls).toEqual([[expect.stringContaining('estimated'), { model: 'gemini-embedding-001', texts: 1, tokens: 2 }]]);
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/CHAVE-X|TEXTO-Y/);
    warn.mockRestore();
  });

  it('dimensão ou quantidade diferente ⇒ erro', async () => {
    const wrong = new GeminiEmbeddingProvider(clientWith(async () => ({ embeddings: [{ values: values(3072) }] })));
    await expect(wrong.embed({ apiKey: 'k', texts: ['a'] })).rejects.toThrow(/expected 768, got 3072/);
    await expect(wrong.embed({ apiKey: 'k', texts: ['a', 'b'] })).rejects.toThrow(/expected 2, got 1/);
  });

  it.each([
    [400, 'API key not valid. Please pass a valid API key.', 'EMBEDDING_CHAVE_RECUSADA'],
    [403, 'denied', 'EMBEDDING_CHAVE_RECUSADA'],
    [429, 'quota', 'EMBEDDING_PROVEDOR_INDISPONIVEL'],
    [400, 'input too long', 'EMBEDDING_PROVEDOR_INDISPONIVEL'],
  ])('erro %s "%s" → %s, sem a mensagem do provedor', async (status, message, code) => {
    const provider = new GeminiEmbeddingProvider(
      clientWith(async () => {
        throw Object.assign(new Error(message), { status });
      }),
    );
    const err = await provider.embed({ apiKey: 'k', texts: ['a'] }).catch((e) => e);
    expect(err).toBeInstanceOf(EmbeddingProvedorError);
    expect(err.errorCode).toBe(code);
    expect(err.message).not.toContain(message);
    expect(err.cause).toBeUndefined();
  });
});
