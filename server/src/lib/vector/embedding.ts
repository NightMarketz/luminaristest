import OpenAI from 'openai';
import { logger } from '@/lib/logger';
import { AppError } from '@/lib/errors';

export interface IEmbeddingService {
  /**
   * Generates an embedding vector for the given text
   * @param text - The text to generate embedding for
   * @returns Promise that resolves to the embedding vector
   * @throws {Error} If embedding generation fails
   */
  embedText(text: string): Promise<number[]>;

  /**
   * Generates embedding vectors for an array of texts in a single API call.
   * @param texts - The texts to generate embeddings for
   * @returns Promise that resolves to an array of embedding vectors (same order as input)
   * @throws {Error} If embedding generation fails
   */
  embedTexts(
    texts: string[],
    onUsage?: (promptTokens: number) => void | Promise<void>,
    beforeBatch?: () => Promise<void>,
  ): Promise<number[][]>;
}

/** Erro vindo do provedor: a mensagem dele pode repetir pedaços da chave, então nem o log nem a mensagem a levam. */
function providerStatus(error: unknown): number | undefined {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : undefined;
}

function safeReason(error: unknown): string {
  const status = providerStatus(error);
  if (status !== undefined) return `provider status ${status}`;
  return error instanceof Error ? error.message : 'Unknown error';
}

export interface EmbeddingOptions {
  /** The OpenAI API key */
  apiKey: string;
  /** The model to use for embeddings @default 'text-embedding-3-small' */
  model?: string;
  /** The expected dimension of the embedding vector @default 1536 */
  expectedDimension?: number;
  /** RAG-PR-A item 5: pede ao endpoint a dimensão reduzida (text-embedding-3 aceita `dimensions`). Omitido = nativa. */
  dimensions?: number;
  /** Per-request timeout in ms (SDK-level) @default 30000 */
  timeoutMs?: number;
  /** Bounded automatic retries on transient failures (SDK-level) @default 2 */
  maxRetries?: number;
}

/** Entradas por request de embeddings (o endpoint limita entradas e tokens por request). */
const EMBEDDING_BATCH_SIZE = 100;

/**
 * Embedding service backed by OpenAI. Resilience (timeout + bounded retries) uses the OpenAI SDK's
 * built-in options — no custom retry code. (Formerly named `OpenAIService`; renamed to avoid the
 * clash with the chat client in `lib/openai/OpenAIService.ts`.)
 */
export class EmbeddingService implements IEmbeddingService {
  private client: OpenAI;
  private model: string;
  private expectedDimension: number;
  private dimensions?: number;

  constructor(options: EmbeddingOptions) {
    if (!options.apiKey) {
      throw new Error('OpenAI API key is required');
    }

    this.client = new OpenAI({
      apiKey: options.apiKey,
      timeout: options.timeoutMs ?? 30_000,
      maxRetries: options.maxRetries ?? 2,
    });
    this.model = options.model || 'text-embedding-3-small';
    this.expectedDimension = options.expectedDimension || options.dimensions || 1536;
    this.dimensions = options.dimensions;
  }

  public async embedText(text: string): Promise<number[]> {
    if (!text || typeof text !== 'string') {
      throw new Error('Text must be a non-empty string');
    }

    logger.debug('Generating embedding for text', { textLength: text.length, model: this.model });

    try {
      const response = await this.client.embeddings.create({ model: this.model, input: text, ...(this.dimensions ? { dimensions: this.dimensions } : {}) });
      const embedding = response.data[0]?.embedding;

      if (!embedding || !Array.isArray(embedding)) {
        throw new Error('Invalid embedding response format');
      }

      if (embedding.length !== this.expectedDimension) {
        const errorMessage = `Invalid embedding dimension: expected ${this.expectedDimension}, got ${embedding.length}`;
        logger.error(errorMessage, { expected: this.expectedDimension, actual: embedding.length, model: this.model });
        throw new Error(errorMessage);
      }

      logger.debug('Successfully generated embedding', {
        textLength: text.length,
        vectorLength: embedding.length,
        model: this.model,
      });

      return embedding;
    } catch (error) {
      const errorMessage = safeReason(error);
      logger.error('Failed to generate embedding', { error: errorMessage, textLength: text.length, model: this.model });
      const status = providerStatus(error);
      throw new Error(`Failed to generate embedding: ${errorMessage}`, { cause: status === undefined ? error : { status } });
    }
  }

  /**
   * Generates embedding vectors for an array of texts in a single API call.
   * The OpenAI embeddings endpoint accepts an array of inputs, so this issues
   * one request for all texts instead of N sequential requests.
   */
  public async embedTexts(
    texts: string[],
    onUsage?: (promptTokens: number) => void | Promise<void>,
    beforeBatch?: () => Promise<void>,
  ): Promise<number[][]> {
    if (!texts || texts.length === 0) {
      return [];
    }

    logger.debug('Generating batch embeddings', {
      count: texts.length,
      model: this.model
    });

    try {
      // Lotes de EMBEDDING_BATCH_SIZE: um documento grande num request só estoura o limite de entradas/tokens do endpoint.
      const embeddings: number[][] = [];
      for (let start = 0; start < texts.length; start += EMBEDDING_BATCH_SIZE) {
        await beforeBatch?.();
        const response = await this.client.embeddings.create({
          model: this.model,
          input: texts.slice(start, start + EMBEDDING_BATCH_SIZE),
          ...(this.dimensions ? { dimensions: this.dimensions } : {}),
        });

        await onUsage?.(response.usage?.prompt_tokens ?? 0);

        // OpenAI returns embeddings in the same order as the input array
        embeddings.push(...response.data
          .sort((a, b) => a.index - b.index)
          .map(item => {
            if (!item.embedding || !Array.isArray(item.embedding)) {
              throw new Error('Invalid embedding response format');
            }
            if (item.embedding.length !== this.expectedDimension) {
              throw new Error(
                `Invalid embedding dimension: expected ${this.expectedDimension}, got ${item.embedding.length}`
              );
            }
            return item.embedding;
          }));
      }

      logger.debug('Successfully generated batch embeddings', {
        count: embeddings.length,
        model: this.model
      });

      return embeddings;
    } catch (error) {
      // Erro nosso com nome (teto do mês) sai como está: não é falha do provedor.
      if (error instanceof AppError) throw error;
      const errorMessage = safeReason(error);
      logger.error('Failed to generate batch embeddings', {
        error: errorMessage,
        count: texts.length,
        model: this.model
      });
      // `cause` só quando há status HTTP: é o que o adaptador lê para separar chave recusada de indisponibilidade.
      const status = providerStatus(error);
      throw new Error(`Failed to generate batch embeddings: ${errorMessage}`, status === undefined ? {} : { cause: { status } });
    }
  }
}

// Lazy default singleton — built on first use, NOT at import, so importing this module has no side
// effect and needs no key (the key is only required when an embedding is actually requested).
let defaultEmbeddingService: IEmbeddingService | null = null;

function getDefaultEmbeddingService(): IEmbeddingService {
  if (!defaultEmbeddingService) {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY environment variable is not set');
    }
    defaultEmbeddingService = new EmbeddingService({
      apiKey: process.env.OPENAI_API_KEY,
      model: 'text-embedding-3-small',
      expectedDimension: 1536,
    });
  }
  return defaultEmbeddingService;
}

/** Convenience binding to the default service; resolves the singleton lazily on first call. */
export const embedText = (text: string): Promise<number[]> => getDefaultEmbeddingService().embedText(text);

/** Batch embedding helper — issues a single API call for all input texts (lazy singleton). */
export const embedTexts = (texts: string[]): Promise<number[][]> => getDefaultEmbeddingService().embedTexts(texts);
