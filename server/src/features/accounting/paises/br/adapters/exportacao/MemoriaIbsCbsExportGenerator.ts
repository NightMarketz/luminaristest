import type { ConsumptionTaxAssessment } from 'generated/prisma';
import { ForbiddenError } from '../../../../../../lib/errors';
import type { OutTable } from '../../../../../../lib/spreadsheet';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import { IBS_CBS_MEMO_COLUMNS, linhaMetaIbsCbs, linhasDaApuracaoIbsCbs, selecionarApuracoesIbsCbs } from '../../../../models/ibsCbsMemoExport';
import { anosDaJanela } from '../../../../models/taxAssessmentMemoExport';
import type { IAccountingPolicy } from '../../../../policies/IAccountingPolicy';
import type { ExportGenerator, ExportWindowInput } from '../../../../ports/ExportGeneratorRegistry';

/** Leitura que `EXPORT_IBS_CBS_MEMO` precisa (IBS-CBS-2027 PR-5, BRIEF item 24) — satisfeita estruturalmente por
 *  `IConsumptionTaxAssessmentRepository.findMany` (método existente, sem query nova). */
export interface IIbsCbsAssessmentReader {
  findMany(ownerUserId: string, anoCalendario: number): Promise<ConsumptionTaxAssessment[]>;
}

/** IBS-CBS-2027 PR-5 (BRIEF item 24) — a memória das apurações mensais de IBS e CBS na janela. */
export class MemoriaIbsCbsExportGenerator implements ExportGenerator {
  readonly kind = 'EXPORT_IBS_CBS_MEMO';

  constructor(
    private readonly policy: Pick<IAccountingPolicy, 'canReadTaxAssessment'>,
    private readonly ibsCbsAssessments: IIbsCbsAssessmentReader,
  ) {}

  async generate(scope: AccountingScope, w: ExportWindowInput): Promise<OutTable> {
    // IBS-CBS-2027 PR-5 (BRIEF item 24; molde EXPORT_TAX_ASSESSMENT_MEMO): além do canRead do export(), a policy da apuração.
    if (!this.policy.canReadTaxAssessment(scope)) {
      throw new ForbiddenError('Não autorizado a ler apurações de tributos.');
    }
    const porAno = await Promise.all(anosDaJanela(w).map((ano) => this.ibsCbsAssessments.findMany(scope.ownerUserId, ano)));
    const apuracoes = selecionarApuracoesIbsCbs(porAno.flat(), w);
    const table: OutTable = {
      headers: [linhaMetaIbsCbs(w, apuracoes.length, new Date())],
      rows: [[...IBS_CBS_MEMO_COLUMNS], ...apuracoes.flatMap((a) => linhasDaApuracaoIbsCbs(a))],
    };
    return table;
  }
}
