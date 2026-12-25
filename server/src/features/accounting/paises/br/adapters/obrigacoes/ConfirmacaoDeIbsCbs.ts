import type { ConsumptionTaxAssessment } from 'generated/prisma';
import { splitExtinto } from '../../../../../../lib/ibsCbsApuracao';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import type { OccurrencePreview } from '../../../../models/complianceCycle';
import type { MemoriaLinha } from '../../../../models/taxAssessmentCalc';
import type { ConfirmedAssessment, MarkedObligation, ObligationConfirmationPort, OccurrenceRef, PreviewOutcome } from '../../../../ports/ObligationHandlerPort';
import type { IConsumptionTaxAssessmentRepository } from '../../../../repositories/IConsumptionTaxAssessmentRepository';
import type { IbsCbsAssessmentService } from '../../../../services/IbsCbsAssessmentService';
import { AVISO_VALOR_MUDOU_APOS_MARCACAO } from './comum';
import { ultimaPessoa } from './ConfirmacaoDeDoisTributos';

/** CICLO-FISCAL PR-2 (itens 17 e 18) — a CBS e o IBS se confirmam cada um por si e nunca se refazem sozinhos (dono, 23/10: "Só aviso"). */
export class ConfirmacaoDeIbsCbs implements ObligationConfirmationPort {
  readonly joint = false;
  readonly chain = 'CONTINUOUS';

  constructor(
    private readonly service: Pick<IbsCbsAssessmentService, 'confirmarPeloSistema' | 'reconcileProvisaoPeloSistema'>,
    private readonly repo: Pick<IConsumptionTaxAssessmentRepository, 'findMany'>,
    private readonly previa: (scope: AccountingScope, occurrence: OccurrenceRef) => Promise<PreviewOutcome>,
  ) {}

  async find(ownerUserId: string, { obligation, period }: OccurrenceRef): Promise<ConfirmedAssessment | null> {
    const [ano, mes] = period.split('-').map(Number);
    const versoes = (await this.repo.findMany(ownerUserId, ano)).filter((r) => r.mes === mes && r.tributo === obligation);
    const viva = versoes.find((r) => r.status === 'CONFIRMED');
    const linha = viva ?? [...versoes].sort((a, b) => b.confirmedAt.getTime() - a.confirmedAt.getTime())[0];
    if (!linha) return null;
    return {
      live: viva !== undefined,
      unitId: linha.unitId,
      input: {}, // esta família não tem entrada da pessoa
      records: { [obligation]: { sourceType: 'consumption_tax_assessment', sourceId: linha.id, preview: valores(linha) } },
      confirmedByPersonAt: ultimaPessoa(versoes),
      notice: linha.avisoParametroLegal,
      provisionPending: versoes.length > 1 || !linha.provisaoEntryId,
    };
  }

  async confirm(scope: AccountingScope, items: Parameters<ObligationConfirmationPort['confirm']>[1]): Promise<void> {
    for (const { occurrence, preview } of items) {
      const [ano, mes] = occurrence.period.split('-').map(Number);
      const tributo = occurrence.obligation as 'IBS' | 'CBS';
      await this.service.confirmarPeloSistema(scope, { unitId: scope.unitId, anoCalendario: ano, mes, tributo }, preview.taxes[tributo].dueCents);
    }
  }

  async provision(scope: AccountingScope, { records }: ConfirmedAssessment): Promise<void> {
    for (const { sourceId } of Object.values(records)) await this.service.reconcileProvisaoPeloSistema(scope, sourceId);
  }

  /** Com alíquota provisória não há o que comparar: a confirmada nunca a usou. */
  async changed(scope: AccountingScope, occurrence: OccurrenceRef, { records }: ConfirmedAssessment): Promise<boolean> {
    const { preview, prerequisites } = await this.previa(scope, occurrence);
    if (prerequisites.length > 0) return false;
    const [antes, agora] = [records[occurrence.obligation].preview, preview].map((p) => p?.taxes[occurrence.obligation]);
    return antes?.dueCents !== agora?.dueCents || antes?.payableCents !== agora?.payableCents;
  }

  /** Só a marcação dela mesma: o MIT não leva IBS/CBS. */
  async delivered(_ownerUserId: string, { obligation, period }: OccurrenceRef, marked: readonly MarkedObligation[]): Promise<string | null> {
    return marked.some((m) => m.obligation === obligation && m.period === period) ? AVISO_VALOR_MUDOU_APOS_MARCACAO : null;
  }
}

function valores({ tributo, saldoCents, memoria, parametrosSha256, confirmedAt }: ConsumptionTaxAssessment): OccurrencePreview {
  const liquido = saldoCents - splitExtinto(memoria as unknown as MemoriaLinha[]);
  return {
    taxes: { [tributo]: { baseCents: null, dueCents: saldoCents.toString(), payableCents: (liquido > 0n ? liquido : 0n).toString() } },
    parametersSha256: parametrosSha256,
    notices: [],
    calculatedAt: confirmedAt.toISOString(),
  };
}
