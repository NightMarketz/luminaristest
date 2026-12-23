import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import type { OccurrencePreview } from '../../../../models/complianceCycle';
import type { ISimplesApuracaoRepository } from '../../../../repositories/ISimplesApuracaoRepository';
import { BLOQUEANTES, type SimplesApuracaoService } from '../../../../services/SimplesApuracaoService';
import type { ObligationHandlerPort, OccurrenceRef, OwnRecord, PreviewOutcome } from '../../../../ports/ObligationHandlerPort';
import { preRequisitoDoErro } from './comum';

/**
 * CICLO-FISCAL PR-1 (itens 8 e 9) — o DAS do Simples e o do MEI. A apuração oficial é a do PGDAS-D ou do PGMEI, que só a
 * empresa transmite: a prévia serve de espelho e a ocorrência passa a esperar o passo humano. Enquanto ele não vem, a provisão é a estimada (PR-2,
 * item 17b; F-CF-5 b).
 */
export class SimplesObrigacaoAdapter implements ObligationHandlerPort {
  readonly family = 'SIMPLES';
  readonly obligations = ['DAS'];
  readonly toPrerequisite = preRequisitoDoErro;

  constructor(
    private readonly service: Pick<SimplesApuracaoService, 'calcularPeloSistema' | 'provisionarEstimativaPeloSistema' | 'reconcileProvisaoPeloSistema' | 'estornarEstimadasPeloSistema'>,
    private readonly repo: Pick<ISimplesApuracaoRepository, 'findUltimaConfirmadaDaPj'>,
  ) {}

  async lastConfirmedUnit(ownerUserId: string): Promise<string | null> {
    return (await this.repo.findUltimaConfirmadaDaPj(ownerUserId))?.unitId ?? null;
  }

  /** O DAS registrado da competência (em qualquer unidade da PJ) é o registro próprio da ocorrência. */
  async ownRecordState(ownerUserId: string, { period }: OccurrenceRef): Promise<OwnRecord | null> {
    const registrado = await this.repo.findUltimaConfirmadaDaPj(ownerUserId, period);
    return registrado ? { sourceType: 'simples_apuracao', sourceId: registrado.id, provisionPending: registrado.provisaoEntryId === null } : null;
  }

  async provisionEstimate(scope: AccountingScope, { id, period }: OccurrenceRef, preview: OccurrencePreview): Promise<void> {
    await this.service.provisionarEstimativaPeloSistema(scope, id, period, BigInt(preview.taxes.DAS.dueCents));
  }

  /** Na unidade em que o DAS foi registrado. */
  async settleProvision(scope: AccountingScope, { period }: OccurrenceRef): Promise<void> {
    const registrado = await this.repo.findUltimaConfirmadaDaPj(scope.ownerUserId, period);
    if (registrado) await this.service.reconcileProvisaoPeloSistema({ ...scope, unitId: registrado.unitId }, period);
  }

  undoEstimates(ownerUserId: string, fiscalYear: number, owed: readonly string[], scopeOf: (unitId: string) => AccountingScope): Promise<void> {
    return this.service.estornarEstimadasPeloSistema(ownerUserId, fiscalYear, owed, scopeOf);
  }

  async preview(scope: AccountingScope, { period, dueDate }: OccurrenceRef): Promise<PreviewOutcome> {
    const p = await this.service.calcularPeloSistema(scope, period);
    const prazo = dueDate.split('-').reverse().join('/');
    return {
      preview: {
        taxes: { DAS: { baseCents: p.mei ? null : p.receitaCents, dueCents: p.totalCents, payableCents: p.totalCents } },
        parametersSha256: p.parametrosSha256,
        notices: p.alertas.map((a) => ({ code: a.codigo, detail: a.detalhe, blocking: BLOQUEANTES.includes(a.codigo) })),
        calculatedAt: new Date().toISOString(),
      },
      prerequisites: [],
      humanStep: p.mei ? `Emita a guia do MEI no PGMEI, pague até ${prazo} e registre o DAS.` : `Transmita o PGDAS-D até ${prazo} e registre o DAS.`,
    };
  }
}
