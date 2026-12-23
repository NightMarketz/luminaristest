/**
 * Porta pública da feature `accounting` para as pontes pós-commit da venda que nasce ou é finalizada fora das rotas
 * genéricas (`sales/services/SaleCreationService`). Regra `M1` (ADR-MODULE-BOUNDARIES §10): só reexporta por nome.
 * O recebimento (`maybeSyncSaleSettled`) já sai por `./saleSettlementBridge`.
 */
export { maybeSyncSaleFinalized } from '../services/bridges/SaleSalesAccountingBridge';
export { maybeSyncSalePackageSold } from '../services/bridges/SalePackageSoldBridge';
