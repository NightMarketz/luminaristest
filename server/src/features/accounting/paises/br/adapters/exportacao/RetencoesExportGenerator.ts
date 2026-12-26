import type { OutTable } from '../../../../../../lib/spreadsheet';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import type { WithholdingLineView, WithholdingSummary } from '../../../../dtos/WithholdingDto';
import { RETENCOES_COLUMNS, linhaMetaRetencoes, linhasExportRetencoes, type RetencoesDaCompetencia } from '../../../../models/retencoesExport';
import { competenciasDaJanela } from '../../../../models/taxOptimizationReport';
import type { ExportGenerator, ExportWindowInput } from '../../../../ports/ExportGeneratorRegistry';

/** Leitura que `EXPORT_RETENCOES` precisa (RETENCOES-FONTE PR-4 item 32) — satisfeita por `WithholdingService`, que aplica a
 *  policy dele (canReadPayable) e já entrega as sofridas do mês prontas. */
export interface IRetencoesReader {
  linhasFeitas(scope: AccountingScope, competencia: string): Promise<WithholdingLineView[]>;
  resumo(scope: AccountingScope, competencia: string): Promise<WithholdingSummary>;
}

/** RETENCOES-FONTE PR-4 (item 32; ADR §6 item 13) — as retenções feitas e sofridas de cada competência da janela. */
export class RetencoesExportGenerator implements ExportGenerator {
  readonly kind = 'EXPORT_RETENCOES';

  constructor(private readonly retencoes: IRetencoesReader) {}

  async generate(scope: AccountingScope, w: ExportWindowInput): Promise<OutTable> {
    // RETENCOES-FONTE PR-4 (item 32; ADR §6 item 13): a policy das retenções roda dentro do WithholdingService.
    const meses: RetencoesDaCompetencia[] = [];
    for (const competencia of competenciasDaJanela(w)) {
      const feitas = await this.retencoes.linhasFeitas(scope, competencia);
      meses.push({ competencia, feitas, sofridas: (await this.retencoes.resumo(scope, competencia)).sofridas });
    }
    const table: OutTable = {
      headers: [linhaMetaRetencoes(w, meses, new Date())],
      rows: [[...RETENCOES_COLUMNS], ...meses.flatMap(linhasExportRetencoes)],
    };
    return table;
  }
}
