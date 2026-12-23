/**
 * Chat, 19/12/2026: a proposta de UPDATE criada pelo chat passa a nascer com `payload.before` (o valor de cada campo
 * que ela altera, no mesmo formato do TeammateRunner), então a guarda de proposta velha (`proposalRowGuard`) também
 * a cobre: o registro mudou depois da proposta → confirmar pelo chat dá 409 `PROPOSTA_REGISTRO_ALTERADO`, nada é
 * gravado e a proposta segue PENDING. O caminho normal (registro igual) segue gravando. Sem `expiresAt` (L-PR7-3):
 * a proposta do chat continua no ciclo de 24 h. Proposta já gravada sem `before` confirma como antes.
 */
import { LuminarisAgentService } from '../LuminarisAgentService';
import { DynamicTablePolicy } from '@/features/dynamicTables/policies/DynamicTablePolicy';
import { ProposalPayloadSchema } from '../../../teammates/dtos/TeammatesDto';
import { ConflictError } from '@/lib/errors';
import type { UserContext } from '@/lib/authUtils';
import { Role } from '@/features/users/models/User.model';

const dono: UserContext = {
  id: 'dono', userId: 'dono', tenantUserId: 'dono', actorKind: 'OWNER', access: null, name: 'dono', username: 'dono', email: 'dono@test.co', userEmail: 'dono@test.co',
  role: Role.USER, userRole: Role.USER, createdAt: new Date(), updatedAt: new Date(),
};

const tabela = {
  id: 'tb1', name: 'clientes', userId: 'dono',
  schema: { fields: [{ name: 'nome', label: 'Nome', type: 'string', required: true }, { name: 'cidade', label: 'Cidade', type: 'string' }] },
};

type Row = { id: string; dynamicTableId: string; data: Record<string, unknown> };

/** Repositório de proposta e tabela em memória: o que o chat cria é o que o chat confirma. */
function setup(row: Row) {
  const store = new Map<string, Record<string, unknown>>();
  const txToken = { id: 'tx-do-chat' };
  const proposals = {
    create: jest.fn(async (data: Record<string, unknown>) => {
      const created = { ...data, id: 'p1', kind: 'TABLE_ROW', payload: data.payload ?? null, expiresAt: data.expiresAt ?? null, createdAt: new Date() };
      store.set('p1', created);
      return created;
    }),
    findById: jest.fn(async (id: string) => store.get(id) ?? null),
    transition: jest.fn(async (id: string, _from: string, to: string) => { store.get(id)!.status = to; return true; }),
    runTransaction: jest.fn(async <T,>(fn: (t: unknown) => Promise<T>) => {
      const before = store.get('p1')?.status;
      try { return await fn(txToken); } catch (e) { if (store.get('p1')) store.get('p1')!.status = before; throw e; }
    }),
    deleteOldProposals: jest.fn(async () => undefined),
  };
  const tables = {
    getTableById: jest.fn(async () => tabela),
    getTableDataByIds: jest.fn(async (_u: UserContext, _t: string, ids: string[]) => (ids.includes(row.id) ? [row] : [])),
    getRowDataInTx: jest.fn(async () => row.data),
    updateTableData: jest.fn(async () => ({ id: row.id })),
    createTableData: jest.fn(async () => ({ id: 'novo' })),
  };
  const writeEffects = { afterDataWrite: jest.fn(), afterStructureWrite: jest.fn() };
  const agent = new LuminarisAgentService(tables as any, proposals as any, new DynamicTablePolicy(), writeEffects as any, {} as any);
  return { agent, store, proposals, tables, writeEffects };
}

const propor = (agent: LuminarisAgentService, data: Record<string, unknown>) =>
  agent.handleToolCall(dono, 'request_record_update', { tableId: 'tb1', recordId: 'r1', data });

describe('chat: a proposta de UPDATE nasce com `before`', () => {
  it('grava `payload.before` com o valor atual de cada campo alterado (ausente vira null), no formato do teammate', async () => {
    const { agent, proposals } = setup({ id: 'r1', dynamicTableId: 'tb1', data: { nome: 'Ana', cidade: 'Recife' } });
    await expect(propor(agent, { nome: 'Bia', cidade: 'Olinda' })).resolves.toMatchObject({ status: 'PROPOSED', proposalId: 'p1' });
    const created = proposals.create.mock.calls[0][0] as { payload: unknown; data: unknown };
    expect(created.payload).toEqual({
      kind: 'TABLE_ROW', action: 'UPDATE', tableId: 'tb1',
      data: { nome: 'Bia', cidade: 'Olinda', id: 'r1' },
      before: { nome: 'Ana', cidade: 'Recife' },
    });
    expect(ProposalPayloadSchema.safeParse(created.payload).success).toBe(true); // o contrato da caixa aceita
    expect(created.data).toEqual({ nome: 'Bia', cidade: 'Olinda', id: 'r1' });   // a coluna `data` segue como era
  });

  it('campo que o registro ainda não tem entra como null', async () => {
    const { agent, proposals } = setup({ id: 'r1', dynamicTableId: 'tb1', data: { nome: 'Ana' } });
    await propor(agent, { cidade: 'Olinda' });
    expect((proposals.create.mock.calls[0][0] as { payload: { before: unknown } }).payload.before).toEqual({ cidade: null });
  });

  it('não grava `expiresAt` (L-PR7-3: a proposta do chat segue o ciclo de 24 h) nem `teammateId`', async () => {
    const { agent, proposals } = setup({ id: 'r1', dynamicTableId: 'tb1', data: { nome: 'Ana' } });
    await propor(agent, { nome: 'Bia' });
    const created = proposals.create.mock.calls[0][0] as Record<string, unknown>;
    expect(created.expiresAt).toBeUndefined();
    expect(created.teammateId).toBeUndefined();
  });

  it('CREATE segue sem payload (não há registro para comparar)', async () => {
    const { agent, proposals } = setup({ id: 'r1', dynamicTableId: 'tb1', data: {} });
    await agent.handleToolCall(dono, 'request_record_creation', { tableId: 'tb1', data: { nome: 'Nova' } });
    expect((proposals.create.mock.calls[0][0] as Record<string, unknown>).payload).toBeUndefined();
  });
});

describe('chat: confirmar proposta de UPDATE do próprio chat', () => {
  it('o registro mudou depois da proposta: 409 PROPOSTA_REGISTRO_ALTERADO, nada gravado, segue PENDING', async () => {
    const row: Row = { id: 'r1', dynamicTableId: 'tb1', data: { nome: 'Ana' } };
    const { agent, store, tables, writeEffects } = setup(row);
    await propor(agent, { nome: 'Bia' });
    row.data = { nome: 'Alterado por uma pessoa' }; // depois da proposta
    const err = await agent.executeProposal(dono, 'p1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as ConflictError).errorCode).toBe('PROPOSTA_REGISTRO_ALTERADO');
    expect(tables.updateTableData).not.toHaveBeenCalled();
    expect(writeEffects.afterDataWrite).not.toHaveBeenCalled();
    expect(store.get('p1')!.status).toBe('PENDING');
  });

  it('o registro continua igual: grava e marca EXECUTED', async () => {
    const row: Row = { id: 'r1', dynamicTableId: 'tb1', data: { nome: 'Ana', cidade: 'Recife' } };
    const { agent, store, tables } = setup(row);
    await propor(agent, { nome: 'Bia' });
    row.data = { nome: 'Ana', cidade: 'Outra' }; // mudou só um campo que a proposta não altera
    await expect(agent.executeProposal(dono, 'p1')).resolves.toMatchObject({ success: true });
    expect(tables.updateTableData).toHaveBeenCalledWith(dono, 'r1', { data: { nome: 'Bia' } }, expect.anything());
    expect(store.get('p1')!.status).toBe('EXECUTED');
  });

  it('proposta do chat já gravada ANTES desta mudança (sem payload): confirma como antes, sem ler a linha', async () => {
    const row: Row = { id: 'r1', dynamicTableId: 'tb1', data: { nome: 'qualquer coisa' } };
    const { agent, store, tables } = setup(row);
    store.set('p1', { id: 'p1', userId: 'dono', action: 'UPDATE', tableId: 'tb1', status: 'PENDING', kind: 'TABLE_ROW', payload: null, expiresAt: null, data: { nome: 'Bia', id: 'r1' } });
    await expect(agent.executeProposal(dono, 'p1')).resolves.toMatchObject({ success: true });
    expect(tables.getRowDataInTx).not.toHaveBeenCalled();
    expect(tables.updateTableData).toHaveBeenCalledTimes(1);
    expect(store.get('p1')!.status).toBe('EXECUTED');
  });
});
