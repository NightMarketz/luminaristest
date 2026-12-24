import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import type { ITaxAssessmentRepository } from '../../../../repositories/ITaxAssessmentRepository';
import type { TaxAssessmentService } from '../../../../services/TaxAssessmentService';
import type { ObligationConfirmationPort, ObligationHandlerPort, OccurrenceRef, PreviewOutcome } from '../../../../ports/ObligationHandlerPort';
import type { IMitExportRepository } from '../../../../repositories/IMitExportRepository';
import { TaxAssessmentConfirmSchema, TaxAssessmentPreviewSchema } from '../../../../dtos/TaxAssessmentDto';
import { ConfirmacaoDeDoisTributos } from './ConfirmacaoDeDoisTributos';
import { avisoDeRetencao, avisosDe, contasDaProvisao, entradaDaOcorrencia, preRequisitoDoErro, unidadeDaUltima } from './comum';

const TRIBUTO = { DARF_IRPJ: 'IRPJ', DARF_CSLL: 'CSLL' } as const;

/** CICLO-FISCAL PR-1 (itens 8 e 9) — IRPJ e CSLL: a prévia do X7, com o tributo da ocorrência. */
export class X7ObrigacaoAdapter implements ObligationHandlerPort {
  readonly family = 'IRPJ_CSLL';
  readonly obligations = Object.keys(TRIBUTO);
  readonly toPrerequisite = preRequisitoDoErro;
  readonly confirmation: ObligationConfirmationPort;

  constructor(
    private readonly service: Pick<TaxAssessmentService, 'previewPeloSistema' | 'recalcularPeloSistema' | 'confirmarPeloSistema' | 'reconcileProvisaoPeloSistema'>,
    private readonly repo: Pick<ITaxAssessmentRepository, 'findConfirmedByYear' | 'findMany'>,
    mit: Pick<IMitExportRepository, 'findByYear'>,
  ) {
    this.confirmation = new ConfirmacaoDeDoisTributos({
      chain: 'YEAR',
      tributos: TRIBUTO,
      alvo: (period) => ({ anoCalendario: Number(period.split('-')[0]), periodo: period.split('-')[1] }),
      previewSchema: TaxAssessmentPreviewSchema,
      confirmSchema: TaxAssessmentConfirmSchema,
      service,
      provisao: service,
      repo,
      mit,
    });
  }

  async lastConfirmedUnit(ownerUserId: string, fiscalYear: number): Promise<string | null> {
    return unidadeDaUltima((await this.repo.findConfirmedByYear(ownerUserId, fiscalYear)).filter((r) => r.tributo === 'IRPJ' || r.tributo === 'CSLL'));
  }

  parseInput(raw: unknown, { period }: OccurrenceRef): Record<string, unknown> {
    const [ano, periodo] = period.split('-');
    return entradaDaOcorrencia(TaxAssessmentPreviewSchema, { unitId: '-', anoCalendario: Number(ano), periodo }, raw);
  }

  async preview(scope: AccountingScope, { obligation, period, informedInput }: OccurrenceRef): Promise<PreviewOutcome> {
    const [ano, periodo] = period.split('-');
    const entrada = (informedInput ?? {}) as { modoMensal?: string };
    const tributo = TRIBUTO[obligation as keyof typeof TRIBUTO];
    // A estimativa sobre a receita bruta é a regra; o balancete é a opção de quem quer suspender ou reduzir (Lei 9.430 art. 2º).
    const presumeModo = /^A(?!00)/.test(periodo) && !entrada.modoMensal;
    const p = await this.service.previewPeloSistema(
      scope,
      TaxAssessmentPreviewSchema.parse({ ...entrada, unitId: scope.unitId, anoCalendario: Number(ano), periodo, ...(presumeModo ? { modoMensal: 'RECEITA_BRUTA' } : {}) }),
    );
    const linha = tributo === 'IRPJ' ? p.irpj : p.csll;
    return {
      preview: {
        taxes: { [tributo]: { baseCents: linha.baseCents, dueCents: linha.devidoCents, payableCents: linha.aPagarCents } },
        parametersSha256: p.parametrosSha256,
        notices: [
          ...avisosDe(p.avisos),
          ...p.retencoesSugeridas.filter((r) => r.tributo === tributo).map((r) => avisoDeRetencao(tributo, r.valorCents)),
          ...(presumeModo ? [{ code: 'MODO_MENSAL_PRESUMIDO', detail: 'Estimativa calculada sobre a receita bruta. Se a empresa levanta balancete para suspender ou reduzir, informe isso na apuração.', blocking: true }] : []),
        ],
        calculatedAt: new Date().toISOString(),
      },
      prerequisites: [
        ...(p.tetoExcedido ? [{ code: 'TETO_PRESUMIDO_EXCEDIDO', detail: `A receita de ${Number(ano) - 1} passou do teto do Lucro Presumido: a empresa está obrigada ao Lucro Real em ${ano} (Lei 9.718/1998 art. 14 I).` }] : []),
        ...contasDaProvisao(p.provisaoContasConfiguradas),
      ],
    };
  }
}
