import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import type { FiscalDocumentLookup } from '../../../ports/FiscalDocumentLookup';
import type { IFiscalDocumentRepository } from '../../../repositories/IFiscalDocumentRepository';

/** BE-INCR-PAIS-NA-BORDA-F5 P2: o documento fiscal do BR é a NFS-e, NF-e ou NFC-e de `fiscal_documents`, com as tentativas dela. */
export class FiscalDocumentLookupBr implements FiscalDocumentLookup {
  constructor(private readonly fiscalDocumentRepo: Pick<IFiscalDocumentRepository, 'findById' | 'findAttemptById'>) {}

  async documentExists(scope: AccountingScope, documentId: string): Promise<boolean> {
    return (await this.fiscalDocumentRepo.findById(scope, documentId)) !== null;
  }

  async attemptExists(scope: AccountingScope, attemptId: string): Promise<boolean> {
    return (await this.fiscalDocumentRepo.findAttemptById(scope, attemptId)) !== null;
  }
}
