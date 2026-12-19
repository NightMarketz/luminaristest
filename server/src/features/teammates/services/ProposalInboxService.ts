import { isDeepStrictEqual } from 'node:util';
import type { ActionProposal, Prisma } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import { ConflictError, NotFoundError, ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import type { ITeammateRepository } from '../repositories/ITeammateRepository';
import { ProposalPayloadSchema, type ProposalKind, type ProposalPayload, type ProposalRead } from '../dtos/TeammatesDto';

type ProposalStatus = ProposalRead['status'];

/**
 * O que a caixa usa do repositório de `ActionProposal`, que mora na feature `chat`. Porta estreita declarada aqui e
 * ligada no `lib/factory.ts`: uma feature não importa `repositories/` de outra (M1a, ADR-MODULE-BOUNDARIES §10).
 */
export interface IProposalStore {
  listByStatus(userId: string, status: ProposalStatus): Promise<ActionProposal[]>;
  findOwned(userId: string, id: string, tx?: Prisma.TransactionClient): Promise<ActionProposal | null>;
  transition(id: string, from: ProposalStatus, to: ProposalStatus, tx?: Prisma.TransactionClient): Promise<boolean>;
  expireDue(now: Date): Promise<number>;
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}

/** Código do 409 de quem chega tarde (proposta já decidida, ou vencida). */
export const PROPOSTA_NAO_PENDENTE = 'PROPOSTA_NAO_PENDENTE';
export const PROPOSTA_EXPIRADA = 'PROPOSTA_EXPIRADA';
/** 409 de quem confirma um UPDATE cujo campo mudou no registro depois da proposta (valor de referência `payload.before`). */
export const PROPOSTA_REGISTRO_ALTERADO = 'PROPOSTA_REGISTRO_ALTERADO';
/** L-PR7-1 (D-2026-11-07-TM-PR7-LACUNAS): kind sem serviço dono registrado ainda (PR-4, PR-8, PR-10 registram os deles). */
export const KIND_SEM_DESPACHANTE = 'KIND_SEM_DESPACHANTE';

/**
 * Serviço dono de um `kind` (item 32). `dispatch` roda dentro da tx em que a proposta passa a `EXECUTED`: se o serviço
 * dono recusa, a proposta volta a `PENDING` com o rollback. `afterCommit` é o efeito fora da tx (cache, grafo).
 */
export interface IProposalDispatcher<K extends ProposalKind = ProposalKind> {
  readonly kind: K;
  dispatch(
    user: UserContext,
    payload: Extract<ProposalPayload, { kind: K }>,
    tx: Prisma.TransactionClient,
  ): Promise<{ result: unknown; afterCommit?: () => void }>;
}

/** O que o despachante de `TABLE_ROW` usa do `DynamicTableService` (porta estreita; o serviço dono continua lá). */
export interface ITableRowWriter {
  createTableData(user: UserContext, tableId: string, dto: { data: Record<string, unknown> }, options?: { tx?: Prisma.TransactionClient }): Promise<unknown>;
  updateTableData(user: UserContext, dataId: string, dto: { data: Record<string, unknown> }, options?: { tx?: Prisma.TransactionClient }): Promise<unknown>;
  /** Dados da linha lidos pela tx do chamador (mesma checagem de acesso do update); `null` se a linha não existe. */
  getRowDataInTx(user: UserContext, dataId: string, tx: Prisma.TransactionClient): Promise<Record<string, unknown> | null>;
}

/**
 * `TABLE_ROW` → `DynamicTableService`, como o `LuminarisAgentService.executeProposal` do chat: `CREATE` cria, `UPDATE`
 * atualiza o `data.id`, e o efeito de escrita (KPI/grafo) roda depois do commit. `DELETE` está no contrato (§2.2) mas
 * nenhuma origem gera e o chat também recusa: mesma recusa (lacuna L-PR7-5, registrada).
 *
 * `UPDATE` com `before` (proposta de teammate): se algum campo que a proposta altera tem hoje valor diferente do que
 * tinha quando ela nasceu, não grava e responde 409 `PROPOSTA_REGISTRO_ALTERADO` (a proposta volta a `PENDING` com o
 * rollback; o dono rejeita e pede nova conferência). Mudança em outro campo não bloqueia. A linha é lida pela `tx` da
 * escrita. Sem `before` (chat, ou proposta anterior a esta guarda) não há com o que comparar: confirma como antes.
 */
export class TableRowProposalDispatcher implements IProposalDispatcher<'TABLE_ROW'> {
  readonly kind = 'TABLE_ROW' as const;

  constructor(
    private readonly tables: ITableRowWriter,
    private readonly writeEffects: { afterDataWrite(userId: string): void },
  ) {}

  async dispatch(user: UserContext, payload: Extract<ProposalPayload, { kind: 'TABLE_ROW' }>, tx: Prisma.TransactionClient) {
    let result: unknown;
    if (payload.action === 'CREATE') {
      result = await this.tables.createTableData(user, payload.tableId, { data: payload.data }, { tx });
    } else if (payload.action === 'UPDATE') {
      const { id, ...data } = payload.data;
      if (typeof id !== 'string' || id === '') throw new ValidationError('Proposta de atualização sem o id do registro.');
      if (payload.before) await this.assertUnchanged(user, id, payload.before, tx);
      result = await this.tables.updateTableData(user, id, { data }, { tx });
    } else {
      throw new ValidationError(`Unsupported proposal action: ${payload.action}`);
    }
    return { result, afterCommit: () => this.writeEffects.afterDataWrite(user.userId) };
  }

  private async assertUnchanged(user: UserContext, id: string, before: Record<string, unknown>, tx: Prisma.TransactionClient): Promise<void> {
    const current = await this.tables.getRowDataInTx(user, id, tx);
    if (!current) return; // linha apagada: quem decide é o serviço dono (404), não um 409 inventado aqui
    const changed = Object.keys(before).some((field) => !isDeepStrictEqual(current[field] ?? null, before[field] ?? null));
    if (changed) {
      throw new ConflictError(
        'O registro mudou depois que a proposta foi criada. Rejeite esta proposta e peça uma nova conferência ao teammate.',
        PROPOSTA_REGISTRO_ALTERADO,
      );
    }
  }
}

/**
 * Caixa única de propostas (BE-INCR-TEAMMATES PR-7, itens 31–32; PRE-ADR-TEAMMATES F-TM-8 a).
 *
 * - Item 31: lista as propostas do chat e dos teammates do dono juntas, com `kind`, teammate e expiração.
 * - Item 32: confirmar despacha pelo `kind` para o serviço dono; rejeitar grava `REJECTED`; vencida → 409.
 *   Gate dentro da tx: a leitura, a troca de status (condicional a `PENDING`) e a escrita do serviço dono usam o mesmo
 *   `tx`, então dois cliques não executam duas vezes.
 * - L-PR7-4 (dono, 07/11): `PENDING` com `expiresAt` já passado já é vencida, sem esperar job nenhum: grava `EXPIRED` e
 *   responde 409. L-PR7-1: `kind` sem despachante → 409 `KIND_SEM_DESPACHANTE`, a proposta fica `PENDING`.
 * - Outro dono → 404 (isolamento por tenant).
 */
export class ProposalInboxService {
  private readonly dispatchers = new Map<ProposalKind, IProposalDispatcher>();

  constructor(
    private readonly proposals: IProposalStore,
    private readonly teammates: Pick<ITeammateRepository, 'listLive'>,
    dispatchers: IProposalDispatcher[],
    private readonly clock: () => Date = () => new Date(),
  ) {
    for (const d of dispatchers) this.dispatchers.set(d.kind, d);
  }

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

  async confirm(user: UserContext, id: string): Promise<{ id: string; status: 'EXECUTED'; result: unknown }> {
    const outcome = await this.proposals.runTransaction(async (tx) => {
      const p = await this.pending(user, id, tx);
      if (this.isDue(p)) {
        await this.proposals.transition(p.id, 'PENDING', 'EXPIRED', tx);
        return { expired: true as const };
      }
      const payload = ProposalPayloadSchema.parse(rawPayloadOf(p));
      const dispatcher = this.dispatchers.get(payload.kind);
      if (!dispatcher) {
        throw new ConflictError(`Ainda não há serviço que execute propostas do tipo ${payload.kind}.`, KIND_SEM_DESPACHANTE);
      }
      if (!(await this.proposals.transition(p.id, 'PENDING', 'EXECUTED', tx))) throw notPending();
      const done = await dispatcher.dispatch(user, payload as never, tx);
      return { expired: false as const, ...done };
    });
    // Fora da tx: a gravação de EXPIRED precisa do commit antes do 409.
    if (outcome.expired) throw new ConflictError('A proposta expirou.', PROPOSTA_EXPIRADA);
    logger.info('Proposal confirmed', { proposalId: id });
    outcome.afterCommit?.();
    return { id, status: 'EXECUTED', result: outcome.result };
  }

  async reject(user: UserContext, id: string): Promise<{ id: string; status: 'REJECTED' }> {
    const expired = await this.proposals.runTransaction(async (tx) => {
      const p = await this.pending(user, id, tx);
      if (this.isDue(p)) {
        await this.proposals.transition(p.id, 'PENDING', 'EXPIRED', tx);
        return true;
      }
      if (!(await this.proposals.transition(p.id, 'PENDING', 'REJECTED', tx))) throw notPending();
      return false;
    });
    if (expired) throw new ConflictError('A proposta expirou.', PROPOSTA_EXPIRADA);
    return { id, status: 'REJECTED' };
  }

  /**
   * Item 33, passo do `ProposalExpiryScheduler` (job do sistema, todos os donos). Uma instrução só, condicional a
   * `PENDING`: contra um confirmar ao mesmo tempo, quem troca o status primeiro vence e o outro não faz nada.
   */
  async expireDue(): Promise<number> {
    return this.proposals.expireDue(this.clock());
  }

  private async pending(user: UserContext, id: string, tx: Prisma.TransactionClient): Promise<ActionProposal> {
    const p = await this.proposals.findOwned(user.userId, id, tx);
    if (!p) throw new NotFoundError('Proposta não encontrada.');
    if (p.status === 'EXPIRED') throw new ConflictError('A proposta expirou.', PROPOSTA_EXPIRADA);
    if (p.status !== 'PENDING') throw notPending();
    return p;
  }

  private isDue(p: ActionProposal): boolean {
    return p.expiresAt !== null && p.expiresAt.getTime() < this.clock().getTime();
  }
}

function notPending(): ConflictError {
  return new ConflictError('A proposta já foi decidida.', PROPOSTA_NAO_PENDENTE);
}

/**
 * A forma do contrato (§2.2). A proposta de teammate grava `payload`; a do chat (anterior ao F-TM-8) só tem as colunas
 * `action/tableId/data`, que são um `TABLE_ROW`.
 */
function rawPayloadOf(p: ActionProposal): unknown {
  return p.payload ?? { kind: 'TABLE_ROW', action: p.action, tableId: p.tableId, data: p.data ?? {} };
}
