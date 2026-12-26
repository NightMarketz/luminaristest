import type { Prisma, Receivable, ReceivableReceipt, TaxWithholding } from 'generated/prisma';
import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import type { RegisterReceiptInput, SufferedWithholdingInput } from '../../../dtos/ReceivableDto';
import type { ReceivableWithholdingPort } from '../../../ports/WithholdingPorts';
import type { PlanoSofridas, SufferedWithholdingService } from '../../../services/SufferedWithholdingService';

/**
 * BE-INCR-PAIS-NA-BORDA-F5 P3: a retenção que o cliente fez (IRRF, CSLL, PIS, COFINS e INSS no BR) para o `ReceivableService`.
 * Só repassa ao `SufferedWithholdingService`, com o `tx` do chamador intacto.
 */
export class ReceivableWithholdingBr implements ReceivableWithholdingPort {
  constructor(private readonly suffered: Pick<SufferedWithholdingService, 'planejar' | 'gravar' | 'doRecibo' | 'ligarLancamento' | 'reverterNaTx'>) {}

  planejar(
    scope: AccountingScope,
    receivable: Pick<Receivable, 'counterpartyId'>,
    recebimento: Pick<RegisterReceiptInput, 'amountCents' | 'receivedAt'>,
    retencoes: readonly SufferedWithholdingInput[],
  ): Promise<PlanoSofridas> {
    return this.suffered.planejar(scope, receivable, recebimento, retencoes);
  }

  gravar(
    scope: AccountingScope,
    plano: PlanoSofridas,
    receivable: Pick<Receivable, 'id' | 'counterpartyId'>,
    recibo: ReceivableReceipt,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    return this.suffered.gravar(scope, plano, receivable, recibo, tx);
  }

  doRecibo(scope: AccountingScope, receiptId: string, tx?: Prisma.TransactionClient): Promise<TaxWithholding[]> {
    return this.suffered.doRecibo(scope, receiptId, tx);
  }

  ligarLancamento(scope: AccountingScope, withholdingId: string, entryId: string, tx: Prisma.TransactionClient): Promise<void> {
    return this.suffered.ligarLancamento(scope, withholdingId, entryId, tx);
  }

  reverterNaTx(scope: AccountingScope, receiptId: string, tx: Prisma.TransactionClient): Promise<number> {
    return this.suffered.reverterNaTx(scope, receiptId, tx);
  }
}
