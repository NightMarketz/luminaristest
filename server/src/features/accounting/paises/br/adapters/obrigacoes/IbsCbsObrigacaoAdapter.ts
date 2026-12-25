import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import type { IConsumptionTaxAssessmentRepository } from '../../../../repositories/IConsumptionTaxAssessmentRepository';
import type { IbsCbsAssessmentService } from '../../../../services/IbsCbsAssessmentService';
import type { ObligationConfirmationPort, ObligationHandlerPort, OccurrenceRef, PreviewOutcome } from '../../../../ports/ObligationHandlerPort';
import { IbsCbsAssessmentPreviewSchema } from '../../../../dtos/IbsCbsAssessmentDto';
import { entradaDaOcorrencia, preRequisitoDoErro, unidadeDaUltima } from './comum';
import { ConfirmacaoDeIbsCbs } from './ConfirmacaoDeIbsCbs';

/** CICLO-FISCAL PR-1 (itens 8 e 9) — IBS e CBS do regime regular: a prévia do IBS-CBS-2027, um tributo por ocorrência. */
export class IbsCbsObrigacaoAdapter implements ObligationHandlerPort {
  readonly family = 'IBS_CBS';
  readonly obligations = ['CBS', 'IBS'];
  readonly toPrerequisite = preRequisitoDoErro;

  readonly confirmation: ObligationConfirmationPort;

  constructor(
    private readonly service: Pick<IbsCbsAssessmentService, 'previewPeloSistema' | 'confirmarPeloSistema' | 'reconcileProvisaoPeloSistema'>,
    private readonly repo: Pick<IConsumptionTaxAssessmentRepository, 'findMany'>,
  ) {
    this.confirmation = new ConfirmacaoDeIbsCbs(service, repo, (scope, occurrence) => this.preview(scope, occurrence));
  }

  async lastConfirmedUnit(ownerUserId: string, fiscalYear: number): Promise<string | null> {
    return unidadeDaUltima((await this.repo.findMany(ownerUserId, fiscalYear)).filter((r) => r.status === 'CONFIRMED'));
  }

  /** A prévia do IBS/CBS não tem entrada da pessoa: só o objeto vazio passa. */
  parseInput(raw: unknown, { obligation, period }: OccurrenceRef): Record<string, unknown> {
    const [ano, mes] = period.split('-').map(Number);
    return entradaDaOcorrencia(IbsCbsAssessmentPreviewSchema, { unitId: '-', anoCalendario: ano, mes, tributo: obligation }, raw);
  }

  async preview(scope: AccountingScope, { obligation, period }: OccurrenceRef): Promise<PreviewOutcome> {
    const [ano, mes] = period.split('-').map(Number);
    const p = await this.service.previewPeloSistema(scope, IbsCbsAssessmentPreviewSchema.parse({ unitId: scope.unitId, anoCalendario: ano, mes, tributo: obligation }));
    const provisoria = p.status === 'CALCULATED_PROVISIONAL';
    return {
      preview: {
        // Débito menos crédito: não há uma base única para mostrar.
        taxes: { [obligation]: { baseCents: null, dueCents: p.saldoCents, payableCents: p.saldoARecolherCents } },
        parametersSha256: p.parametrosSha256,
        notices: p.documentosSemGrupo > 0 ? [{ code: 'DOCUMENTOS_SEM_GRUPO', detail: `${p.documentosSemGrupo} documento(s) do mês sem os valores de IBS/CBS ficaram fora da conta.`, blocking: true }] : [],
        calculatedAt: new Date().toISOString(),
      },
      prerequisites: provisoria ? p.warnings.map((w) => ({ code: 'CBS_REFERENCIA_PROVISORIA', detail: w.message })) : [],
    };
  }
}
