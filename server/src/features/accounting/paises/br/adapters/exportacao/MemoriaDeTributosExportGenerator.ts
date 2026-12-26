import type { LegalParameter, TaxAssessment } from 'generated/prisma';
import { ForbiddenError } from '../../../../../../lib/errors';
import type { OutTable } from '../../../../../../lib/spreadsheet';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import { anosDaJanela, linhaMeta, linhasDaApuracao, MEMO_COLUMNS, selecionarApuracoes } from '../../../../models/taxAssessmentMemoExport';
import type { IAccountingPolicy } from '../../../../policies/IAccountingPolicy';
import type { ExportGenerator, ExportWindowInput } from '../../../../ports/ExportGeneratorRegistry';

/** Leitura que `EXPORT_TAX_ASSESSMENT_MEMO` precisa (X7 Fase C PR-1, BRIEF C item 3) — satisfeita
 *  estruturalmente por `ITaxAssessmentRepository` (método existente, sem query nova). */
export interface ITaxAssessmentReader {
  findConfirmedByYear(ownerUserId: string, anoCalendario: number): Promise<TaxAssessment[]>;
}

/** X7 Fase C PR-1 (BRIEF C itens 3–12) — a memória das apurações confirmadas de IRPJ, CSLL, PIS e COFINS na janela. */
export class MemoriaDeTributosExportGenerator implements ExportGenerator {
  readonly kind = 'EXPORT_TAX_ASSESSMENT_MEMO';

  constructor(
    private readonly policy: Pick<IAccountingPolicy, 'canReadTaxAssessment'>,
    private readonly taxAssessments: ITaxAssessmentReader,
    private readonly legalParams: { fotografia(tabelas: readonly string[]): Promise<LegalParameter[]> },
  ) {}

  async generate(scope: AccountingScope, w: ExportWindowInput): Promise<OutTable> {
    // Item 11: além do canRead do export(), a policy da apuração.
    if (!this.policy.canReadTaxAssessment(scope)) {
      throw new ForbiddenError('Não autorizado a ler apurações de tributos.');
    }
    const porAno = await Promise.all(
      anosDaJanela(w).map((ano) => this.taxAssessments.findConfirmedByYear(scope.ownerUserId, ano)),
    );
    const apuracoes = selecionarApuracoes(porAno.flat(), w);
    // EMENDA RASTREIO item 9: o vencimento do DARF sai pela lei no export; feriados lidos uma vez por export.
    const feriados = apuracoes.length > 0 ? await this.legalParams.fotografia(['FERIADO_NACIONAL']) : [];
    const dataRows: OutTable['rows'] = apuracoes.flatMap((a) => linhasDaApuracao(a, feriados));
    const table: OutTable = {
      headers: [linhaMeta(w, apuracoes.length, new Date())],
      rows: [[...MEMO_COLUMNS], ...dataRows],
    };
    return table;
  }
}
