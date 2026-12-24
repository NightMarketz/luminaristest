import type { AccountingScope } from '../../../../models/AccountingScope';
import type { ITaxAssessmentRepository } from '../../../../repositories/ITaxAssessmentRepository';
import type { PisCofinsAssessmentService } from '../../../../services/PisCofinsAssessmentService';
import type { ObligationHandlerPort, OccurrenceRef, PreviewOutcome } from '../../../../ports/ObligationHandlerPort';
import { PisCofinsPreviewSchema } from '../../../../dtos/PisCofinsDto';
import { avisoDeRetencao, avisosDe, contasDaProvisao, entradaDaOcorrencia, preRequisitoDoErro, unidadeDaUltima } from './comum';

/** CICLO-FISCAL PR-1 (itens 8 e 9) — PIS e Cofins: a prévia do X8, com o tributo da ocorrência. */
export class X8ObrigacaoAdapter implements ObligationHandlerPort {
  readonly family = 'PIS_COFINS';
  readonly obligations = ['PIS', 'COFINS'];
  readonly toPrerequisite = preRequisitoDoErro;

  constructor(
    private readonly service: Pick<PisCofinsAssessmentService, 'previewPeloSistema'>,
    private readonly repo: Pick<ITaxAssessmentRepository, 'findConfirmedByYear'>,
  ) {}

  async lastConfirmedUnit(ownerUserId: string, fiscalYear: number): Promise<string | null> {
    return unidadeDaUltima((await this.repo.findConfirmedByYear(ownerUserId, fiscalYear)).filter((r) => this.obligations.includes(r.tributo)));
  }

  parseInput(raw: unknown, { period }: OccurrenceRef): Record<string, unknown> {
    const [ano, mes] = period.split('-');
    return entradaDaOcorrencia(PisCofinsPreviewSchema, { unitId: '-', anoCalendario: Number(ano), periodo: `M${mes}` }, raw);
  }

  async preview(scope: AccountingScope, { obligation, period, informedInput }: OccurrenceRef): Promise<PreviewOutcome> {
    const [ano, mes] = period.split('-');
    const p = await this.service.previewPeloSistema(scope, PisCofinsPreviewSchema.parse({ ...((informedInput ?? {}) as object), unitId: scope.unitId, anoCalendario: Number(ano), periodo: `M${mes}` }));
    const linha = obligation === 'PIS' ? p.pis : p.cofins;
    return {
      preview: {
        taxes: { [obligation]: { baseCents: linha.baseCents, dueCents: linha.devidoCents, payableCents: linha.aPagarCents } },
        parametersSha256: p.parametrosSha256,
        notices: [...avisosDe(p.avisos), ...p.retencoesSugeridas.filter((r) => r.tributo === obligation).map((r) => avisoDeRetencao(obligation, r.valorCents))],
        calculatedAt: new Date().toISOString(),
      },
      prerequisites: contasDaProvisao(p.provisaoContasConfiguradas),
    };
  }
}
