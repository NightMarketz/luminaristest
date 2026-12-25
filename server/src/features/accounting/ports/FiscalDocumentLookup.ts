import type { AccountingScope } from '../../platform/public/accountingScope.types';

/**
 * Porta do CENTRO para "este documento fiscal existe neste escopo?" (BE-INCR-PAIS-NA-BORDA-F5 P2; `ADR-PAIS-NA-BORDA`). O
 * anexo (`DocumentAttachmentService`) confere o alvo antes de gravar, sem conhecer a nota do país: o BR implementa em
 * `paises/br/adapters/FiscalDocumentLookupBr` e a factory é o único lugar que o monta. Argumento OBRIGATÓRIO do construtor,
 * como as portas de `LedgerPorts`.
 */
export interface FiscalDocumentLookup {
  documentExists(scope: AccountingScope, documentId: string): Promise<boolean>;
  /** A tentativa de envio de um documento. */
  attemptExists(scope: AccountingScope, attemptId: string): Promise<boolean>;
}
