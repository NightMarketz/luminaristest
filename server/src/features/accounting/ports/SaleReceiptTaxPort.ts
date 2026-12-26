import type { AccountingScope } from '../../platform/public/accountingScope.types';

/**
 * Porta do CENTRO para o que o país guarda do RECEBIMENTO da venda (BE-INCR-PAIS-NA-BORDA-F5 P4; `ADR-PAIS-NA-BORDA`). As
 * pontes de liquidação e de estorno são donas do razão; o imposto pelo caixa é do país. O BR implementa em
 * `paises/br/adapters/SaleReceiptTaxBr` (base do DAS no regime de caixa).
 *
 * Roda DEPOIS do commit do razão, por isso não recebe `tx`. Não é fatal: as pontes chamam por `services/bridges/saleReceiptTax`,
 * que contém a falha, e a passada de reconcile refaz.
 */
export interface SaleReceiptTaxPort {
  /** Espelha o que o razão já tem da venda: a liquidação, o estorno dela ou a devolução. Idempotente. */
  espelhar(scope: AccountingScope, venda: SaleReceiptRow, soPacote: boolean): Promise<void>;
}

/** Linha da tabela `sales`; `soPacote` = venda só de pacote (o recebimento dela não é base). */
export interface SaleReceiptRow {
  id: string;
  data: Record<string, unknown>;
}
