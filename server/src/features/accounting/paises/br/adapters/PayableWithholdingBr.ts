import type { Account, LegalParameter, Payable, Prisma, TaxWithholding } from 'generated/prisma';
import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import type { TributoRetencao } from '../../../models/retencaoParams';
import type { PayableWithholdingLinesPort, PayableWithholdingPort } from '../../../ports/WithholdingPorts';
import type { ITaxWithholdingRepository } from '../../../repositories/ITaxWithholdingRepository';
import type { BaixaRetencao, PlanoRetencao, WithholdingService } from '../../../services/WithholdingService';

/**
 * BE-INCR-PAIS-NA-BORDA-F5 P3: a retenção na fonte do BR (IRRF, CSRF, INSS e ISS) para o `PayableService`. Junta o cálculo e a
 * gravação do `WithholdingService` com a leitura das linhas em `tax_withholdings`. Só repassa: a regra fica no serviço, e o
 * `tx` do chamador segue intacto em toda chamada.
 */
export class PayableWithholdingBr implements PayableWithholdingPort, PayableWithholdingLinesPort {
  constructor(
    private readonly withholding: Pick<
      WithholdingService,
      'fotografia' | 'planejar' | 'brutoDaBaixa' | 'gravar' | 'assertEstornavel' | 'reverterNaTx' | 'contaParaBaixa'
    >,
    private readonly taxRepo: Pick<ITaxWithholdingRepository, 'findActiveByTitle' | 'findActiveByOriginSettlement' | 'findBySettlement' | 'setEntryId'>,
  ) {}

  fotografia(): Promise<LegalParameter[]> {
    return this.withholding.fotografia();
  }

  planejar(scope: AccountingScope, evento: Parameters<PayableWithholdingPort['planejar']>[1], tx: Prisma.TransactionClient): Promise<PlanoRetencao> {
    return this.withholding.planejar(scope, evento, tx);
  }

  brutoDaBaixa(scope: AccountingScope, parcela: Parameters<PayableWithholdingPort['brutoDaBaixa']>[1]): Promise<{ brutoCents: bigint; claimCents: bigint }> {
    return this.withholding.brutoDaBaixa(scope, parcela);
  }

  gravar(
    scope: AccountingScope,
    plano: PlanoRetencao,
    titulo: Pick<Payable, 'id'>,
    origem: Parameters<PayableWithholdingPort['gravar']>[3],
    tx: Prisma.TransactionClient,
  ): Promise<BaixaRetencao[]> {
    return this.withholding.gravar(scope, plano, titulo, origem, tx);
  }

  assertEstornavel(scope: AccountingScope, linhas: readonly TaxWithholding[]): Promise<void> {
    return this.withholding.assertEstornavel(scope, linhas);
  }

  reverterNaTx(scope: AccountingScope, linhas: readonly TaxWithholding[], tx: Prisma.TransactionClient): Promise<number> {
    return this.withholding.reverterNaTx(scope, linhas, tx);
  }

  contaParaBaixa(scope: AccountingScope, tributo: string): Promise<Pick<Account, 'id' | 'code'>> {
    return this.withholding.contaParaBaixa(scope, tributo as TributoRetencao);
  }

  findActiveByTitle(scope: AccountingScope, titleType: 'PAYABLE' | 'RECEIVABLE', titleId: string, tx?: Prisma.TransactionClient): Promise<TaxWithholding[]> {
    return this.taxRepo.findActiveByTitle(scope, titleType, titleId, tx);
  }

  findActiveByOriginSettlement(scope: AccountingScope, originSettlementId: string, tx?: Prisma.TransactionClient): Promise<TaxWithholding[]> {
    return this.taxRepo.findActiveByOriginSettlement(scope, originSettlementId, tx);
  }

  findBySettlement(scope: AccountingScope, settlementId: string, tx?: Prisma.TransactionClient): Promise<TaxWithholding | null> {
    return this.taxRepo.findBySettlement(scope, settlementId, tx);
  }

  setEntryId(scope: AccountingScope, id: string, entryId: string, tx?: Prisma.TransactionClient): Promise<void> {
    return this.taxRepo.setEntryId(scope, id, entryId, tx);
  }
}
