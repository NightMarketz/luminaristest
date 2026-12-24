/**
 * RAG-PR-C item 21 + RAG-PR-D item 28: quando a resolução da chave muda, cada documento do usuário entra na fila de
 * documentos (um job por documento; o worker decide o que refazer pelos carimbos). Um pedido por usuário de cada vez.
 */
import { logger } from '@/lib/logger';
import { AppError } from '@/lib/errors';
import type { IDocumentRepository } from '../repositories/IDocumentRepository';
import type { DocumentQueue } from '../ports/DocumentQueue';

export class DocumentReindexService {
  private readonly running = new Map<string, Promise<void>>();
  private readonly again = new Set<string>();

  constructor(
    private readonly documents: Pick<IDocumentRepository, 'findAllForUser'>,
    private readonly queue: () => DocumentQueue,
  ) {}

  /** Devolve quantos documentos foram pedidos à fila. */
  async enqueueForUser(userId: string): Promise<number> {
    const documents = await this.documents.findAllForUser(userId);
    for (const { id } of documents) await this.queue().enqueue(id);
    return documents.length;
  }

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
        await this.enqueueForUser(userId);
      } catch (error) {
        logger.warn('Document reindex failed', { userId, code: error instanceof AppError ? error.errorCode : 'UNKNOWN' });
      }
    } while (this.again.has(userId));
    this.running.delete(userId);
  }
}
