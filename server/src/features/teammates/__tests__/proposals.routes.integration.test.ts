/**
 * BE-INCR-TEAMMATES PR-7, itens 31–32 — /api/proposals pela pilha real (makeApp + authHeader + SQLite; régua A6, com
 * 2ª leitura). Cenário "caixa-dono": uma tabela "Clientes", uma proposta do chat (colunas antigas, sem prazo) e uma do
 * teammate "Conciliador" (payload + expiresAt de 72 h); outro dono com proposta própria. Data de referência literal.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, resetDb, disconnectDb, seedUser, seedDynamicTable, authHeader } from '@test/helpers';
import { ActionProposalRepository } from '@/features/chat/repositories/ActionProposalRepository';
import { ProposalExpiryScheduler } from '@/jobs/ProposalExpiryScheduler';
import { DynamicTableService } from '@/features/dynamicTables/services/DynamicTableService';

const app = makeApp();
const SCHEMA = { fields: [{ name: 'title', label: 'Title', type: 'string', required: true }] };
const CRIADA = new Date('2026-11-07T12:00:00.000Z');
const PRAZO_LONGE = new Date('2099-01-01T00:00:00.000Z');

beforeAll(() => {
  pushTestSchema();
}, 120000);

afterEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await disconnectDb();
});

async function cenario() {
  const dono = await seedUser({ username: 'caixa-dono' });
  const outro = await seedUser({ username: 'caixa-outro' });
  const tabela = await seedDynamicTable({ userId: dono.id, name: 'Clientes', schema: SCHEMA });
  const tm = await prisma.teammate.create({
    data: { userId: dono.id, name: 'Conciliador', role: 'Conciliação', playbook: 'p', allowedTools: ['request_record_creation'], provider: 'anthropic', model: 'claude-x' },
  });
  const base = { tableId: tabela.id, tableName: 'Clientes', tableLabel: 'Clientes', action: 'CREATE', createdAt: CRIADA };
  const doChat = await prisma.actionProposal.create({ data: { ...base, userId: dono.id, data: { title: 'do chat' } } });
  const doTeammate = await prisma.actionProposal.create({
    data: {
      ...base, userId: dono.id, data: { title: 'do teammate' }, kind: 'TABLE_ROW', teammateId: tm.id, expiresAt: PRAZO_LONGE,
      payload: { kind: 'TABLE_ROW', action: 'CREATE', tableId: tabela.id, data: { title: 'do teammate' } },
    },
  });
  const alheia = await prisma.actionProposal.create({ data: { ...base, userId: outro.id, data: { title: 'alheia' } } });
  return { dono, outro, tabela, tm, doChat, doTeammate, alheia };
}

describe('/api/proposals (itens 31–32)', () => {
  it('GET lista as duas origens do dono, com kind, teammate e expiração; a do outro dono não aparece', async () => {
    const { dono, tm, doChat, doTeammate } = await cenario();
    const res = await request(app).get('/api/proposals?status=PENDING').set(authHeader({ id: dono.id, username: dono.username }));
    expect(res.status).toBe(200);
    const ids = res.body.data.map((p: { id: string }) => p.id).sort();
    expect(ids).toEqual([doChat.id, doTeammate.id].sort());
    const tmItem = res.body.data.find((p: { id: string }) => p.id === doTeammate.id);
    expect(tmItem).toMatchObject({ kind: 'TABLE_ROW', status: 'PENDING', teammate: { id: tm.id, name: 'Conciliador' }, expiresAt: PRAZO_LONGE.toISOString() });
    expect(res.body.data.find((p: { id: string }) => p.id === doChat.id)).toMatchObject({ teammate: null, expiresAt: null });
  });

  it('GET com status inválido → 400', async () => {
    const { dono } = await cenario();
    const res = await request(app).get('/api/proposals?status=QUALQUER').set(authHeader({ id: dono.id, username: dono.username }));
    expect(res.status).toBe(400);
  });

  it('confirmar a do teammate cria a linha; a 2ª leitura mostra EXECUTED e a linha existe; 2º clique → 409', async () => {
    const { dono, tabela, doTeammate } = await cenario();
    const ok = await request(app).post(`/api/proposals/${doTeammate.id}/confirm`).set(authHeader({ id: dono.id, username: dono.username }));
    expect(ok.status).toBe(200);
    expect(ok.body.data.status).toBe('EXECUTED');

    const executed = await request(app).get('/api/proposals?status=EXECUTED').set(authHeader({ id: dono.id, username: dono.username }));
    expect(executed.body.data.map((p: { id: string }) => p.id)).toEqual([doTeammate.id]);
    const linhas = await prisma.dynamicTableData.findMany({ where: { dynamicTableId: tabela.id } });
    expect(linhas.map((l) => (l.data as { title: string }).title)).toEqual(['do teammate']);

    const de_novo = await request(app).post(`/api/proposals/${doTeammate.id}/confirm`).set(authHeader({ id: dono.id, username: dono.username }));
    expect(de_novo.status).toBe(409);
    expect(de_novo.body.code).toBe('PROPOSTA_NAO_PENDENTE');
    expect(await prisma.dynamicTableData.count({ where: { dynamicTableId: tabela.id } })).toBe(1);
  });

  it('dois cliques ao mesmo tempo criam uma linha só', async () => {
    const { dono, tabela, doTeammate } = await cenario();
    const clique = () => request(app).post(`/api/proposals/${doTeammate.id}/confirm`).set(authHeader({ id: dono.id, username: dono.username }));
    const status = (await Promise.all([clique(), clique()])).map((r) => r.status).sort();
    expect(status).toEqual([200, 409]);
    expect(await prisma.dynamicTableData.count({ where: { dynamicTableId: tabela.id } })).toBe(1);
  });

  it('serviço dono recusa (campo obrigatório vazio) → 400, segue PENDING e nenhuma linha nasce', async () => {
    const { dono, tabela, doChat } = await cenario();
    await prisma.actionProposal.update({ where: { id: doChat.id }, data: { data: {} } });
    const res = await request(app).post(`/api/proposals/${doChat.id}/confirm`).set(authHeader({ id: dono.id, username: dono.username }));
    expect(res.status).toBe(400);
    expect((await prisma.actionProposal.findUniqueOrThrow({ where: { id: doChat.id } })).status).toBe('PENDING');
    expect(await prisma.dynamicTableData.count({ where: { dynamicTableId: tabela.id } })).toBe(0);
  });

  it('rejeitar a do chat grava REJECTED e não cria linha', async () => {
    const { dono, tabela, doChat } = await cenario();
    const res = await request(app).post(`/api/proposals/${doChat.id}/reject`).set(authHeader({ id: dono.id, username: dono.username }));
    expect(res.status).toBe(200);
    const rejected = await request(app).get('/api/proposals?status=REJECTED').set(authHeader({ id: dono.id, username: dono.username }));
    expect(rejected.body.data.map((p: { id: string }) => p.id)).toEqual([doChat.id]);
    expect(await prisma.dynamicTableData.count({ where: { dynamicTableId: tabela.id } })).toBe(0);
  });

  it('proposta de outro dono → 404 em confirmar e rejeitar; segue PENDING', async () => {
    const { dono, alheia } = await cenario();
    expect((await request(app).post(`/api/proposals/${alheia.id}/confirm`).set(authHeader({ id: dono.id, username: dono.username }))).status).toBe(404);
    expect((await request(app).post(`/api/proposals/${alheia.id}/reject`).set(authHeader({ id: dono.id, username: dono.username }))).status).toBe(404);
    expect((await prisma.actionProposal.findUniqueOrThrow({ where: { id: alheia.id } })).status).toBe('PENDING');
  });

  it('vencida (expiresAt no passado, ainda PENDING) → 409 PROPOSTA_EXPIRADA e a 2ª leitura mostra EXPIRED', async () => {
    const { dono, doTeammate } = await cenario();
    await prisma.actionProposal.update({ where: { id: doTeammate.id }, data: { expiresAt: new Date('2026-11-07T12:00:00.000Z') } });
    const res = await request(app).post(`/api/proposals/${doTeammate.id}/confirm`).set(authHeader({ id: dono.id, username: dono.username }));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PROPOSTA_EXPIRADA');
    const expired = await request(app).get('/api/proposals?status=EXPIRED').set(authHeader({ id: dono.id, username: dono.username }));
    expect(expired.body.data.map((p: { id: string }) => p.id)).toEqual([doTeammate.id]);
  });
});

describe('faxina do chat no repositório real (L-PR7-3)', () => {
  it('deleteOldProposals apaga só a velha sem expiresAt', async () => {
    const { doChat, doTeammate } = await cenario();
    await prisma.actionProposal.updateMany({ where: { id: { in: [doChat.id, doTeammate.id] } }, data: { createdAt: new Date('2020-01-01T00:00:00.000Z') } });
    await new ActionProposalRepository().deleteOldProposals(24);
    expect(await prisma.actionProposal.findUnique({ where: { id: doChat.id } })).toBeNull();
    expect(await prisma.actionProposal.findUnique({ where: { id: doTeammate.id } })).not.toBeNull();
  });
});

describe('POST /api/chat com confirmedProposalId (dono, 16/12/2026): só PENDING, no prazo, uma vez', () => {
  type Dono = { id: string; username: string };
  const peloChat = async (dono: Dono, id: string): Promise<string> =>
    (await request(app).post('/api/chat').set(authHeader(dono)).send({ confirmedProposalId: id })).body.data.answer;
  const pelaCaixa = (dono: Dono, id: string, acao = 'confirm') => request(app).post(`/api/proposals/${id}/${acao}`).set(authHeader(dono));
  const linhas = (dynamicTableId: string) => prisma.dynamicTableData.count({ where: { dynamicTableId } });
  const statusDe = async (id: string) => (await prisma.actionProposal.findUniqueOrThrow({ where: { id } })).status;

  it('proposta normal do chat grava uma linha e fica EXECUTED; repetir não grava', async () => {
    const { dono, tabela, doChat } = await cenario();
    expect(await peloChat(dono, doChat.id)).toContain('Pronto!');
    expect(await peloChat(dono, doChat.id)).toContain('já foi decidida');
    expect([await linhas(tabela.id), await statusDe(doChat.id)]).toEqual([1, 'EXECUTED']);
  });

  it.each([['confirm', 'EXECUTED', 1], ['reject', 'REJECTED', 0]])('depois de %s na caixa o chat recusa e o registro fica', async (acao, status, n) => {
    const { dono, tabela, doTeammate } = await cenario();
    expect((await pelaCaixa(dono, doTeammate.id, acao)).status).toBe(200);
    expect(await peloChat(dono, doTeammate.id)).toContain('já foi decidida');
    expect([await linhas(tabela.id), await statusDe(doTeammate.id)]).toEqual([n, status]);
  });

  it.each(['EXPIRED', 'PENDING'])('vencida (%s, prazo passado) → o chat recusa, sem linha, e fica EXPIRED', async (status) => {
    const { dono, tabela, doTeammate } = await cenario();
    await prisma.actionProposal.update({ where: { id: doTeammate.id }, data: { status, expiresAt: CRIADA } });
    expect(await peloChat(dono, doTeammate.id)).toContain('expirou');
    expect([await linhas(tabela.id), await statusDe(doTeammate.id)]).toEqual([0, 'EXPIRED']);
  });

  it.each(['chat', 'caixa'])('chat x %s ao mesmo tempo: uma linha só', async (rival) => {
    const { dono, tabela, doTeammate } = await cenario();
    const outroClique = async () => (rival === 'chat' ? peloChat(dono, doTeammate.id) : (await pelaCaixa(dono, doTeammate.id)).status === 200 && 'Pronto!');
    const venceram = (await Promise.all([peloChat(dono, doTeammate.id), outroClique()])).filter((r) => r && r.includes('Pronto!'));
    expect([venceram.length, await linhas(tabela.id), await statusDe(doTeammate.id)]).toEqual([1, 1, 'EXECUTED']);
  });

  it('falha depois de gravar a linha desfaz tudo (PENDING, 0 linhas); tentar de novo grava uma', async () => {
    const { dono, tabela, doChat } = await cenario();
    const real = DynamicTableService.prototype.createTableData;
    jest.spyOn(DynamicTableService.prototype, 'createTableData').mockImplementationOnce(async function (this: DynamicTableService, ...a) {
      await real.apply(this, a);
      throw new Error('queda no meio');
    });
    expect(await peloChat(dono, doChat.id)).toContain('queda no meio');
    expect([await linhas(tabela.id), await statusDe(doChat.id)]).toEqual([0, 'PENDING']);
    expect(await peloChat(dono, doChat.id)).toContain('Pronto!');
    expect(await linhas(tabela.id)).toBe(1);
  });

  it('UPDATE: falha depois de gravar desfaz dado e reserva; tentar de novo grava (L-20261217-012056-2cde)', async () => {
    const { dono, tabela, doChat } = await cenario();
    const linha = await prisma.dynamicTableData.create({ data: { dynamicTableId: tabela.id, data: { title: 'antes' } } });
    await prisma.actionProposal.update({ where: { id: doChat.id }, data: { action: 'UPDATE', data: { id: linha.id, title: 'depois' } } });
    const titulo = async () => ((await prisma.dynamicTableData.findUniqueOrThrow({ where: { id: linha.id } })).data as { title: string }).title;
    const real = DynamicTableService.prototype.updateTableData;
    let gravou = false;
    jest.spyOn(DynamicTableService.prototype, 'updateTableData').mockImplementationOnce(async function (this: DynamicTableService, ...a) {
      await real.apply(this, a);
      gravou = true;
      throw new Error('queda no meio');
    });
    expect(await peloChat(dono, doChat.id)).toContain('queda no meio');
    expect([gravou, await titulo(), await statusDe(doChat.id)]).toEqual([true, 'antes', 'PENDING']);
    expect(await peloChat(dono, doChat.id)).toContain('Pronto!');
    expect([await titulo(), await statusDe(doChat.id)]).toEqual(['depois', 'EXECUTED']);
  });

  it('transition no repositório real só troca a partir do status pedido (L-20261217-002430-d664)', async () => {
    const { doChat } = await cenario();
    const repo = new ActionProposalRepository();
    expect([await repo.transition(doChat.id, 'PENDING', 'REJECTED'), await repo.transition(doChat.id, 'PENDING', 'EXECUTED')]).toEqual([true, false]);
    expect(await statusDe(doChat.id)).toBe('REJECTED');
  });
});

describe('ProposalExpiryScheduler no banco real (item 33)', () => {
  const statusDe = async (id: string) => (await prisma.actionProposal.findUniqueOrThrow({ where: { id } })).status;
  const linhas = (dynamicTableId: string) => prisma.dynamicTableData.count({ where: { dynamicTableId } });
  const DEPOIS_DO_PRAZO = new Date('2099-01-01T00:00:00.001Z');

  it('a passada real marca a vencida de qualquer dono; no prazo, sem prazo e já decidida ficam como estão', async () => {
    const { tabela, doChat, doTeammate, alheia } = await cenario();
    await prisma.actionProposal.update({ where: { id: alheia.id }, data: { expiresAt: CRIADA } });
    const decidida = (status: string) => prisma.actionProposal.create({
      data: { userId: alheia.userId, tableId: tabela.id, tableName: 'Clientes', tableLabel: 'Clientes', action: 'CREATE', data: {}, status, expiresAt: CRIADA },
    });
    const [executada, rejeitada] = [await decidida('EXECUTED'), await decidida('REJECTED')];
    const job = new ProposalExpiryScheduler();
    expect(await job.runOnce()).toEqual({ expired: 1 });
    expect(await Promise.all([alheia, doTeammate, doChat, executada, rejeitada].map((p) => statusDe(p.id))))
      .toEqual(['EXPIRED', 'PENDING', 'PENDING', 'EXECUTED', 'REJECTED']);
    expect(await job.runOnce()).toEqual({ expired: 0 });
  });

  it('expirar x confirmar ao mesmo tempo: só um vence, e só há linha se foi o confirmar', async () => {
    for (let i = 0; i < 10; i++) {
      const { dono, tabela, doTeammate } = await cenario();
      const confirmar = async () => (await request(app).post(`/api/proposals/${doTeammate.id}/confirm`).set(authHeader({ id: dono.id, username: dono.username }))).status;
      const expirar = () => new ActionProposalRepository().expireDue(DEPOIS_DO_PRAZO);
      const [http, expiradas] = await Promise.all([confirmar(), expirar()]);
      const visto = [http, expiradas, await statusDe(doTeammate.id), await linhas(tabela.id)];
      expect([[200, 0, 'EXECUTED', 1], [409, 1, 'EXPIRED', 0]]).toContainEqual(visto);
      await resetDb();
    }
  });

  it('o job vence depois que o chat leu a proposta e antes da reserva: o chat recusa e nada é gravado', async () => {
    const { dono, tabela, doTeammate } = await cenario();
    const real = ActionProposalRepository.prototype.runTransaction;
    jest.spyOn(ActionProposalRepository.prototype, 'runTransaction').mockImplementationOnce(async function (this: ActionProposalRepository, fn) {
      expect(await this.expireDue(DEPOIS_DO_PRAZO)).toBe(1);
      return real.call(this, fn) as never;
    });
    const res = await request(app).post('/api/chat').set(authHeader({ id: dono.id, username: dono.username })).send({ confirmedProposalId: doTeammate.id });
    expect(res.body.data.answer).toContain('já foi decidida');
    expect([await statusDe(doTeammate.id), await linhas(tabela.id)]).toEqual(['EXPIRED', 0]);
  });
});
