import { AppError, ReinfNadaAGerarError } from '../../../../../../lib/errors';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import type { IReinfBatchRepository } from '../../../../repositories/IReinfBatchRepository';
import type { ReinfService } from '../../../../services/ReinfService';
import type { FileOutcome, ObligationFilePort, OccurrenceRef, OwnRecord } from '../../../../ports/ObligationHandlerPort';
import { PRE_REQUISITOS_BR } from '../../models/cicloFiscal';

const ENTREGUE = ['TRANSMITIDO', 'ACEITO'];
const COMPETENCIA = /^\d{4}-\d{2}$/;
const PASSO_HUMANO = 'Lote da EFD-Reinf gerado, sem assinatura: falta assinar e transmitir. O sistema ainda não transmite.';

const esperando = (code: string, detail: string): FileOutcome => ({ kind: 'AWAITING_PREREQUISITE', prerequisites: [{ code, detail }] });

/** CICLO-FISCAL PR-2 (item 14) e PR-3 (item 19) — a EFD-Reinf: o registro próprio (lote transmitido) e a geração do lote. */
export class ReinfObrigacaoAdapter implements ObligationFilePort {
  readonly family = 'REINF';
  readonly obligations = ['REINF'];

  constructor(
    private readonly repo: Pick<IReinfBatchRepository, 'findByCompetencia'>,
    private readonly service: Pick<ReinfService, 'gerarPeloSistema' | 'vigentePeloSistema'>,
  ) {}

  async ownRecordState(ownerUserId: string, { period }: OccurrenceRef): Promise<OwnRecord | null> {
    const lote = (await this.repo.findByCompetencia(ownerUserId, period)).find((b) => ENTREGUE.includes(b.status));
    return lote ? { sourceType: 'reinf_batch', sourceId: lote.id } : null;
  }

  async generateFile(scope: AccountingScope, { period }: OccurrenceRef): Promise<FileOutcome> {
    // A ocorrência trimestral (lucros isentos) não tem lote próprio: os eventos dela saem nos lotes dos meses.
    if (!COMPETENCIA.test(period)) return { kind: 'AWAITING_PREREQUISITE', prerequisites: [] };
    const gerado = (id: string, created: boolean): FileOutcome => ({ kind: 'GENERATED', record: { sourceType: 'reinf_batch', sourceId: id }, created, humanStep: PASSO_HUMANO });
    let atual: { id: string; desatualizado: boolean } | null = null;
    try {
      atual = await this.service.vigentePeloSistema(scope, period);
      // Fato novo ou estornado depois do lote gera outro, também o que uma pessoa gerou e a rotina adotou (dono, 23/12/2026).
      if (atual && !atual.desatualizado) return gerado(atual.id, false);
      return gerado((await this.service.gerarPeloSistema(scope, { unitId: scope.unitId, competencia: period })).batchId, true);
    } catch (error) {
      if (error instanceof ReinfNadaAGerarError && error.errorCode === 'REINF_SEM_FATO') {
        // Com um lote já gerado, dispensar esconderia que ele ficou sem origem (e pode ter sido transmitido por fora).
        if (atual) return esperando('REINF_FATOS_ESTORNADOS', `Os fatos do lote de ${period} foram estornados e não sobrou nada a declarar. Se o lote foi transmitido, confira a exclusão.`);
        return { kind: 'WAIVED', reason: error.message };
      }
      if (!(error instanceof AppError) || error.statusCode >= 500) throw error;
      const conhecido = (PRE_REQUISITOS_BR as readonly string[]).includes(error.errorCode);
      return esperando(conhecido ? error.errorCode : 'REINF_ENTRADA_INVALIDA', error.message);
    }
  }
}
