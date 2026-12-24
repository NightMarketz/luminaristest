/**
 * RAG-PR-A item 10 — reindexação. Refaz o embedding, a partir de `Chunk.text`, de todo trecho sem carimbo ou com
 * carimbo diferente do atual do dono. É também a migração de saída do índice externo antigo: os trechos antigos não têm vetor local.
 * Roda por usuário (o carimbo é do resolvedor de cada um) e em páginas por id.
 * Também refaz o trecho que tem o carimbo atual mas não tem linha na vec0 (arquivo de vetores perdido, restaurado de
 * outro instante, ou SQL que falhou depois do delete do vetor): o carimbo vive na `Chunk`, o vetor noutro arquivo, e
 * os dois podem divergir (achado 2 da revisão do #1121).
 */
import type { IChunkRepository } from '../repositories/IChunkRepository';
import type { IChunkVectorRepository } from '../repositories/IChunkVectorRepository';
import type { IDocumentRepository } from '../repositories/IDocumentRepository';
import type { IUserEmbedder } from '@/lib/embedding/UserEmbedder';
import { RagOrcamentoEsgotadoError } from '@/lib/embedding/EmbeddingProvider';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';

/** `awaitingBudget` e `failed`: usuários que ficaram para trás (sem orçamento; outra falha). */
export type ReindexSummary = { users: number; reindexed: number; awaitingBudget: number; failed: number };

export class ChunkReindexService {
  constructor(
    private readonly chunks: Pick<IChunkRepository, 'findStale' | 'findStamped' | 'setEmbeddingStamp' | 'findOwnerIdsWithChunks'>,
    private readonly vectors: Pick<IChunkVectorRepository, 'upsert' | 'findPresentChunkIds'>,
    private readonly embedder: IUserEmbedder,
    private readonly pageSize = 100,
    private readonly documents?: Pick<IDocumentRepository, 'markAwaitingBudget' | 'completeReindexed'>,
  ) {}

  async reindex(opts: { userId?: string } = {}): Promise<ReindexSummary> {
    const userIds = opts.userId ? [opts.userId] : await this.chunks.findOwnerIdsWithChunks();
    const summary: ReindexSummary = { users: userIds.length, reindexed: 0, awaitingBudget: 0, failed: 0 };
    for (const userId of userIds) {
      // A falha de um usuário (chave recusada, sem orçamento) não para os outros.
      try {
        await this.reindexUser(userId, summary);
      } catch (error) {
        if (error instanceof RagOrcamentoEsgotadoError) {
          summary.awaitingBudget += 1;
          continue;
        }
        summary.failed += 1;
        logger.warn('Chunk reindex failed for user', { userId, code: error instanceof AppError ? error.errorCode : 'UNKNOWN' });
      }
    }
    return summary;
  }

  /** Um documento só (job da fila, RAG-PR-D item 28). Lança: o job decide se repete. */
  async reindexDocument(userId: string, documentId: string): Promise<void> {
    await this.reindexUser(userId, { users: 1, reindexed: 0, awaitingBudget: 0, failed: 0 }, documentId);
  }

  private async reindexUser(userId: string, summary: ReindexSummary, documentId?: string): Promise<void> {
    const stamp = await this.embedder.currentStamp(userId);
    let pageDocumentIds: string[] = [];
    try {
      let afterId: string | undefined;
      for (;;) {
        const page = await this.chunks.findStale({ stamp, userId, documentId, afterId, limit: this.pageSize });
        if (page.length === 0) break;
        pageDocumentIds = page.map((c) => c.documentId);
        summary.reindexed += await this.embedAndStore(userId, page);
        afterId = page[page.length - 1].id;
      }
      // 2ª passada: carimbo atual na Chunk, vetor ausente na vec0 — ou presente com outro carimbo (vec0 restaurada de
      // antes de uma troca de modelo), que a busca filtra por `embedding_model` e não enxerga.
      afterId = undefined;
      for (;;) {
        const page = await this.chunks.findStamped({ stamp, userId, documentId, afterId, limit: this.pageSize });
        if (page.length === 0) break;
        const present = await this.vectors.findPresentChunkIds(page.map((c) => c.id), stamp);
        const missing = page.filter((c) => !present.has(c.id));
        pageDocumentIds = missing.map((c) => c.documentId);
        summary.reindexed += await this.embedAndStore(userId, missing);
        afterId = page[page.length - 1].id;
      }
    } catch (error) {
      if (error instanceof RagOrcamentoEsgotadoError) {
        await this.documents?.markAwaitingBudget(userId, stamp, [...new Set(pageDocumentIds)], error.message);
      }
      throw error;
    }
    await this.documents?.completeReindexed(userId, stamp, documentId);
  }

  /** Uma chamada ao provedor por documento, para a linha de uso levar o `documentId`. */
  private async embedAndStore(userId: string, page: { id: string; text: string; documentId: string }[]): Promise<number> {
    const byDocument = new Map<string, { id: string; text: string }[]>();
    for (const c of page) byDocument.set(c.documentId, [...(byDocument.get(c.documentId) ?? []), c]);
    for (const [documentId, chunks] of byDocument) {
      const embedded = await this.embedder.embed(userId, chunks.map((c) => c.text), { kind: 'EMBED_INDEX', documentId });
      await this.vectors.upsert(chunks.map((c, i) => ({ chunkId: c.id, userId, stamp: embedded.stamp, vector: embedded.vectors[i] })));
      await this.chunks.setEmbeddingStamp(chunks.map((c) => c.id), embedded.stamp, embedded.dims);
    }
    return page.length;
  }
}
