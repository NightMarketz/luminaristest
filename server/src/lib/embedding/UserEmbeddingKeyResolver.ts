/**
 * `EmbeddingKeyResolver` com a chave do usuário (RAG-PR-C item 20). Ordem: o provedor escolhido, se há chave dele;
 * senão a primeira chave OpenAI ou Gemini (por `createdAt`); senão a instância. A chave é lida pelo
 * `LlmCredentialService` (`keys`); nada é decifrado aqui. Chave recusada pelo provedor não cai na instância.
 */
import {
  EMBEDDING_DIMS,
  embeddingStamp,
  type EmbeddingKeyResolver,
  type EmbeddingProviderId,
  type EmbeddingResolution,
} from './EmbeddingProvider';
import { GEMINI_EMBEDDING_MODEL } from './GeminiEmbeddingProvider';
import { OPENAI_EMBEDDING_MODEL } from './OpenAIEmbeddingProvider';

const MODELS: Record<EmbeddingProviderId, string> = { openai: OPENAI_EMBEDDING_MODEL, gemini: GEMINI_EMBEDDING_MODEL };

export type EmbeddingCredential = { id: string; provider: string; monthlyTokenBudget: number | null; createdAt: Date };

export interface UserEmbeddingSources {
  listLive(userId: string): Promise<EmbeddingCredential[]>;
  findApiKey(userId: string, provider: EmbeddingProviderId): Promise<string | null>;
  chosenProvider(userId: string): Promise<string | null>;
}

const isEmbeddingProvider = (p: string): p is EmbeddingProviderId => p === 'openai' || p === 'gemini';

/**
 * A chave do usuário que paga a chamada: a do provedor escolhido, senão a mais antiga entre os provedores que servem.
 * Usada pelo embedding (OpenAI/Gemini) e pelo contexto gerado (os três, RAG-PR-D).
 */
export async function pickUserCredential(
  sources: Pick<UserEmbeddingSources, 'listLive' | 'chosenProvider'>,
  userId: string,
  serves: (provider: string) => boolean,
): Promise<EmbeddingCredential | null> {
  const usable = (await sources.listLive(userId))
    .filter((c) => serves(c.provider))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
  if (usable.length === 0) return null;
  const chosen = await sources.chosenProvider(userId);
  return usable.find((c) => c.provider === chosen) ?? usable[0];
}

export class UserEmbeddingKeyResolver implements EmbeddingKeyResolver {
  constructor(
    private readonly sources: UserEmbeddingSources,
    private readonly instance: EmbeddingKeyResolver,
  ) {}

  async resolve(userId: string): Promise<EmbeddingResolution> {
    const credential = await pickUserCredential(this.sources, userId, isEmbeddingProvider);
    if (!credential) return this.instance.resolve(userId);
    const provider = credential.provider as EmbeddingProviderId;
    const apiKey = await this.sources.findApiKey(userId, provider);
    if (!apiKey) return this.instance.resolve(userId); // apagada entre a listagem e a leitura

    return {
      provider,
      apiKey,
      model: MODELS[provider],
      dims: EMBEDDING_DIMS,
      stamp: embeddingStamp(provider, MODELS[provider], EMBEDDING_DIMS),
      source: 'USER',
      credentialId: credential.id,
      monthlyTokenBudget: credential.monthlyTokenBudget,
    };
  }
}
