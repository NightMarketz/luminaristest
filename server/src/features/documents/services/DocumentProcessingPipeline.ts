import { IChunkRepository } from '../repositories/IChunkRepository';
import type { IChunkVectorRepository } from '../repositories/IChunkVectorRepository';
import type { IUserEmbedder } from '@/lib/embedding/UserEmbedder';
import { EmbeddingChaveMudouError, RagOrcamentoEsgotadoError } from '@/lib/embedding/EmbeddingProvider';
import { DocumentProcessingService } from './DocumentProcessingService';
import { IDocumentRepository } from '../repositories/IDocumentRepository';
import { IDocument, DocumentStatus } from '../models/Document.model';
import { DocumentContext } from '../models/DocumentContext';
import { logger } from '@/lib/logger';
import type { IUserRepository } from '../../users/repositories/IUserRepository';
import { AppError, NotFoundError } from '@/lib/errors';

const MAX_KEY_ATTEMPTS = 3;
const errorName = (error: unknown) => (error instanceof AppError ? error.errorCode : error instanceof Error ? error.name : typeof error);

export class DocumentProcessingPipeline {
  private chunkRepository: IChunkRepository;
  private vectorRepository: IChunkVectorRepository;
  private processingService: DocumentProcessingService;
  private documentRepository: IDocumentRepository;
  private userRepository: IUserRepository;

  constructor(
    chunkRepository: IChunkRepository,
    vectorRepository: IChunkVectorRepository,
    processingService: DocumentProcessingService,
    documentRepository: IDocumentRepository,
    userRepository: IUserRepository,
    private readonly embedder: IUserEmbedder
  ) {
    this.chunkRepository = chunkRepository;
    this.vectorRepository = vectorRepository;
    this.processingService = processingService;
    this.documentRepository = documentRepository;
    this.userRepository = userRepository;
  }

  /**
   * Não lança na falha: grava `ERROR` e devolve o erro em `failure`, para o job decidir se repete (RAG-PR-D item 25).
   * `summary` não é tocado aqui: quem o escreve é o contexto gerado e a correção do usuário.
   */
  public async processDocument(document: IDocument, text:string): Promise<{ failure?: unknown }> {
    const startTime = Date.now();
    const context: DocumentContext = {
      contextStatus: 'PENDING',
      processing: {
        totalChunks: 0,
        processedChunks: 0,
        failedChunks: 0,
        duration: 0,
        startTime: new Date().toISOString(),
        endTime: '',
      },
      statistics: this.calculateStatistics(text),
      errors: [],
    };

    try {
      logger.info(`Starting document processing for document ${document.id}`);

      await this.documentRepository.update(document.id, {
        status: DocumentStatus.PROCESSING,
        contextJson: context,
        processingDate: null,
        processingError: null,
      });

      // R26 aposentado (dono, 2026-10-29): sem extração estruturada; o dono do documento ainda tem de existir.
      const userRecord = await this.userRepository.getUserById(document.userId);
      if (!userRecord) {
        throw new NotFoundError(`User with id ${document.userId} not found for document ${document.id}`);
      }

      await this.processChunks(document, text, context);

      context.processing.duration = Date.now() - startTime;
      context.processing.endTime = new Date().toISOString();
      await this.documentRepository.update(document.id, {
        status: DocumentStatus.COMPLETED,
        processingDate: new Date(),
        contextJson: context,
        processingError: null,
      });
      logger.info(`Document ${document.id} processed successfully`);
      return {};
    } catch (error) {
      if (error instanceof RagOrcamentoEsgotadoError) {
        // F-RAG-B6 a: não é falha do documento. Os trechos ficam sem carimbo; a reindexação os completa depois.
        await this.documentRepository.update(document.id, {
          status: DocumentStatus.AWAITING_BUDGET,
          processingDate: null,
          contextJson: context,
          processingError: error.message,
        });
        return {};
      }
      await this.handleProcessingError(document, error, context, startTime);
      return { failure: error };
    }
  }

  /**
   * RAG-PR-A item 8 + §8.1: reprocessar é idempotente — os vetores e os trechos anteriores do documento saem antes
   * (vetor primeiro: a `vec0` resolve os ids pela `Chunk`). O lote de vetores entra numa transação só do arquivo de
   * vetor, então uma falha no meio não deixa vetor com o carimbo atual visível. O carimbo vai na `Chunk` depois.
   */
  private async processChunks(document: IDocument, text: string, context: DocumentContext): Promise<void> {
    await this.vectorRepository.deleteByDocument(document.id);
    await this.chunkRepository.deleteByDocument(document.id);

    const chunks = this.processingService.chunkText(text);
    context.processing.totalChunks = chunks.length;

    // Persist chunk records first so we have their IDs for the vector rows
    const chunkRecords: Array<{ id: string; text: string; index: number }> = [];
    for (let i = 0; i < chunks.length; i++) {
      try {
        const chunkText = chunks[i];
        const chunk = await this.chunkRepository.create({ text: chunkText, index: i, documentId: document.id });
        chunkRecords.push({ id: chunk.id, text: chunkText, index: i });
      } catch (error) {
        context.processing.failedChunks++;
        const errorMessage = 'Failed to persist a document chunk.';
        // Só a classe do erro: a mensagem do Prisma repete os argumentos, e neles vai o texto do documento.
        logger.error(`Error persisting chunk ${i} of document ${document.id}`, { errorName: errorName(error) });
        context.errors = context.errors || [];
        context.errors.push({ code: 'CHUNK_PROCESSING_ERROR', message: errorMessage, timestamp: new Date().toISOString() });
      }
    }

    if (chunkRecords.length === 0) {
      if (context.processing.failedChunks > 0) {
        throw new Error(`${context.processing.failedChunks} chunks failed to process.`);
      }
      return;
    }

    try {
      await this.embedWithCurrentKey(document, chunkRecords);
    } catch (error) {
      // Esperar o teto só vale com todos os trechos gravados: a reindexação completa carimbo, não recria trecho.
      if (error instanceof RagOrcamentoEsgotadoError && context.processing.failedChunks === 0) throw error;
      const errorMessage = 'Failed to generate the document embeddings.';
      logger.error(`Batch embedding failed for document ${document.id}`, { errorName: errorName(error) });
      // Com trecho que nem foi gravado, o erro fica genérico: a reindexação não pode dar o documento por completo (M1).
      const partial = context.processing.failedChunks > 0;
      context.processing.failedChunks += chunkRecords.length;
      context.errors = context.errors || [];
      context.errors.push({ code: 'CHUNK_PROCESSING_ERROR', message: errorMessage, timestamp: new Date().toISOString() });
      // Erro nomeado (chave recusada, sem chave) chega ao `processingError`; o resto fica genérico.
      throw error instanceof AppError && !partial ? error : new Error(errorMessage);
    }

    context.processing.processedChunks += chunkRecords.length;
    await this.documentRepository.update(document.id, {
      contextJson: context,
      status: DocumentStatus.PROCESSING,
      processingDate: null,
      processingError: null
    });

    if (context.processing.failedChunks > 0) {
      throw new Error(`${context.processing.failedChunks} chunks failed to process.`);
    }
  }

  /**
   * Gera e grava o índice. A chave pode ser cadastrada, trocada ou apagada no meio, e a reindexação disparada pela troca
   * pode já ter terminado: ao concluir (ou falhar) confere a resolução e, se mudou, refaz. No máximo `MAX_KEY_ATTEMPTS`.
   * A conferência vem depois de gravar o carimbo, então uma troca posterior a ela é pega pela reindexação.
   */
  private async embedWithCurrentKey(document: IDocument, chunks: Array<{ id: string; text: string }>): Promise<void> {
    for (let attempt = 1; attempt <= MAX_KEY_ATTEMPTS; attempt++) {
      const key = await this.embedder.currentKey(document.userId);
      try {
        // Um resolvedor só (item 6): o carimbo gravado é o mesmo que a busca vai pedir.
        const embedded = await this.embedder.embed(document.userId, chunks.map(c => c.text), { kind: 'EMBED_INDEX', documentId: document.id });
        await this.vectorRepository.upsert(
          chunks.map((c, j) => ({ chunkId: c.id, userId: document.userId, stamp: embedded.stamp, vector: embedded.vectors[j] })),
        );
        await this.chunkRepository.setEmbeddingStamp(chunks.map(c => c.id), embedded.stamp, embedded.dims);
        if ((await this.embedder.currentStamp(document.userId)) === embedded.stamp) return;
      } catch (error) {
        if (attempt === MAX_KEY_ATTEMPTS || (await this.embedder.currentKey(document.userId)) === key) throw error;
      }
      logger.info(`Embedding key changed while indexing document ${document.id}`, { attempt });
    }
    throw new EmbeddingChaveMudouError();
  }

  private async handleProcessingError(
    document: IDocument,
    error: unknown,
    context: DocumentContext,
    startTime: number
  ): Promise<void> {
    context.processing.duration = Date.now() - startTime;
    context.processing.endTime = new Date().toISOString();
    const errorMessage = error instanceof AppError ? error.message : 'Document processing failed.';
    context.errors = context.errors || [];
    context.errors.push({
      code: 'FATAL_PROCESSING_ERROR',
      message: errorMessage,
      timestamp: new Date().toISOString(),
    });
    logger.error(`Fatal error processing document ${document.id}`, { errorName: errorName(error) });
    await this.documentRepository.update(document.id, {
      status: DocumentStatus.ERROR,
      processingError: errorMessage,
      processingDate: new Date(),
      contextJson: context,
    });
  }

  private calculateStatistics(text: string): DocumentContext['statistics'] {
    const words = text.split(/\s+/).filter(function(word) { return word.length > 0; });
    const wordCount = words.length;
    const charCount = text.length;
    const avgWordLength = wordCount > 0 ? charCount / wordCount : 0;
    return {
      wordCount: wordCount,
      charCount: charCount,
      avgWordLength: avgWordLength,
    };
  }
}

