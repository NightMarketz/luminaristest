/**
 * Correção 3 (TEAMMATES, 19/12/2026), caminho do chat: a proposta de UPDATE de um teammate pode ser confirmada pelo chat
 * (`confirmedProposalId`), então o chat usa a MESMA guarda da caixa (`assertRowUnchangedSinceProposal`): se um campo que
 * a proposta altera mudou desde que ela nasceu, 409 `PROPOSTA_REGISTRO_ALTERADO`, nada gravado e a proposta segue
 * PENDING. Sem `before` (proposta do chat, ou anterior à guarda) confirma como antes.
 */
import { LuminarisAgentService } from '../LuminarisAgentService';
import { ConflictError } from '../../../../lib/errors';
import type { UserContext } from '@/lib/authUtils';
import { Role } from '@/features/users/models/User.model';

const ana: UserContext = {
  id: 'ana', userId: 'ana', tenantUserId: 'ana', actorKind: 'OWNER', access: null, name: 'ana', username: 'ana', email: 'ana@test.co', userEmail: 'ana@test.co',
  role: Role.USER, userRole: Role.USER, createdAt: new Date(), updatedAt: new Date(),
};

type Status = 'PENDING' | 'EXECUTED';

function setup(opts: { payload: unknown; current?: Record<string, unknown> | null }) {
  const state = { status: 'PENDING' as Status };
  const tx = { id: 'tx-do-chat' };
  const proposal = {
    id: 'p1', userId: 'ana', action: 'UPDATE', tableId: 'tb1', status: 'PENDING', expiresAt: null,
    data: { id: 'linha1', nome: 'Bia' }, kind: 'TABLE_ROW', payload: opts.payload,
  };
  const proposals = {
    findById: jest.fn(async () => proposal),
    transition: jest.fn(async (_id: string, _from: string, to: Status) => { state.status = to; return true; }),
    // tx de verdade desfaz o status se a função lança
    runTransaction: jest.fn(async <T,>(fn: (t: unknown) => Promise<T>) => {
      const snapshot = state.status;
      try { return await fn(tx); } catch (e) { state.status = snapshot; throw e; }
    }),
    deleteOldProposals: jest.fn(async () => undefined),
  };
  const tables = {
    getRowDataInTx: jest.fn(async () => (opts.current === undefined ? { nome: 'Ana' } : opts.current)),
    updateTableData: jest.fn(async () => ({ id: 'linha1' })),
    createTableData: jest.fn(),
  };
  const writeEffects = { afterDataWrite: jest.fn() };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- só os colaboradores que executeProposal usa
  const agent = new LuminarisAgentService(tables as any, proposals as any, {} as any, writeEffects as any, {} as any);
  return { agent, state, tx, tables, writeEffects };
}

const comReferencia = (before: Record<string, unknown>) => ({ kind: 'TABLE_ROW', action: 'UPDATE', tableId: 'tb1', data: { id: 'linha1', nome: 'Bia' }, before });

describe('chat confirma proposta de teammate com `before`', () => {
  it('campo alterado mudou: 409 PROPOSTA_REGISTRO_ALTERADO, nada gravado, a proposta segue PENDING', async () => {
    const { agent, state, tables, writeEffects } = setup({ payload: comReferencia({ nome: 'Ana' }), current: { nome: 'HUMANO' } });
    const err = await agent.executeProposal(ana, 'p1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as ConflictError).errorCode).toBe('PROPOSTA_REGISTRO_ALTERADO');
    expect(tables.updateTableData).not.toHaveBeenCalled();
    expect(writeEffects.afterDataWrite).not.toHaveBeenCalled();
    expect(state.status).toBe('PENDING');
  });

  it('só outro campo mudou: grava', async () => {
    const { agent, state, tables } = setup({ payload: comReferencia({ nome: 'Ana' }), current: { nome: 'Ana', idade: 40 } });
    await expect(agent.executeProposal(ana, 'p1')).resolves.toMatchObject({ success: true });
    expect(tables.updateTableData).toHaveBeenCalledTimes(1);
    expect(state.status).toBe('EXECUTED');
  });

  it('lê e grava pela mesma tx', async () => {
    const { agent, tx, tables } = setup({ payload: comReferencia({ nome: 'Ana' }), current: { nome: 'Ana' } });
    await agent.executeProposal(ana, 'p1');
    expect(tables.getRowDataInTx).toHaveBeenCalledWith(ana, 'linha1', tx);
    expect(tables.updateTableData).toHaveBeenCalledWith(ana, 'linha1', { data: { nome: 'Bia' } }, { tx });
  });

  it('sem `before` (proposta do chat ou anterior à guarda): confirma como antes, sem ler a linha', async () => {
    for (const payload of [null, { kind: 'TABLE_ROW', action: 'UPDATE', tableId: 'tb1', data: { id: 'linha1', nome: 'Bia' } }]) {
      const { agent, state, tables } = setup({ payload, current: { nome: 'HUMANO' } });
      await expect(agent.executeProposal(ana, 'p1')).resolves.toMatchObject({ success: true });
      expect(tables.getRowDataInTx).not.toHaveBeenCalled();
      expect(tables.updateTableData).toHaveBeenCalledTimes(1);
      expect(state.status).toBe('EXECUTED');
    }
  });

  it('linha apagada (null): a guarda não inventa 409, o update decide', async () => {
    const { agent, tables } = setup({ payload: comReferencia({ nome: 'Ana' }), current: null });
    await agent.executeProposal(ana, 'p1');
    expect(tables.updateTableData).toHaveBeenCalledTimes(1);
  });
});
