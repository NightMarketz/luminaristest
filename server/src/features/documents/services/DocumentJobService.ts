/**
 * O que a fila de documentos faz (RAG-PR-D itens 25 a 28). Cada job olha o estado do `Document` e dos carimbos:
 * arquivo em disco e documento em processamento ⇒ extrai e indexa; documento já indexado ⇒ reindexa o que estiver fora
 * do carimbo; contexto pendente ⇒ gera. Todo erro sai daqui como código nosso: a mensagem vai para o Redis, o log e o
 * alerta, e nenhum deles pode levar texto do documento.
 */
import type { IDocumentRepository } from '../repositories/IDocumentRepository';
import type { IChunkRepository } from '../repositories/IChunkRepository';
import type { IUserEmbedder } from '@/lib/embedding/UserEmbedder';
import {
  ERROS_DE_CHAVE_OU_PROVEDOR,
  EmbeddingProvedorError,
  RagOrcamentoEsgotadoError,
} from '@/lib/embedding/EmbeddingProvider';
import { LlmProviderError } from '@/lib/llm/LlmProvider';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import type { DocumentFileStore } from '@/lib/documentFileStore';
import { UnrecoverableDocumentError, type DocumentQueue } from '../ports/DocumentQueue';
import { DocumentStatus, type IDocument } from '../models/Document.model';
import { GeneratedContextSchema, type GeneratedContext } from '../dtos/DocumentDto';
import type { DocumentProcessingService } from './DocumentProcessingService';
import type { DocumentProcessingPipeline } from './DocumentProcessingPipeline';
import type { ChunkReindexService } from './ChunkReindexService';
import type { ContextOutput, DocumentContextGenerator } from './DocumentContextGenerator';

/** Avisos do contexto em `processingError` (F-RAG-B4 a): texto fixo, prefixado. */
export const CONTEXT_FAILED_WARNING = 'CONTEXTO: não foi possível gerar o resumo. O documento continua pesquisável.';
export const CONTEXT_TRUNCATED_WARNING = 'CONTEXTO: o documento é grande; o resumo considerou só o começo do texto.';
const GENERIC_FAILURE = 'Não foi possível processar o documento.';
const TEMPORARY_MAX_AGE_MS = 3_600_000;

const PERMANENT_LLM = new Set(['AUTH', 'BAD_REQUEST']);

/** F-RAG-E1: repetem 429, 5xx e timeout; chave recusada, pedido inválido e erro nosso de regra não repetem. */
export function isRetryable(error: unknown): boolean {
  if (error instanceof EmbeddingProvedorError) {
    const s = error.providerStatus;
    return s === null || s === 429 || s >= 500;
  }
  if (error instanceof LlmProviderError) return !PERMANENT_LLM.has(error.kind);
  if (error instanceof AppError) return error.statusCode >= 500 ? error.errorCode !== 'EMBEDDING_SEM_CREDENCIAL' : error.errorCode === 'EMBEDDING_CHAVE_MUDOU';
  return true;
}

const codeOf = (error: unknown): string => {
  if (error instanceof LlmProviderError) return `LLM_${error.kind}`;
  if (error instanceof AppError) return error.errorCode;
  return error instanceof Error ? error.name : 'UNKNOWN';
};

export type DocumentJobDeps = {
  documents: Pick<
    IDocumentRepository,
    'findById' | 'update' | 'updateContext' | 'runInTransaction' | 'findStuckProcessingIds' | 'failStuckProcessing' | 'findIdsAwaitingBudget'
  >;
  chunks: Pick<IChunkRepository, 'findStale'>;
  files: Pick<DocumentFileStore, 'read' | 'exists' | 'delete' | 'list' | 'purgeTemporary'>;
  queue: () => DocumentQueue;
  processing: Pick<DocumentProcessingService, 'extractText'>;
  pipeline: Pick<DocumentProcessingPipeline, 'processDocument'>;
  reindexer: Pick<ChunkReindexService, 'reindexDocument'>;
  generator: Pick<DocumentContextGenerator, 'generate'>;
  embedder: Pick<IUserEmbedder, 'currentStamp'>;
};

type ContextStatus = 'PENDING' | 'DONE' | 'FAILED';
const contextStatusOf = (document: IDocument) => (document.contextJson as { contextStatus?: ContextStatus } | null)?.contextStatus;
const recoverableByKey = (document: IDocument) =>
  (document.status === DocumentStatus.ERROR || document.status === DocumentStatus.FAILED) &&
  document.processingError !== null &&
  ERROS_DE_CHAVE_OU_PROVEDOR().includes(document.processingError);

export class DocumentJobService {
  constructor(private readonly deps: DocumentJobDeps) {}

  async process(documentId: string, attempt: { finalAttempt: boolean }): Promise<void> {
    try {
      await this.run(documentId, attempt);
    } catch (error) {
      if (error instanceof UnrecoverableDocumentError) throw error;
      logger.warn('Document job attempt failed', { documentId, code: codeOf(error) });
      const safe = new Error(codeOf(error));
      if (!isRetryable(error)) throw new UnrecoverableDocumentError(safe.message);
      throw safe;
    }
  }

  /** Falha final (F-RAG-8): o documento que ainda estava em processamento vira `FAILED` e o arquivo sai. */
  async failed(documentId: string): Promise<void> {
    const document = await this.deps.documents.findById(documentId);
    if (document && (document.status === DocumentStatus.PROCESSING || document.status === DocumentStatus.ERROR)) {
      await this.deps.documents.update(documentId, {
        status: DocumentStatus.FAILED,
        processingDate: new Date(),
        processingError: document.processingError ?? GENERIC_FAILURE,
      });
    }
    await this.deps.files.delete(documentId);
  }

  /** Chave ou provedor trocados enquanto o job rodava: o pedido foi ignorado pela fila, então confere e reenfileira. */
  async completed(documentId: string): Promise<void> {
    const document = await this.deps.documents.findById(documentId);
    // O upload que chegou enquanto um job vazio do mesmo documento rodava foi ignorado pela fila.
    if (document?.status === DocumentStatus.PROCESSING && (await this.deps.files.exists(documentId))) {
      await this.deps.queue().enqueue(documentId);
      return;
    }
    if (!document || document.status !== DocumentStatus.COMPLETED) return;
    const stamp = await this.deps.embedder.currentStamp(document.userId);
    const stale = await this.deps.chunks.findStale({ stamp, userId: document.userId, documentId, limit: 1 });
    if (stale.length > 0) await this.deps.queue().enqueue(documentId);
  }

  /** Item 27 (R18): reprova o que passou do prazo em `PROCESSING` e não tem job esperando nem em execução. */
  async failStuck(cutoff: Date): Promise<number> {
    const lost: string[] = [];
    for (const id of await this.deps.documents.findStuckProcessingIds(cutoff)) {
      if (!(await this.deps.queue().has(id))) lost.push(id);
    }
    const count = await this.deps.documents.failStuckProcessing(cutoff, lost);
    for (const id of lost) await this.deps.files.delete(id);
    return count;
  }

  /**
   * F-RAG-E3: arquivo em disco de um documento ainda por processar volta para a fila; o que sobrou de documento encerrado
   * ou apagado sai do disco. Item 22: quem espera orçamento também volta (o mês pode ter virado).
   */
  async sweep(): Promise<{ requeued: number; removed: number; awaitingBudget: number }> {
    let requeued = 0;
    let removed = await this.deps.files.purgeTemporary(TEMPORARY_MAX_AGE_MS);
    for (const id of await this.deps.files.list()) {
      const document = await this.deps.documents.findById(id);
      const pending =
        document !== null &&
        (document.status === DocumentStatus.PROCESSING ||
          document.status === DocumentStatus.ERROR ||
          (document.status === DocumentStatus.COMPLETED && contextStatusOf(document) === 'PENDING'));
      if (pending) {
        await this.deps.queue().enqueue(id);
        requeued++;
      } else {
        await this.deps.files.delete(id);
        removed++;
      }
    }
    const waiting = await this.deps.documents.findIdsAwaitingBudget();
    for (const id of waiting) await this.deps.queue().enqueue(id);
    return { requeued, removed, awaitingBudget: waiting.length };
  }

  private async run(documentId: string, attempt: { finalAttempt: boolean }): Promise<void> {
    const document = await this.deps.documents.findById(documentId);
    if (!document) {
      // Apagado com o job na fila: não há o que fazer nem o que repetir (§8.1).
      await this.deps.files.delete(documentId);
      return;
    }
    const unprocessed = document.status === DocumentStatus.PROCESSING || document.status === DocumentStatus.ERROR;
    if (unprocessed && (await this.deps.files.exists(documentId))) {
      await this.index(document, attempt);
    } else if (document.status === DocumentStatus.PROCESSING) {
      // Sem arquivo não há o que fazer. Pode ser um upload que ainda está gravando: quem reprova é o watchdog (R18).
      return;
    } else if (
      document.status === DocumentStatus.COMPLETED ||
      document.status === DocumentStatus.AWAITING_BUDGET ||
      recoverableByKey(document)
    ) {
      try {
        await this.deps.reindexer.reindexDocument(document.userId, documentId);
      } catch (error) {
        // Sem orçamento não é falha: o documento espera (F-RAG-B6 a).
        if (!(error instanceof RagOrcamentoEsgotadoError)) {
          // Quem esperava orçamento e agora esbarra na chave deixa de esperar: volta com a troca da chave.
          if (document.status === DocumentStatus.AWAITING_BUDGET && error instanceof AppError && !isRetryable(error)) {
            await this.fail(documentId, error.message);
          }
          throw error;
        }
        await this.deps.files.delete(documentId);
        return;
      }
    }
    await this.generateContext(documentId, attempt);
    await this.deps.files.delete(documentId);
  }

  private async index(document: IDocument, attempt: { finalAttempt: boolean }): Promise<void> {
    let text: string;
    try {
      const bytes = await this.deps.files.read(document.id);
      text = await this.deps.processing.extractText(new Uint8Array(bytes).buffer, document.mimeType);
    } catch (error) {
      return this.settleFailure(document.id, error, attempt, `Não foi possível ler o arquivo "${document.fileName}".`);
    }
    if (text.trim().length === 0) {
      await this.fail(document.id, `Não há texto para ler em "${document.fileName}".`);
      throw new UnrecoverableDocumentError('DOCUMENTO_SEM_TEXTO');
    }
    await this.deps.documents.update(document.id, {
      status: DocumentStatus.PROCESSING,
      textContent: text,
      processingDate: null,
      processingError: null,
    });
    const { failure } = await this.deps.pipeline.processDocument({ ...document, textContent: text }, text);
    if (failure !== undefined) return this.settleFailure(document.id, failure, attempt);
  }

  /** Repete ⇒ o documento continua `PROCESSING`; não repete ou era a última ⇒ `FAILED` com o texto já gravado. */
  private async settleFailure(documentId: string, error: unknown, attempt: { finalAttempt: boolean }, message?: string): Promise<never> {
    const retry = isRetryable(error) && !attempt.finalAttempt;
    if (retry) {
      await this.deps.documents.update(documentId, { status: DocumentStatus.PROCESSING, processingDate: null, processingError: null });
      throw error;
    }
    const current = await this.deps.documents.findById(documentId);
    await this.fail(documentId, current?.processingError ?? message ?? (error instanceof AppError ? error.message : GENERIC_FAILURE));
    if (!isRetryable(error)) throw new UnrecoverableDocumentError(codeOf(error));
    throw error;
  }

  private async fail(documentId: string, processingError: string): Promise<void> {
    await this.deps.documents.update(documentId, { status: DocumentStatus.FAILED, processingDate: new Date(), processingError });
  }

  private async generateContext(documentId: string, attempt: { finalAttempt: boolean }): Promise<void> {
    const document = await this.deps.documents.findById(documentId);
    if (!document || document.status !== DocumentStatus.COMPLETED || contextStatusOf(document) !== 'PENDING') return;
    let generated: { output: ContextOutput; truncated: boolean };
    try {
      generated = await this.deps.generator.generate(document);
    } catch (error) {
      if (error instanceof RagOrcamentoEsgotadoError) {
        await this.deps.documents.update(documentId, {
          status: DocumentStatus.AWAITING_BUDGET,
          processingDate: null,
          processingError: error.message,
        });
        return;
      }
      if (isRetryable(error) && !attempt.finalAttempt) throw error;
      // F-RAG-B4 a: não reprova o documento. A mensagem do provedor não vai ao campo nem ao log.
      logger.warn('Document context generation failed', { documentId, code: codeOf(error) });
      await this.finishContext(document, 'FAILED', CONTEXT_FAILED_WARNING);
      return;
    }
    await this.saveContext(documentId, generated.output);
    await this.finishContext(document, 'DONE', generated.truncated ? CONTEXT_TRUNCATED_WARNING : null);
  }

  /** Leitura e escrita na mesma tx: uma correção do usuário feita durante a geração não é sobrescrita. */
  private async saveContext(documentId: string, output: ContextOutput): Promise<void> {
    await this.deps.documents.runInTransaction(async (tx) => {
      const current = await this.deps.documents.findById(documentId, tx);
      if (!current) return;
      const previous: GeneratedContext | null = current.generatedContext === null ? null : GeneratedContextSchema.parse(current.generatedContext);
      const edited = previous?.userEditedFields ?? [];
      const next: GeneratedContext = GeneratedContextSchema.parse({
        version: 1,
        documentType: edited.includes('documentType') ? previous!.documentType : output.documentType,
        entities: edited.includes('entities') ? previous!.entities : output.entities,
        userEditedFields: edited,
      });
      await this.deps.documents.updateContext(
        documentId,
        { generatedContext: next, ...(edited.includes('summary') ? {} : { summary: output.summary }) },
        tx,
      );
    });
  }

  private async finishContext(document: IDocument, contextStatus: ContextStatus, processingError: string | null): Promise<void> {
    await this.deps.documents.update(document.id, {
      status: DocumentStatus.COMPLETED,
      contextJson: { ...(document.contextJson ?? {}), contextStatus },
      processingDate: document.processingDate ?? new Date(),
      processingError,
    });
  }
}
