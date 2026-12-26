import { getFactory } from '../../../../lib/factory';
import logger from '../../../../lib/logger';
import type { AccountingScope } from '../../../platform/public/accountingScope.types';
import type { SaleReceiptRow } from '../../ports/SaleReceiptTaxPort';

/**
 * Espelha o recebimento da venda no imposto do país (`SaleReceiptTaxPort`), depois do commit do razão e sem ser fatal. A
 * contenção mora AQUI, não no adaptador: no cancelamento, o estorno do CMV e o do pacote vêm depois desta chamada, e a falha
 * do país não pode pular os dois. O que falhar fica para a passada de reconcile.
 */
export async function espelharRecebimento(scope: AccountingScope, venda: SaleReceiptRow, soPacote: boolean): Promise<void> {
  try {
    await getFactory().getSaleReceiptTaxPort().espelhar(scope, venda, soPacote);
  } catch (error) {
    logger.error('Imposto pelo recebimento da venda failed — left for reconciliation', {
      saleId: venda.id,
      unitId: scope.unitId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
