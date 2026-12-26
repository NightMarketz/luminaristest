/**
 * Porta pública da feature `accounting` para a carga inicial de estoque, que a importação por planilha
 * (`integration/services/StockImportService`, EV-25) confere, cria e estorna. Regra `M1` (ADR-MODULE-BOUNDARIES §10). O contábil é
 * dono das regras: quem usa a porta não as copia. O serviço entra só como tipo; quem o injeta é o `lib/factory.ts`. O contrato dos
 * dados fica em `stockAdjustment.types`.
 */
import type { StockAdjustmentService } from '../services/StockAdjustmentService';

export type OpeningStockLoads = Pick<
  StockAdjustmentService,
  'assertOpeningAllowed' | 'findOpeningRefusals' | 'findByClientKeys' | 'create' | 'reverse'
>;
