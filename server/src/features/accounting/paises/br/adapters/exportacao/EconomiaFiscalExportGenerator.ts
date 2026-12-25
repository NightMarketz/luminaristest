import type { OutTable } from '../../../../../../lib/spreadsheet';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import type { TaxOptimizationReport } from '../../../../dtos/TaxOptimizationDto';
import { ECONOMIA_COLUMNS, competenciasDaJanela, linhaMetaEconomia, linhasExportEconomia } from '../../../../models/taxOptimizationReport';
import type { ExportGenerator, ExportWindowInput } from '../../../../ports/ExportGeneratorRegistry';

/** Leitura que `EXPORT_ECONOMIA_FISCAL` precisa (EFICIENCIA-FISCAL PR-4 item 23) — o relatório de economia por competência,
 *  satisfeita por `TaxOptimizationReportService` (que aplica a policy dele). */
export interface IEconomiaFiscalReader {
  relatorio(scope: AccountingScope, competencia: string): Promise<TaxOptimizationReport>;
}

/** EFICIENCIA-FISCAL PR-4 (item 23; ADR D9) — o relatório de economia de cada competência da janela. */
export class EconomiaFiscalExportGenerator implements ExportGenerator {
  readonly kind = 'EXPORT_ECONOMIA_FISCAL';

  constructor(private readonly economiaFiscal: IEconomiaFiscalReader) {}

  async generate(scope: AccountingScope, w: ExportWindowInput): Promise<OutTable> {
    // EFICIENCIA-FISCAL PR-4 (item 23; ADR D9): o relatório de economia de cada competência da janela, no pacote do
    // contador. A policy do relatório (canManageTaxAssessment) roda dentro de `relatorio`. Só ACCEPTED soma (I-11).
    const relatorios: TaxOptimizationReport[] = [];
    for (const c of competenciasDaJanela(w)) relatorios.push(await this.economiaFiscal.relatorio(scope, c));
    const table: OutTable = {
      headers: [linhaMetaEconomia(w, relatorios, new Date())],
      rows: [[...ECONOMIA_COLUMNS], ...relatorios.flatMap(linhasExportEconomia)],
    };
    return table;
  }
}
