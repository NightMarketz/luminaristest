/**
 * Porta da fila de documentos (BE-INCR-RAG-DOCUMENTOS RAG-PR-D, itens 24, 27 e 28). O job leva só `{ documentId }`:
 * o que fazer (processar ou reindexar) sai do estado do `Document` e dos carimbos, nunca do payload.
 */
import { z } from 'zod';

export const DOCUMENT_QUEUE_NAME = 'document-processing';
/** F-RAG-8: três tentativas, com espera que dobra. */
export const DOCUMENT_JOB_ATTEMPTS = 3;
export const DOCUMENT_JOB_BACKOFF_MS = 30_000;

export const DocumentJobSchema = z.object({ documentId: z.string().min(1) }).strict();
export type DocumentJob = z.infer<typeof DocumentJobSchema>;

/** Falha que não repete (F-RAG-E1). A mensagem é um código nosso: ela vai para o Redis, o log e o alerta. */
export class UnrecoverableDocumentError extends Error {
  constructor(code: string) {
    super(code);
    this.name = 'UnrecoverableDocumentError';
  }
}

export type DocumentJobHandler = {
  process(documentId: string, attempt: { finalAttempt: boolean }): Promise<void>;
  /** Falha final: sem mais tentativas. */
  failed(documentId: string, error: Error): Promise<void>;
  /** O job terminou bem e já saiu da fila: um pedido feito durante a execução pode ser enfileirado agora. */
  completed?(documentId: string): Promise<void>;
};

export interface DocumentQueue {
  /** Um job por documento: enquanto houver um esperando ou em execução, o pedido repetido não cria outro. */
  enqueue(documentId: string): Promise<void>;
  consume(handler: DocumentJobHandler): void;
  /** Há job esperando ou em execução para o documento. */
  has(documentId: string): Promise<boolean>;
  close(): Promise<void>;
}
