import { IDocument } from '../models/Document.model';
import { IDocumentRepository } from '../repositories/IDocumentRepository';
import type { IChunkVectorRepository } from '../repositories/IChunkVectorRepository';
import type { DocumentFileStore } from '@/lib/documentFileStore';
import type { DocumentQueue } from '../ports/DocumentQueue';
import { UserContext } from '../../../lib/authUtils';
import { NotFoundError, ForbiddenError, ValidationError, UnauthorizedError, AppError } from '../../../lib/errors';
import {
  GeneratedContextSchema,
  type GeneratedContext,
  type UpdateDocumentContextDto,
  type UserEditableContextField,
} from '../dtos/DocumentDto';
import { DocumentContextUpdateInput } from '../models/Document.model';
import type { IDocumentPolicy } from '../policies/IDocumentPolicy';
import { DocumentStatus, DocumentPurpose } from '../models/Document.model';
import { logger } from '@/lib/logger';

/**
 * Service implementation for Document business logic.
 * Handles all business operations for Document entities.
 */
export class DocumentService {
  constructor(
    private readonly repository: IDocumentRepository,
    private readonly vectorRepository: IChunkVectorRepository,
    private readonly policy: IDocumentPolicy,
    private readonly files: Pick<DocumentFileStore, 'write' | 'delete'>,
    private readonly queue: () => DocumentQueue,
  ) {}

  /**
   * Retrieves all documents for a user with pagination
   */
  async getAllDocuments(userContext: UserContext, page: number, limit: number) {
    if (!userContext.userId) throw new UnauthorizedError('Authentication required');
    if (!this.policy.canListAll(userContext)) throw new ForbiddenError('Document listing forbidden by policy');
    return this.repository.findAll(userContext.userId, page, limit);
  }

  /**
   * Retrieves all documents for a user, returning only id and fileName.
   * Optimized for populating selection lists in the UI.
   */
  async getDocumentListForUser(userContext: UserContext): Promise<{ id: string; fileName: string }[]> {
    if (!userContext.userId) throw new UnauthorizedError('Authentication required');
    if (!this.policy.canListAll(userContext)) throw new ForbiddenError('Document listing forbidden by policy');
    return this.repository.findAllForUser(userContext.userId);
  }

  /**
   * Retrieves a specific document by ID
   */
  async getDocumentById(id: string, userContext: UserContext): Promise<IDocument> {
    if (!userContext.userId) throw new UnauthorizedError('Authentication required');

    const document = await this.repository.findById(id);
    if (!document) {
      throw new NotFoundError('Document not found');
    }
    // Returns 404 (not 403) for a non-owned document so existence isn't leaked.
    if (!this.policy.canView(userContext, document)) {
      throw new NotFoundError('Document not found');
    }
    return document;
  }

  /**
   * Handles document upload and starts async processing
   */
  async createDocument(
    fileBuffer: ArrayBuffer,
    fileName: string,
    fileType: string,
    fileSize: number,
    userContext: UserContext,
    documentPurpose: DocumentPurpose = DocumentPurpose.DATA_ANALYSIS
  ): Promise<IDocument> {
    if (!userContext.userId) throw new UnauthorizedError('Authentication required');
    if (!this.policy.canCreate(userContext)) throw new ForbiddenError('Document creation forbidden by policy');

    let mimeType: string;
    switch (fileType.toUpperCase()) {
      case 'PDF':
        mimeType = 'application/pdf';
        break;
      case 'DOCX':
        mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        break;
      case 'XLSX':
        mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        break;
      default:
        throw new ValidationError(`Unsupported file type: ${fileType}`);
    }

    const doc = await this.repository.create({
      userId: userContext.userId,
      fileName,
      fileType: fileType.toUpperCase() as 'PDF' | 'DOCX' | 'XLSX',
      fileSize,
      textContent: '',
      status: DocumentStatus.PROCESSING,
      mimeType: mimeType,
      documentPurpose: documentPurpose,
    });

    // RAG-PR-D item 23: a requisição só grava os bytes e enfileira; a extração é do job.
    try {
      await this.files.write(doc.id, new Uint8Array(fileBuffer));
      await this.queue().enqueue(doc.id);
    } catch (error) {
      logger.error('Document upload could not be queued', { documentId: doc.id, errorName: error instanceof Error ? error.name : typeof error });
      await this.discardUpload(doc.id);
      throw new AppError('Não foi possível receber o arquivo agora. Tente de novo em instantes.', 503, 'DOCUMENTO_FILA_INDISPONIVEL');
    }

    return doc;
  }

  /** Upload que não entrou na fila não deixa arquivo nem registro para trás (§8.1). */
  private async discardUpload(documentId: string): Promise<void> {
    await this.removeFile(documentId);
    try {
      await this.repository.delete(documentId);
    } catch (error) {
      logger.error('Document upload: could not remove the record', { documentId, errorName: error instanceof Error ? error.name : typeof error });
    }
  }

  /** O que não sair aqui sai na varredura (`DocumentMaintenanceScheduler`). */
  private async removeFile(documentId: string): Promise<void> {
    try {
      await this.files.delete(documentId);
    } catch (error) {
      logger.error('Could not remove the uploaded file', { documentId, errorName: error instanceof Error ? error.name : typeof error });
    }
  }

  /**
   * Deletes a document and its chunks/vectors
   */
  async deleteDocument(id: string, userContext: UserContext): Promise<void> {
    if (!userContext.userId) throw new UnauthorizedError('Authentication required');

    const document = await this.repository.findById(id);
    if (!document) {
      throw new NotFoundError('Document not found');
    }
    if (!this.policy.canDelete(userContext, document)) {
      throw new ForbiddenError('Access denied to delete document');
    }
    // RAG-PR-A item 9, caminho (2): a vec0 mora num arquivo próprio, fora da transação do Prisma.
    // 1. Vetores PRIMEIRO. Se falhar, nada no SQL foi tocado.
    await this.vectorRepository.deleteByDocument(id);
    // 2. Trechos + documento no SQL (uma transação). Se falhar depois do passo 1, os vetores já saíram e o SQL está
    //    intacto (a busca não acha o documento até o `rag:reindex`); vetor que sobrar some no VecOrphanSweepScheduler.
    try {
      await this.repository.deleteWithChunks(id);
    } catch (err) {
      logger.error('deleteDocument: SQL delete failed after the vectors were removed', { documentId: id, error: err });
      throw err;
    }
    // Job pendente encontra o documento ausente e não faz nada.
    await this.removeFile(id);
  }

  /**
   * Correção do usuário (RAG-PR-B item 18, F-RAG-4): `fileName`, `documentPurpose`, `summary` e os campos corrigíveis
   * do contexto gerado (`documentType`, `entities`). Status e estatísticas do processamento não passam por aqui — o
   * pipeline os grava pelo repositório. Todo campo do contexto corrigido entra em `userEditedFields` (o pipeline do
   * RAG-PR-D não sobrescreve campo editado). Leitura do contexto atual e escrita na mesma tx: duas correções
   * concorrentes não perdem a marca uma da outra.
   */
  async updateDocumentContext(
    id: string,
    data: UpdateDocumentContextDto,
    userContext: UserContext
  ): Promise<IDocument> {
    if (!userContext.userId) throw new UnauthorizedError('Authentication required');

    return this.repository.runInTransaction(async (tx) => {
      const document = await this.repository.findById(id, tx);
      if (!document) {
        throw new NotFoundError('Document not found');
      }
      if (!this.policy.canUpdate(userContext, document)) {
        throw new ForbiddenError('Access denied to update document');
      }

      const edited = (['summary', 'documentType', 'entities'] as const).filter((k) => data[k] !== undefined);
      const update: DocumentContextUpdateInput = {
        ...(data.fileName !== undefined && { fileName: data.fileName }),
        ...(data.documentPurpose !== undefined && { documentPurpose: data.documentPurpose }),
        ...(data.summary !== undefined && { summary: data.summary }),
      };
      if (edited.length > 0) {
        const current = currentGeneratedContext(document.generatedContext);
        const next: GeneratedContext = GeneratedContextSchema.parse({
          ...current,
          ...(data.documentType !== undefined && { documentType: data.documentType }),
          ...(data.entities !== undefined && { entities: data.entities }),
          userEditedFields: [...new Set<UserEditableContextField>([...current.userEditedFields, ...edited])],
        });
        update.generatedContext = next;
      }
      return this.repository.updateContext(id, update, tx);
    });
  }
}

/**
 * Contexto gravado (ou o vazio, antes do pipeline gerar). Valor gravado fora do `GeneratedContextSchema` não é
 * remendado em silêncio: o `parse` lança e a correção falha com 500, para o defeito aparecer.
 */
function currentGeneratedContext(stored: Record<string, unknown> | null): GeneratedContext {
  if (stored === null) return { version: 1, documentType: null, entities: [], userEditedFields: [] };
  return GeneratedContextSchema.parse(stored);
}
