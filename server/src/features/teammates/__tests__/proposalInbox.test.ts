/**
 * BE-INCR-TEAMMATES PR-7, itens 31–32 — caixa única de propostas com repositório falso (régua: data literal, relógio
 * injetado). Cenário: dono "caixa-dono" com o teammate "Conciliador"; uma proposta do chat (sem payload, sem prazo) e
 * propostas do teammate (com payload e `expiresAt`). Decisões: D-2026-11-07-TM-PR7-LACUNAS (L-PR7-1..4).
 */
import type { ActionProposal, Prisma } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import type { ProposalRead } from '../dtos/TeammatesDto';
import { Role } from '../../users/models/User.model';
import {
  KIND_SEM_DESPACHANTE,
  PROPOSTA_EXPIRADA,
  PROPOSTA_NAO_PENDENTE,
  ProposalInboxService,
  TableRowProposalDispatcher,
  type IProposalStore,
  type ITableRowWriter,
} from '../services/ProposalInboxService';

type ProposalStatus = ProposalRead['status'];

const AGORA = new Date('2026-11-07T12:00:00.000Z');
const DEPOIS = new Date('2026-11-10T12:00:00.000Z'); // 72 h

const dono: UserContext = {
  id: 'u1', userId: 'u1', tenantUserId: 'u1', actorKind: 'OWNER', access: null, name: 'Dono', username: 'caixa-dono', email: 'd@test.local', role: Role.USER,
  createdAt: AGORA, updatedAt: AGORA, userRole: 'USER', userEmail: 'd@test.local',
};
const outro: UserContext = { ...dono, id: 'u2', userId: 'u2', username: 'caixa-outro' };

function row(p: Partial<ActionProposal>): ActionProposal {
  return {
    id: 'p', userId: 'u1', action: 'CREATE', tableId: 'tb1', tableName: 'Clientes', tableLabel: 'Clientes',
    data: { nome: 'Ana' }, status: 'PENDING', createdAt: AGORA, updatedAt: AGORA, kind: 'TABLE_ROW', payload: null,
    teammateId: null, channelMessageId: null, expiresAt: null, ...p,
  } as ActionProposal;
}

function setup(rows: ActionProposal[], clock: () => Date = () => AGORA) {
  const store = new Map(rows.map((r) => [r.id, { ...r }]));
  const repo = {
    listByStatus: jest.fn(async (userId: string, status: ProposalStatus) =>
      [...store.values()].filter((r) => r.userId === userId && r.status === status)),
    findOwned: jest.fn(async (userId: string, id: string) => {
      const r = store.get(id);
      return r && r.userId === userId ? { ...r } : null;
    }),
    transition: jest.fn(async (id: string, from: ProposalStatus, to: ProposalStatus) => {
      const r = store.get(id);
      if (!r || r.status !== from) return false;
      r.status = to;
      return true;
    }),
    expireDue: jest.fn(async (now: Date) => {
      const due = [...store.values()].filter((r) => r.status === 'PENDING' && r.expiresAt !== null && r.expiresAt < now);
      for (const r of due) r.status = 'EXPIRED';
      return due.length;
    }),
    // tx de mentira com rollback: o que o callback mudou volta se ele lançar.
    runTransaction: jest.fn(async <T,>(fn: (tx: never) => Promise<T>) => {
      const snapshot = new Map([...store].map(([k, v]) => [k, { ...v }]));
      try {
        return await fn({ tx: true } as never);
      } catch (e) {
        store.clear();
        for (const [k, v] of snapshot) store.set(k, v);
        throw e;
      }
    }),
  } as unknown as IProposalStore;
  const tables: jest.Mocked<ITableRowWriter> = {
    createTableData: jest.fn(async (..._a: unknown[]) => ({ id: 'linha1' })) as never,
    updateTableData: jest.fn(async (..._a: unknown[]) => ({ id: 'linha2' })) as never,
    getRowDataInTx: jest.fn(async (..._a: unknown[]) => ({ nome: 'Ana' })) as never,
  };
  const effects = { afterDataWrite: jest.fn() };
  const teammates = { listLive: jest.fn(async () => [{ id: 'tm1', name: 'Conciliador' }]) };
  const svc = new ProposalInboxService(repo, teammates as never, [new TableRowProposalDispatcher(tables, effects)], clock);
  return { svc, store, tables, effects, repo };
}

const doChat = row({ id: 'chat1' });
const doTeammate = row({
  id: 'tm-p1', teammateId: 'tm1', expiresAt: DEPOIS, action: 'UPDATE',
  payload: { kind: 'TABLE_ROW', action: 'UPDATE', tableId: 'tb1', data: { id: 'linha2', nome: 'Bia' } },
});
const conciliacao = row({
  id: 'sm1', teammateId: 'tm1', expiresAt: DEPOIS, kind: 'SETTLEMENT_MATCH',
  payload: { kind: 'SETTLEMENT_MATCH', statementLineId: 'l1', targetType: 'RECEIVABLE', targetId: 'r1', amountCents: '1000', rationale: 'valor e data' },
});
const mcp = row({
  id: 'mcp1', teammateId: 'tm1', expiresAt: DEPOIS, kind: 'MCP_TOOL_CALL',
  payload: { kind: 'MCP_TOOL_CALL', mcpServerId: 'srv1', tool: 'buscar', arguments: {} },
});
const limite = row({
  id: 'lim1', teammateId: 'tm1', kind: 'LIMITE_ATINGIDO',
  payload: { kind: 'LIMITE_ATINGIDO', limit: 'DAILY_TURNS', teammateId: 'tm1' },
});

describe('item 31 — GET /proposals?status=PENDING: as duas origens juntas', () => {
  it('lista a do chat e a do teammate, com kind, teammate (nome exibido) e expiração', async () => {
    const { svc } = setup([doChat, doTeammate, row({ id: 'alheia', userId: 'u2' })]);
    const out = await svc.list(dono, 'PENDING');
    expect(out.map((p) => p.id).sort()).toEqual(['chat1', 'tm-p1']);
    const chat = out.find((p) => p.id === 'chat1')!;
    expect(chat).toMatchObject({ kind: 'TABLE_ROW', teammate: null, expiresAt: null });
    expect(chat.payload).toEqual({ kind: 'TABLE_ROW', action: 'CREATE', tableId: 'tb1', data: { nome: 'Ana' } });
    expect(out.find((p) => p.id === 'tm-p1')).toMatchObject({
      kind: 'TABLE_ROW', teammate: { id: 'tm1', name: 'Conciliador' }, expiresAt: DEPOIS.toISOString(),
    });
  });

  it('linha fora do contrato não derruba a caixa: as outras aparecem', async () => {
    const { svc } = setup([row({ id: 'torta', teammateId: 'tm1', payload: { kind: 'TABLE_ROW', campoEstranho: 1 } }), doChat]);
    expect((await svc.list(dono, 'PENDING')).map((p) => p.id)).toEqual(['chat1']);
  });
});

describe('item 32 — confirmar despacha pelo kind; rejeitar; vencida → 409', () => {
  it('TABLE_ROW do chat (colunas antigas) → createTableData na tx; EXECUTED; efeito depois do commit', async () => {
    const { svc, store, tables, effects } = setup([doChat]);
    const out = await svc.confirm(dono, 'chat1');
    expect(out).toEqual({ id: 'chat1', status: 'EXECUTED', result: { id: 'linha1' } });
    expect(tables.createTableData).toHaveBeenCalledWith(dono, 'tb1', { data: { nome: 'Ana' } }, { tx: { tx: true } });
    expect(store.get('chat1')!.status).toBe('EXECUTED');
    expect(effects.afterDataWrite).toHaveBeenCalledWith('u1');
  });

  it('TABLE_ROW do teammate (payload UPDATE) → updateTableData do data.id, sem o id nos dados', async () => {
    const { svc, tables } = setup([doTeammate]);
    await svc.confirm(dono, 'tm-p1');
    expect(tables.updateTableData).toHaveBeenCalledWith(dono, 'linha2', { data: { nome: 'Bia' } }, { tx: { tx: true } });
  });

  it('serviço dono recusa → a proposta continua PENDING (rollback) e nada de efeito', async () => {
    const { svc, store, tables, effects } = setup([doChat]);
    tables.createTableData.mockRejectedValueOnce(new Error('campo obrigatório'));
    await expect(svc.confirm(dono, 'chat1')).rejects.toThrow('campo obrigatório');
    expect(store.get('chat1')!.status).toBe('PENDING');
    expect(effects.afterDataWrite).not.toHaveBeenCalled();
  });

  it.each([
    ['SETTLEMENT_MATCH', 'sm1', conciliacao],
    ['MCP_TOOL_CALL', 'mcp1', mcp],
    ['LIMITE_ATINGIDO', 'lim1', limite],
  ])('%s sem despachante registrado → 409 KIND_SEM_DESPACHANTE, segue PENDING (L-PR7-1/2)', async (_k, id, p) => {
    const { svc, store, tables } = setup([p]);
    await expect(svc.confirm(dono, id)).rejects.toMatchObject({ statusCode: 409, errorCode: KIND_SEM_DESPACHANTE });
    expect(store.get(id)!.status).toBe('PENDING');
    expect(tables.createTableData).not.toHaveBeenCalled();
  });

  it('rejeitar grava REJECTED e não executa nada', async () => {
    const { svc, store, tables } = setup([doTeammate]);
    expect(await svc.reject(dono, 'tm-p1')).toEqual({ id: 'tm-p1', status: 'REJECTED' });
    expect(store.get('tm-p1')!.status).toBe('REJECTED');
    expect(tables.updateTableData).not.toHaveBeenCalled();
  });

  it('proposta EXPIRED → 409 PROPOSTA_EXPIRADA', async () => {
    const { svc, tables } = setup([row({ id: 'velha', status: 'EXPIRED', expiresAt: AGORA })]);
    await expect(svc.confirm(dono, 'velha')).rejects.toMatchObject({ statusCode: 409, errorCode: PROPOSTA_EXPIRADA });
    expect(tables.createTableData).not.toHaveBeenCalled();
  });

  it('PENDING com expiresAt já passado → 409 e grava EXPIRED (L-PR7-4)', async () => {
    const depoisDoPrazo = () => new Date('2026-11-10T12:00:01.000Z');
    const { svc, store, tables } = setup([doTeammate], depoisDoPrazo);
    await expect(svc.confirm(dono, 'tm-p1')).rejects.toMatchObject({ statusCode: 409, errorCode: PROPOSTA_EXPIRADA });
    expect(store.get('tm-p1')!.status).toBe('EXPIRED');
    expect(tables.updateTableData).not.toHaveBeenCalled();
  });

  it('segundo clique depois do primeiro concluído → 409 PROPOSTA_NAO_PENDENTE, uma execução só (A2)', async () => {
    const { svc, tables } = setup([doChat]);
    await svc.confirm(dono, 'chat1');
    await expect(svc.confirm(dono, 'chat1')).rejects.toMatchObject({ statusCode: 409, errorCode: PROPOSTA_NAO_PENDENTE });
    await expect(svc.reject(dono, 'chat1')).rejects.toMatchObject({ statusCode: 409, errorCode: PROPOSTA_NAO_PENDENTE });
    expect(tables.createTableData).toHaveBeenCalledTimes(1);
  });

  it('perdeu a troca de status para outro clique → 409 e o despachante não roda (L-20261217-002430-d664)', async () => {
    const { svc, tables, repo } = setup([doChat]);
    (repo.transition as jest.Mock).mockResolvedValue(false);
    await expect(svc.confirm(dono, 'chat1')).rejects.toMatchObject({ statusCode: 409, errorCode: PROPOSTA_NAO_PENDENTE });
    await expect(svc.reject(dono, 'chat1')).rejects.toMatchObject({ statusCode: 409, errorCode: PROPOSTA_NAO_PENDENTE });
    expect(tables.createTableData).not.toHaveBeenCalled();
  });

  it('proposta de outro dono → 404, sem tocar no status', async () => {
    const { svc, store } = setup([doChat]);
    await expect(svc.confirm(outro, 'chat1')).rejects.toMatchObject({ statusCode: 404 });
    await expect(svc.reject(outro, 'chat1')).rejects.toMatchObject({ statusCode: 404 });
    expect(store.get('chat1')!.status).toBe('PENDING');
  });
});

describe('item 33 — expireDue usa o relógio do serviço', () => {
  it.each([
    ['no instante exato do prazo', '2026-11-10T12:00:00.000Z', 0, 'PENDING'],
    ['1 ms depois', '2026-11-10T12:00:00.001Z', 1, 'EXPIRED'],
  ])('%s', async (_n, agora, n, status) => {
    const { svc, store } = setup([doTeammate, doChat], () => new Date(agora));
    expect(await svc.expireDue()).toBe(n);
    expect([store.get('tm-p1')!.status, store.get('chat1')!.status]).toEqual([status, 'PENDING']);
  });

  it('o job vence entre a leitura e a troca de status do confirmar → 409, EXPIRED e nada executa', async () => {
    const { svc, store, tables, repo } = setup([doTeammate]);
    const lida = { ...store.get('tm-p1')! };
    (repo.findOwned as jest.Mock).mockImplementationOnce(async () => {
      await repo.expireDue(new Date('2026-11-10T12:00:00.001Z'));
      return lida;
    });
    // O rollback de mentira desfaria também a escrita do job, que no banco é de outra conexão: aqui a tx só repassa.
    (repo.runTransaction as jest.Mock).mockImplementationOnce((fn: (tx: never) => Promise<unknown>) => fn({ tx: true } as never));
    await expect(svc.confirm(dono, 'tm-p1')).rejects.toMatchObject({ statusCode: 409, errorCode: PROPOSTA_NAO_PENDENTE });
    expect(store.get('tm-p1')!.status).toBe('EXPIRED');
    expect(tables.updateTableData).not.toHaveBeenCalled();
  });
});

/**
 * Correção 3 (19/12/2026, dono: "executa os dois"): confirmar um UPDATE não grava por cima de um registro que mudou
 * depois da proposta. A referência é `payload.before` (valor dos campos que a proposta altera, no instante em que
 * nasceu); a checagem lê a linha pela MESMA tx da escrita.
 */
describe('correção 3 — proposta velha: o registro mudou desde que a proposta nasceu', () => {
  const CODIGO = 'PROPOSTA_REGISTRO_ALTERADO';
  const comReferencia = (before?: Record<string, unknown>) => row({
    id: 'tm-p2', teammateId: 'tm1', expiresAt: DEPOIS, action: 'UPDATE',
    payload: { kind: 'TABLE_ROW', action: 'UPDATE', tableId: 'tb1', data: { id: 'linha2', nome: 'Bia' }, ...(before ? { before } : {}) } as Prisma.JsonObject,
  });

  it('o campo que a proposta altera mudou: 409 com código próprio, nada gravado, a proposta segue PENDING', async () => {
    const { svc, store, tables, effects } = setup([comReferencia({ nome: 'Ana' })]);
    tables.getRowDataInTx.mockResolvedValueOnce({ nome: 'Caio', idade: 30 });
    await expect(svc.confirm(dono, 'tm-p2')).rejects.toMatchObject({ statusCode: 409, errorCode: CODIGO, message: expect.stringContaining('nova conferência') });
    expect(tables.updateTableData).not.toHaveBeenCalled();
    expect(effects.afterDataWrite).not.toHaveBeenCalled();
    expect(store.get('tm-p2')!.status).toBe('PENDING');
  });

  it('só OUTRO campo mudou: não bloqueia, grava', async () => {
    const { svc, tables } = setup([comReferencia({ nome: 'Ana' })]);
    tables.getRowDataInTx.mockResolvedValueOnce({ nome: 'Ana', idade: 99 });
    await svc.confirm(dono, 'tm-p2');
    expect(tables.updateTableData).toHaveBeenCalledWith(dono, 'linha2', { data: { nome: 'Bia' } }, { tx: { tx: true } });
  });

  it('a leitura e a escrita usam a mesma tx', async () => {
    const { svc, tables } = setup([comReferencia({ nome: 'Ana' })]);
    tables.getRowDataInTx.mockResolvedValueOnce({ nome: 'Ana' });
    await svc.confirm(dono, 'tm-p2');
    const txLeitura = tables.getRowDataInTx.mock.calls[0][2];
    const txEscrita = (tables.updateTableData.mock.calls[0][3] as { tx: unknown }).tx;
    expect(txLeitura).toBe(txEscrita);
  });

  it('campo que não existia na referência (null) e agora tem valor: bloqueia; segue sem valor: grava', async () => {
    const velha = row({
      id: 'tm-p3', teammateId: 'tm1', expiresAt: DEPOIS, action: 'UPDATE',
      payload: { kind: 'TABLE_ROW', action: 'UPDATE', tableId: 'tb1', data: { id: 'linha2', tel: '99' }, before: { tel: null } },
    });
    const a = setup([velha]);
    a.tables.getRowDataInTx.mockResolvedValueOnce({ nome: 'Ana', tel: '11' });
    await expect(a.svc.confirm(dono, 'tm-p3')).rejects.toMatchObject({ errorCode: CODIGO });
    const b = setup([velha]);
    b.tables.getRowDataInTx.mockResolvedValueOnce({ nome: 'Ana' });
    await b.svc.confirm(dono, 'tm-p3');
    expect(b.tables.updateTableData).toHaveBeenCalledTimes(1);
  });

  it('proposta antiga, sem valor de referência (chat ou teammate anterior a esta correção): confirma como antes, sem ler a linha', async () => {
    const { svc, tables } = setup([doTeammate]);
    await svc.confirm(dono, 'tm-p1');
    expect(tables.getRowDataInTx).not.toHaveBeenCalled();
    expect(tables.updateTableData).toHaveBeenCalledTimes(1);
  });

  it('o registro foi apagado: a checagem deixa a decisão ao serviço dono (404 dele), sem 409 inventado', async () => {
    const { svc, tables } = setup([comReferencia({ nome: 'Ana' })]);
    tables.getRowDataInTx.mockResolvedValueOnce(null);
    tables.updateTableData.mockRejectedValueOnce(new Error('Data entry not found.'));
    await expect(svc.confirm(dono, 'tm-p2')).rejects.toThrow('Data entry not found.');
  });

  it('compara o valor de referência por VALOR: lista nova com o mesmo conteúdo não bloqueia, conteúdo diferente bloqueia', async () => {
    const igual = setup([comReferencia({ tags: ['a', 'b'] })]);
    igual.tables.getRowDataInTx.mockResolvedValueOnce({ tags: ['a', 'b'] }); // outra instância, mesmo conteúdo
    await igual.svc.confirm(dono, 'tm-p2');
    expect(igual.tables.updateTableData).toHaveBeenCalledTimes(1);

    const diferente = setup([comReferencia({ tags: ['a', 'b'] })]);
    diferente.tables.getRowDataInTx.mockResolvedValueOnce({ tags: ['a', 'c'] });
    await expect(diferente.svc.confirm(dono, 'tm-p2')).rejects.toMatchObject({ errorCode: CODIGO });
    expect(diferente.tables.updateTableData).not.toHaveBeenCalled();
  });
});
