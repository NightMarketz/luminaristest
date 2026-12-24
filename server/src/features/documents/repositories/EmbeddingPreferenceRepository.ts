/** `User.embeddingProvider` (F-RAG-B3 a). */
import prisma from '@/lib/prisma';

export interface IEmbeddingPreferenceRepository {
  get(userId: string): Promise<string | null>;
  set(userId: string, provider: string | null): Promise<void>;
}

export class EmbeddingPreferenceRepository implements IEmbeddingPreferenceRepository {
  async get(userId: string): Promise<string | null> {
    return (await prisma.user.findUnique({ where: { id: userId }, select: { embeddingProvider: true } }))?.embeddingProvider ?? null;
  }

  async set(userId: string, provider: string | null): Promise<void> {
    await prisma.user.update({ where: { id: userId }, data: { embeddingProvider: provider } });
  }
}
