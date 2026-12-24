/**
 * RAG-PR-C item 22: toda chamada de IA do RAG grava uma linha em `DocumentAiUsage`; com a chave do usuário, o teto
 * mensal é conferido antes. O consumo vem do `LlmBudgetService` (turnos + documentos, emenda do item 23).
 */
import {
  RagOrcamentoEsgotadoError,
  type EmbeddingResolution,
  type EmbeddingUsageMeter,
  type EmbeddingUse,
} from '@/lib/embedding/EmbeddingProvider';
import type { IDocumentAiUsageRepository } from '../repositories/DocumentAiUsageRepository';

export class DocumentAiUsageMeter implements EmbeddingUsageMeter {
  constructor(
    private readonly usage: IDocumentAiUsageRepository,
    private readonly budget: { usedThisMonth(credentialId: string): Promise<number> },
  ) {}

  async assertWithinBudget(r: EmbeddingResolution): Promise<void> {
    if (!r.credentialId || r.monthlyTokenBudget === null || r.monthlyTokenBudget === undefined) return;
    if ((await this.budget.usedThisMonth(r.credentialId)) >= r.monthlyTokenBudget) throw new RagOrcamentoEsgotadoError();
  }

  async record(userId: string, r: EmbeddingResolution, use: EmbeddingUse, promptTokens: number): Promise<void> {
    await this.usage.create({
      userId,
      documentId: use.documentId,
      kind: use.kind,
      source: r.source,
      credentialId: r.credentialId ?? null,
      model: r.model,
      promptTokens,
    });
  }
}
