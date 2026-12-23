import type { IReinfBatchRepository } from '../../../../repositories/IReinfBatchRepository';
import type { ObligationRecordPort, OccurrenceRef, OwnRecord } from '../../../../ports/ObligationHandlerPort';

const ENTREGUE = ['TRANSMITIDO', 'ACEITO'];

/**
 * CICLO-FISCAL PR-2 (item 14) — a EFD-Reinf tem registro próprio: o lote da competência. A rotina ainda não gera o arquivo
 * (PR-3, item 19), então aqui só se lê se o lote já foi transmitido.
 */
export class ReinfRegistroProprioAdapter implements ObligationRecordPort {
  readonly family = 'REINF';
  readonly obligations = ['REINF'];

  constructor(private readonly repo: Pick<IReinfBatchRepository, 'findByCompetencia'>) {}

  async ownRecordState(ownerUserId: string, { period }: OccurrenceRef): Promise<OwnRecord | null> {
    const lote = (await this.repo.findByCompetencia(ownerUserId, period)).find((b) => ENTREGUE.includes(b.status));
    return lote ? { sourceType: 'reinf_batch', sourceId: lote.id } : null;
  }
}
