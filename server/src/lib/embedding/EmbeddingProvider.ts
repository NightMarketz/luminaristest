/**
 * Porta de embedding — BE-INCR-RAG-DOCUMENTOS §2.3 (itens 5 e 6).
 * O carimbo (`stamp`) identifica o espaço vetorial: `<provider>:<model>@<dims>`. Indexação e pergunta usam o MESMO
 * resolvedor, então o carimbo de quem grava e de quem busca sempre bate.
 */
import { AppError } from '@/lib/errors';

export const EMBEDDING_DIMS = 768 as const;

export type EmbeddingProviderId = 'openai' | 'gemini';

export interface EmbeddingProvider {
  readonly id: EmbeddingProviderId;
  /** `promptTokens`: o que o provedor informou; sem informação dele, estimativa (RAG-PR-C item 22). */
  embed(input: EmbedInput): Promise<EmbedOutput>;
}

export type EmbedInput = {
  apiKey: string;
  texts: string[];
  /**
   * O adaptador chama antes de CADA request ao provedor e não chama se isto lançar (RAG-PR-C item 22: o teto vale por
   * lote, não por documento).
   */
  beforeBatch?: () => Promise<void>;
  /** Chamado a cada lote que o provedor respondeu, antes do seguinte: o gasto fica gravado mesmo se um lote falhar. */
  onBatch?: (promptTokens: number) => Promise<void>;
};

export type EmbedOutput = { vectors: Float32Array[]; model: string; dims: 768; promptTokens: number };

export type EmbeddingResolution = {
  provider: EmbeddingProviderId;
  apiKey: string;
  model: string;
  dims: typeof EMBEDDING_DIMS;
  stamp: string;
  source: 'USER' | 'INSTANCE';
  /** Só com `source = 'USER'`: a credencial que paga a chamada e o teto dela (null = sem teto). */
  credentialId?: string;
  monthlyTokenBudget?: number | null;
};

/** Para que a chamada de embedding é feita — vai para a linha de `DocumentAiUsage` (item 22). */
export type EmbeddingUse = { kind: 'EMBED_INDEX' | 'EMBED_QUERY'; documentId: string | null };

/** Orçamento e registro de uso, chamados em volta de cada chamada ao provedor. */
export interface EmbeddingUsageMeter {
  assertWithinBudget(resolution: EmbeddingResolution): Promise<void>;
  record(userId: string, resolution: EmbeddingResolution, use: EmbeddingUse, promptTokens: number): Promise<void>;
}

export interface EmbeddingKeyResolver {
  resolve(userId: string): Promise<EmbeddingResolution>;
}

export function embeddingStamp(provider: EmbeddingProviderId, model: string, dims: number): string {
  return `${provider}:${model}@${dims}`;
}

/** Nenhuma chave para gerar embedding (item 6; régua A3). */
export class EmbeddingSemCredencialError extends AppError {
  constructor() {
    super('Nenhuma chave de embedding configurada para indexar ou buscar documentos.', 503, 'EMBEDDING_SEM_CREDENCIAL');
    Object.setPrototypeOf(this, EmbeddingSemCredencialError.prototype);
  }
}

/** Orçamento mensal da credencial do usuário estourado (F-RAG-B6 a): não chama e não cai na chave da instância. */
export class RagOrcamentoEsgotadoError extends AppError {
  constructor() {
    super('O orçamento mensal de IA da sua chave acabou. Aumente o teto ou aguarde o próximo mês.', 409, 'RAG_ORCAMENTO_ESGOTADO');
    Object.setPrototypeOf(this, RagOrcamentoEsgotadoError.prototype);
  }
}

/**
 * Falha do provedor de embedding com texto nosso (§8.1). O erro original NÃO vai junto (nem como `cause`): a mensagem
 * do provedor pode repetir pedaços da chave.
 */
export class EmbeddingProvedorError extends AppError {
  constructor(recusada: boolean, readonly providerStatus: number | null) {
    super(
      recusada
        ? 'O provedor de IA recusou a chave cadastrada. Cadastre a chave de novo.'
        : 'O provedor de IA não respondeu à geração do índice. Tente de novo em instantes.',
      recusada ? 502 : 503,
      recusada ? 'EMBEDDING_CHAVE_RECUSADA' : 'EMBEDDING_PROVEDOR_INDISPONIVEL',
    );
    Object.setPrototypeOf(this, EmbeddingProvedorError.prototype);
  }
}

/** A chave mudou em todas as tentativas de indexar o documento. */
export class EmbeddingChaveMudouError extends AppError {
  constructor() {
    super('A chave de IA mudou durante a indexação. Envie o documento de novo.', 409, 'EMBEDDING_CHAVE_MUDOU');
    Object.setPrototypeOf(this, EmbeddingChaveMudouError.prototype);
  }
}

/**
 * Mensagens de `processingError` que uma reindexação completa desfaz: a falha foi da chave ou do provedor, não do
 * documento.
 */
export const ERROS_DE_CHAVE_OU_PROVEDOR = (): string[] => [
  new EmbeddingProvedorError(true, null).message,
  new EmbeddingProvedorError(false, null).message,
  new EmbeddingSemCredencialError().message,
  new EmbeddingChaveMudouError().message,
];

/** Traduz o erro do SDK (OpenAI: às vezes em `cause`; Gemini: `ApiError.status`). */
export function toEmbeddingProviderError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const e = error as { status?: unknown; message?: unknown; cause?: { status?: unknown } } | null;
  const raw = e?.status ?? e?.cause?.status;
  const status = typeof raw === 'number' ? raw : null;
  // O Gemini responde 400 (não 401) para chave inválida.
  const badKey = status === 400 && /API_KEY_INVALID|API key not valid/i.test(String(e?.message ?? ''));
  return new EmbeddingProvedorError(status === 401 || status === 403 || badKey, status);
}
