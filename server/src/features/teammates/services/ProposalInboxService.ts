import type { ActionProposal } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import logger from '../../../lib/logger';
import type { ITeammateRepository } from '../repositories/ITeammateRepository';
import { ProposalPayloadSchema, type ProposalRead } from '../dtos/TeammatesDto';

type ProposalStatus = ProposalRead['status'];

/**
 * O que a caixa usa do repositório de `ActionProposal`, que mora na feature `chat`. Porta estreita declarada aqui e
 * ligada no `lib/factory.ts`: uma feature não importa `repositories/` de outra (M1a, ADR-MODULE-BOUNDARIES §10).
 */
export interface IProposalStore {
  listByStatus(userId: string, status: ProposalStatus): Promise<ActionProposal[]>;
}

/**
 * Caixa única de propostas (BE-INCR-TEAMMATES PR-7, itens 31–32; PRE-ADR-TEAMMATES F-TM-8 a).
 *
 * - Item 31: lista as propostas do chat e dos teammates do dono juntas, com `kind`, teammate e expiração.
 * Uma linha fora do contrato fica de fora, sem derrubar a lista.
 */
export class ProposalInboxService {
  constructor(
    private readonly proposals: IProposalStore,
    private readonly teammates: Pick<ITeammateRepository, 'listLive'>,
  ) {}

  async list(user: UserContext, status: ProposalStatus): Promise<ProposalRead[]> {
    const [rows, teammates] = await Promise.all([this.proposals.listByStatus(user.userId, status), this.teammates.listLive(user.userId)]);
    const names = new Map(teammates.map((t) => [t.id, t.name]));
    return rows.flatMap((p) => {
      const payload = ProposalPayloadSchema.safeParse(rawPayloadOf(p));
      if (!payload.success) {
        // Uma linha fora do contrato não pode derrubar a caixa inteira: fica de fora, com erro no log (sem o conteúdo).
        logger.error('Proposal outside the contract left out of the inbox', { proposalId: p.id, kind: p.kind });
        return [];
      }
      return [{
        id: p.id,
        kind: payload.data.kind,
        status,
        payload: payload.data,
        teammate: p.teammateId ? { id: p.teammateId, name: names.get(p.teammateId) ?? null } : null,
        channelMessageId: p.channelMessageId,
        expiresAt: p.expiresAt ? p.expiresAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
      }];
    });
  }
}

/**
 * A forma do contrato (§2.2). A proposta de teammate grava `payload`; a do chat (anterior ao F-TM-8) só tem as colunas
 * `action/tableId/data`, que são um `TABLE_ROW`.
 */
function rawPayloadOf(p: ActionProposal): unknown {
  return p.payload ?? { kind: 'TABLE_ROW', action: p.action, tableId: p.tableId, data: p.data ?? {} };
}
