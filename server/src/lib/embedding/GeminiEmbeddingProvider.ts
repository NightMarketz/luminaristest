/**
 * Adaptador Gemini da porta `EmbeddingProvider` (RAG-PR-C item 19; SDK `@google/genai`), com `outputDimensionality: 768`.
 * A `vec0` compara por cosseno, então o vetor reduzido não precisa ser normalizado.
 */
import { GoogleGenAI } from '@google/genai';
import { EMBEDDING_DIMS, toEmbeddingProviderError, type EmbedOutput, type EmbeddingProvider } from './EmbeddingProvider';

export const GEMINI_EMBEDDING_MODEL = 'gemini-embedding-001';

/** Entradas por request. */
const BATCH_SIZE = 100;
const TIMEOUT_MS = 30_000;

/** Resposta do `embedContent` no que o adaptador lê (a fixture grava esse formato). */
export type GeminiEmbedResponse = { embeddings?: Array<{ values?: number[]; statistics?: { tokenCount?: number } }> };
export type GeminiEmbedClient = {
  models: {
    embedContent(req: {
      model: string;
      contents: string[];
      config: { outputDimensionality: number; httpOptions: { timeout: number } };
    }): Promise<GeminiEmbedResponse>;
  };
};

const defaultClient = (apiKey: string): GeminiEmbedClient => new GoogleGenAI({ apiKey }) as unknown as GeminiEmbedClient;

/** A API de desenvolvedor do Gemini não devolve a contagem: estimativa de 4 caracteres por token. */
const estimateTokens = (text: string): number => Math.ceil(text.length / 4);

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly id = 'gemini' as const;

  constructor(private readonly clientFor: (apiKey: string) => GeminiEmbedClient = defaultClient) {}

  async embed(input: { apiKey: string; texts: string[] }): Promise<EmbedOutput> {
    const client = this.clientFor(input.apiKey);
    const vectors: Float32Array[] = [];
    let promptTokens = 0;
    for (let start = 0; start < input.texts.length; start += BATCH_SIZE) {
      const texts = input.texts.slice(start, start + BATCH_SIZE);
      let res: GeminiEmbedResponse;
      try {
        res = await client.models.embedContent({
          model: GEMINI_EMBEDDING_MODEL,
          contents: texts,
          config: { outputDimensionality: EMBEDDING_DIMS, httpOptions: { timeout: TIMEOUT_MS } },
        });
      } catch (error) {
        throw toEmbeddingProviderError(error);
      }
      const embeddings = res.embeddings ?? [];
      if (embeddings.length !== texts.length) {
        throw new Error(`Invalid embedding count: expected ${texts.length}, got ${embeddings.length}`);
      }
      embeddings.forEach((e, i) => {
        if (e.values?.length !== EMBEDDING_DIMS) {
          throw new Error(`Invalid embedding dimension: expected ${EMBEDDING_DIMS}, got ${e.values?.length ?? 0}`);
        }
        vectors.push(Float32Array.from(e.values));
        promptTokens += e.statistics?.tokenCount ?? estimateTokens(texts[i]);
      });
    }
    return { vectors, model: GEMINI_EMBEDDING_MODEL, dims: EMBEDDING_DIMS, promptTokens };
  }
}
