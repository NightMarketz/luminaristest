/**
 * RAG-PR-C item 21: reindexação por usuário quando a resolução da chave muda. Roda em memória (a fila persistida é do
 * RAG-PR-D): uma por usuário de cada vez, e um pedido durante a execução gera mais uma passada.
 */
import { logger } from '@/lib/logger';
import { AppError } from '@/lib/errors';
import type { ChunkReindexService } from './ChunkReindexService';

export class DocumentReindexService {
  private readonly running = new Map<string, Promise<void>>();
  private readonly again = new Set<string>();

  constructor(private readonly reindexer: Pick<ChunkReindexService, 'reindex'>) {}

  scheduleForUser(userId: string): void {
    if (this.running.has(userId)) {
      this.again.add(userId);
      return;
    }
    this.running.set(userId, this.run(userId));
  }

  /** Espera o que está em andamento (testes e desligamento). */
  async idle(): Promise<void> {
    while (this.running.size > 0) await Promise.all(this.running.values());
  }

  private async run(userId: string): Promise<void> {
    await Promise.resolve(); // sai da requisição antes de começar
    do {
      this.again.delete(userId);
      try {
        await this.reindexer.reindex({ userId });
      } catch (error) {
        logger.warn('Document reindex failed', { userId, code: error instanceof AppError ? error.errorCode : 'UNKNOWN' });
      }
    } while (this.again.has(userId));
    this.running.delete(userId);
  }
}
