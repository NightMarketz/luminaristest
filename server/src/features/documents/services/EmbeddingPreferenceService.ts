/** RAG-PR-C itens 20 e 21: a escolha do provedor de embedding do próprio usuário; mudou, reindexa. */
import type { UserContext } from '@/lib/authUtils';
import { ForbiddenError, UnauthorizedError } from '@/lib/errors';
import type { EmbeddingProviderId } from '@/lib/embedding/EmbeddingProvider';
import type { IDocumentPolicy } from '../policies/IDocumentPolicy';
import type { IEmbeddingPreferenceRepository } from '../repositories/EmbeddingPreferenceRepository';
import type { DocumentReindexService } from './DocumentReindexService';

export type EmbeddingPreference = { provider: EmbeddingProviderId | null };

export class EmbeddingPreferenceService {
  constructor(
    private readonly preferences: IEmbeddingPreferenceRepository,
    private readonly policy: IDocumentPolicy,
    private readonly reindex: Pick<DocumentReindexService, 'scheduleForUser'>,
  ) {}

  async get(user: UserContext): Promise<EmbeddingPreference> {
    const userId = this.assertUser(user);
    return { provider: (await this.preferences.get(userId)) as EmbeddingProviderId | null };
  }

  async set(user: UserContext, provider: EmbeddingProviderId | null): Promise<EmbeddingPreference> {
    const userId = this.assertUser(user);
    if ((await this.preferences.get(userId)) !== provider) {
      await this.preferences.set(userId, provider);
      this.reindex.scheduleForUser(userId);
    }
    return { provider };
  }

  private assertUser(user: UserContext): string {
    if (!user.userId) throw new UnauthorizedError('Authentication required');
    if (!this.policy.canListAll(user)) throw new ForbiddenError('Embedding preference forbidden by policy');
    return user.userId;
  }
}
