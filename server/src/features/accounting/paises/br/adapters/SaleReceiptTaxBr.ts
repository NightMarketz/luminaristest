import type { SaleReceiptTaxPort } from '../../../ports/SaleReceiptTaxPort';
import { maybeRecordRecebimento, recebimentoSaleFromRow } from '../../../services/bridges/ReceitaFiscalRecebimentoBridge';

/** BE-INCR-PAIS-NA-BORDA-F5 P4: o recebimento da venda na base do DAS pelo caixa (`ReceitaFiscalRecebimentoBridge`). Só repassa. */
export const saleReceiptTaxBr: SaleReceiptTaxPort = {
  espelhar: (scope, venda, soPacote) => maybeRecordRecebimento(scope, recebimentoSaleFromRow(scope.ownerUserId, venda, soPacote)),
};
