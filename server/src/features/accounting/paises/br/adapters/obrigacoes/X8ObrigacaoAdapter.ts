import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import type { ITaxAssessmentRepository } from '../../../../repositories/ITaxAssessmentRepository';
import type { PisCofinsAssessmentService } from '../../../../services/PisCofinsAssessmentService';
import type { ObligationConfirmationPort, ObligationHandlerPort, OccurrenceRef, PreviewOutcome } from '../../../../ports/ObligationHandlerPort';
import type { IMitExportRepository } from '../../../../repositories/IMitExportRepository';
import type { TaxAssessmentService } from '../../../../services/TaxAssessmentService';
import { PisCofinsConfirmSchema, PisCofinsPreviewSchema } from '../../../../dtos/PisCofinsDto';
import { MODO_PIS_COFINS } from '../../../../models/pisCofinsCalc';
import { ConfirmacaoDeDoisTributos } from './ConfirmacaoDeDoisTributos';
import { avisoDeRetencao, avisosDe, contasDaProvisao, entradaDaOcorrencia, preRequisitoDoErro, unidadeDaUltima } from './comum';

/** CICLO-FISCAL PR-1 (itens 8 e 9) — PIS e Cofins: a prévia do X8, com o tributo da ocorrência. */
export class X8ObrigacaoAdapter implements ObligationHandlerPort {
  readonly family = 'PIS_COFINS';
  readonly obligations = ['PIS', 'COFINS'];
  readonly toPrerequisite = preRequisitoDoErro;
  readonly confirmation: ObligationConfirmationPort;

  constructor(
    private readonly service: Pick<PisCofinsAssessmentService, 'previewPeloSistema' | 'recalcularPeloSistema' | 'confirmarPeloSistema'>,
    private readonly repo: Pick<ITaxAssessmentRepository, 'findConfirmedByYear' | 'findMany'>,
    mit: Pick<IMitExportRepository, 'findByYear'>,
    provisao: Pick<TaxAssessmentService, 'reconcileProvisaoPeloSistema'>,
  ) {
    this.confirmation = new ConfirmacaoDeDoisTributos({
      chain: 'CONTINUOUS', // o saldo credor passa de dezembro para janeiro
      tributos: { PIS: 'PIS', COFINS: 'COFINS' },
      alvo: (period) => ({ anoCalendario: Number(period.slice(0, 4)), periodo: `M${period.slice(5)}` }),
      previewSchema: PisCofinsPreviewSchema,
      confirmSchema: PisCofinsConfirmSchema,
      service,
      provisao,
      repo,
      mit,
    });
  }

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
    // 1º mês apurado no sistema: sem o crédito que vem de trás, o imposto sairia a maior.
    const semSaldo = linha.modo === MODO_PIS_COFINS.NAO_CUMULATIVO && !linha.memoria.some((l) => l.codigo === 'SALDO_CREDOR_ANTERIOR');
    return {
      preview: {
        taxes: { [obligation]: { baseCents: linha.baseCents, dueCents: linha.devidoCents, payableCents: linha.aPagarCents } },
        parametersSha256: p.parametrosSha256,
        notices: [
          ...avisosDe(p.avisos),
          ...p.retencoesSugeridas.filter((r) => r.tributo === obligation).map((r) => avisoDeRetencao(obligation, r.valorCents)),
          ...(semSaldo ? [{ code: 'SALDO_CREDOR_NAO_INFORMADO', detail: 'Informe o saldo credor do mês anterior (zero, se não havia): é o primeiro mês apurado no sistema.', blocking: true }] : []),
        ],
        calculatedAt: new Date().toISOString(),
      },
      prerequisites: contasDaProvisao(p.provisaoContasConfiguradas),
    };
  }
}
