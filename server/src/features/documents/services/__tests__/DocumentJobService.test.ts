/** Falha na reindexação pela fila (RAG-PR-D item 25): o que repete, o que não repete e quem deixa de esperar orçamento. */
import { EmbeddingProvedorError, RagOrcamentoEsgotadoError } from '@/lib/embedding/EmbeddingProvider';
import { UnrecoverableDocumentError } from '../../ports/DocumentQueue';
import { DocumentStatus } from '../../models/Document.model';
import { DocumentJobService, type DocumentJobDeps } from '../DocumentJobService';

const ID = 'cdocumento0000000000000001';

function build(status: DocumentStatus, failure: unknown) {
  const update = jest.fn();
  const remove = jest.fn();
  const service = new DocumentJobService({
    documents: { findById: jest.fn().mockResolvedValue({ id: ID, userId: 'u', status, processingError: null, contextJson: null }), update },
    files: { exists: jest.fn().mockResolvedValue(false), delete: remove },
    reindexer: { reindexDocument: jest.fn().mockRejectedValue(failure) },
  } as unknown as DocumentJobDeps);
  return { run: () => service.process(ID, { finalAttempt: false }), update, remove };
}

it('chave recusada não repete e não mexe no status do documento já concluído', async () => {
  const job = build(DocumentStatus.COMPLETED, new EmbeddingProvedorError(true, 401));
  await expect(job.run()).rejects.toBeInstanceOf(UnrecoverableDocumentError);
  expect(job.update).not.toHaveBeenCalled();
});

it('quem esperava orçamento e esbarra na chave deixa de esperar: FAILED com a mensagem da chave', async () => {
  const failure = new EmbeddingProvedorError(true, 401);
  const job = build(DocumentStatus.AWAITING_BUDGET, failure);
  await expect(job.run()).rejects.toBeInstanceOf(UnrecoverableDocumentError);
  expect(job.update).toHaveBeenCalledWith(ID, expect.objectContaining({ status: DocumentStatus.FAILED, processingError: failure.message }));
});

it('falha passageira repete e o documento segue esperando', async () => {
  const job = build(DocumentStatus.AWAITING_BUDGET, new EmbeddingProvedorError(false, 429));
  await expect(job.run()).rejects.not.toBeInstanceOf(UnrecoverableDocumentError);
  expect(job.update).not.toHaveBeenCalled();
});

it('sem orçamento não é falha: o job termina', async () => {
  const job = build(DocumentStatus.AWAITING_BUDGET, new RagOrcamentoEsgotadoError());
  await expect(job.run()).resolves.toBeUndefined();
  expect(job.update).not.toHaveBeenCalled();
});
