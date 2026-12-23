import type { Prisma } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import type { ProposalPayload } from '../dtos/TeammatesDto';
import type { ITeammateRepository } from '../repositories/ITeammateRepository';
import type { IProposalDispatcher } from './ProposalInboxService';

/**
 * `LIMITE_ATINGIDO` confirmado (D-2026-11-07-TM-PR7-LACUNAS, L-PR7-2): retoma o teammate. A thread retoma pelo próprio
 * `EXECUTED` da proposta. Se o limite continuar estourado, o próximo turno pausa de novo.
 */
export class LimitReachedProposalDispatcher implements IProposalDispatcher<'LIMITE_ATINGIDO'> {
  readonly kind = 'LIMITE_ATINGIDO' as const;

  constructor(private readonly teammates: Pick<ITeammateRepository, 'setStatus'>) {}

  async dispatch(user: UserContext, payload: Extract<ProposalPayload, { kind: 'LIMITE_ATINGIDO' }>, tx: Prisma.TransactionClient) {
    if (payload.teammateId) await this.teammates.setStatus(user.userId, payload.teammateId, 'ACTIVE', tx);
    return { result: { resumed: payload.teammateId ? 'TEAMMATE' : 'THREAD' } };
  }
}
