/**
 * RAG-PR-C item 22: toda chamada de IA do RAG grava uma linha em `DocumentAiUsage`; com a chave do usuário, o teto
 * mensal é conferido antes. O consumo vem do `LlmBudgetService` (turnos + documentos, emenda do item 23).
 */
import {
  RagOrcamentoEsgotadoError,
  type EmbeddingResolution,
  type EmbeddingUsageMeter,
} from '@/lib/embedding/EmbeddingProvider';
import type { IDocumentAiUsageRepository } from '../repositories/DocumentAiUsageRepository';

/** Quem paga a chamada: vale para o embedding e para o contexto gerado (RAG-PR-D). */
export type PaidKey = Pick<EmbeddingResolution, 'source' | 'model' | 'credentialId' | 'monthlyTokenBudget'>;
export type PaidUse = { kind: 'EMBED_INDEX' | 'EMBED_QUERY' | 'CONTEXT'; documentId: string | null };

export class DocumentAiUsageMeter implements EmbeddingUsageMeter {
  constructor(
    private readonly usage: IDocumentAiUsageRepository,
    private readonly budget: { usedThisMonth(credentialId: string): Promise<number> },
  ) {}

  async assertWithinBudget(r: PaidKey): Promise<void> {
    if (!r.credentialId || r.monthlyTokenBudget === null || r.monthlyTokenBudget === undefined) return;
    if ((await this.budget.usedThisMonth(r.credentialId)) >= r.monthlyTokenBudget) throw new RagOrcamentoEsgotadoError();
  }

  async record(userId: string, r: PaidKey, use: PaidUse, promptTokens: number, completionTokens = 0): Promise<void> {
    await this.usage.create({
      userId,
      documentId: use.documentId,
      kind: use.kind,
      source: r.source,
      credentialId: r.credentialId ?? null,
      model: r.model,
      promptTokens,
      completionTokens,
    });
  }
}
