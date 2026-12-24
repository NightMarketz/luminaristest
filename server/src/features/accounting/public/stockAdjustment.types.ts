/**
 * API pública de `accounting` — o contrato da carga inicial de estoque (ADR-MODULE-BOUNDARIES §10), que a importação por planilha
 * usa para montar e ler o ajuste (EV-25). Arquivo `*.types.ts`: pela `M4` só reexporta de `models/` e `dtos/` desta feature. Quem
 * executa a carga é a porta `openingStock`.
 */
export { CreateStockAdjustmentSchema, MAX_ADJUSTMENT_LINES, StockAdjustmentLineSchema } from '../dtos/StockAdjustmentDto';
export type { StockAdjustmentHeader } from '../dtos/StockAdjustmentDto';
export { STOCK_ADJUSTMENT_STATUSES } from '../models/StockAdjustment.model';
export type { OpeningProductRefusal } from '../models/StockAdjustment.model';
