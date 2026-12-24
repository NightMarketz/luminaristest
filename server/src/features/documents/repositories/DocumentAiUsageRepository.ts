import prisma from '@/lib/prisma';

export type DocumentAiUsageEntry = {
  userId: string;
  documentId: string | null;
  kind: 'EMBED_INDEX' | 'EMBED_QUERY' | 'CONTEXT';
  source: 'USER' | 'INSTANCE';
  credentialId: string | null;
  model: string;
  promptTokens: number;
  completionTokens?: number;
};

export interface IDocumentAiUsageRepository {
  create(entry: DocumentAiUsageEntry): Promise<void>;
}

export class DocumentAiUsageRepository implements IDocumentAiUsageRepository {
  async create(entry: DocumentAiUsageEntry): Promise<void> {
    await prisma.documentAiUsage.create({ data: entry });
  }
}
