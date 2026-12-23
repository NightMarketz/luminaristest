/**
 * Porta pública da feature `accounting` para a guarda da devolução de venda paga (`assertPaidSaleReturnable`), que o
 * cancelamento (`sales/services/SalesCancellationService`) chama antes de gravar o status Returned (#1680).
 * Regra `M1` (ADR-MODULE-BOUNDARIES §10 e §11.10). Só reexporta por nome; a função mora em `services/bridges/SaleReturnGuard`.
 */
export { assertPaidSaleReturnable } from '../services/bridges/SaleReturnGuard';
