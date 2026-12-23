/**
 * BE-INCR-TEAMMATES PR-4, item 23 e aceite 9 — um caso por limite, com os repositórios reais. `DocumentAiUsage` é do
 * RAG-DOCUMENTOS e ainda não está no schema: o teste cria a tabela com as colunas do BRIEF dele e a remove no fim.
 */
import request from 'supertest';
import prisma from '@/lib/prisma';
import { makeApp, pushTestSchema, authHeader, resetDb } from '@test/helpers';
import { ActionProposalRepository } from '@/features/chat/repositories/ActionProposalRepository';
import { InMemoryTurnQueue } from '../adapters/InMemoryTurnQueue';
import { setTurnQueue } from '../adapters/turnQueueRegistry';
import { AgentTurnRepository, TurnContextRepository } from '../repositories/AgentTurnRepository';
import { LlmCredentialRepository } from '../repositories/LlmCredentialRepository';
import { TeammateRepository } from '../repositories/TeammateRepository';
import { TeammateUsageRepository } from '../repositories/TeammateUsageRepository';
import { LlmBudgetService } from '../services/LlmBudgetService';
import { TeammateTurnExecutor } from '../services/TeammateTurnExecutor';
import { TeammateTurnLimits } from '../services/TeammateTurnLimits';

const app = makeApp();
setTurnQueue(new InMemoryTurnQueue());

// Dia 15 ao meio-dia de Brasília: longe das viradas de dia e de mês.
const NOW = new Date('2026-12-15T15:00:00.000Z');
const HOJE = new Date('2026-12-15T12:00:00.000Z');
const MES_PASSADO = new Date('2026-11-30T12:00:00.000Z');

const turns = new AgentTurnRepository();
const usage = new TeammateUsageRepository();
const budget = new LlmBudgetService(usage, () => NOW);
const limits = new TeammateTurnLimits(
  turns, new TeammateRepository(), new TurnContextRepository(), new LlmCredentialRepository(), usage, budget,
  new ActionProposalRepository(), { maxHops: 4, proposalTtlMs: 72 * 3600_000 }, () => NOW,
);
const runTurn = jest.fn(async () => ({ status: 'DONE' as const, answer: 'ok' }));
const executor = new TeammateTurnExecutor(turns, { runTurn }, limits, () => NOW);

describe('limites do turno (item 23)', () => {
  let dono: { id: string; username: string };

  const teammate = (name: string, extra: { dailyTurnLimit?: number; provider?: string } = {}) =>
    prisma.teammate.create({ data: { userId: dono.id, name, role: 'r', playbook: 'p', allowedTools: [], provider: 'anthropic', model: 'm', ...extra } });
  const turn = (teammateId: string, extra: Record<string, unknown> = {}) =>
    prisma.agentTurn.create({ data: { userId: dono.id, teammateId, trigger: 'MANUAL', createdAt: HOJE, ...extra } });
  const run = (id: string) => executor.execute(id, { finalAttempt: true });
  const pendentes = async (teammateId: string) =>
    prisma.actionProposal.findMany({ where: { teammateId, kind: 'LIMITE_ATINGIDO', status: 'PENDING' } });
  const statusDe = async (id: string) => (await prisma.teammate.findUniqueOrThrow({ where: { id } })).status;

  beforeAll(async () => {
    pushTestSchema();
    await resetDb();
    dono = await prisma.user.create({ data: { name: 'lim', username: 'lim', email: 'lim@test.local', password: 'x', role: 'USER' } });
  }, 120000);

  beforeEach(async () => {
    runTurn.mockClear();
    await prisma.agentTurn.deleteMany({});
    await prisma.actionProposal.deleteMany({});
  });

  afterAll(async () => {
    await prisma.$executeRawUnsafe('DROP TABLE IF EXISTS "DocumentAiUsage"');
    await prisma.agentTurn.deleteMany({});
    await prisma.agentChannelMessage.deleteMany({});
    await prisma.agentChannel.deleteMany({});
    await prisma.llmCredential.deleteMany({});
    await prisma.$disconnect();
  });

  it('turnos/dia: no teto o turno vai a PAUSED, nada roda, uma proposta só; confirmar pela caixa retoma', async () => {
    const t = await teammate('diario', { dailyTurnLimit: 1 });
    await turn(t.id, { status: 'DONE', attempts: 1, createdAt: MES_PASSADO }); // outro dia: não conta
    expect(await run((await turn(t.id)).id)).toBe('DONE');
    await prisma.agentTurn.updateMany({ where: { teammateId: t.id, status: 'PENDING' }, data: { status: 'DONE', attempts: 1 } });
    runTurn.mockClear();

    const barrado = await turn(t.id);
    expect(await run(barrado.id)).toBe('PAUSED');
    expect(await run((await turn(t.id)).id)).toBe('PAUSED');
    expect(runTurn).not.toHaveBeenCalled();
    expect(await prisma.agentTurn.findUniqueOrThrow({ where: { id: barrado.id } })).toMatchObject({ status: 'PAUSED', error: 'LIMITE_ATINGIDO: DAILY_TURNS' });
    expect(await statusDe(t.id)).toBe('PAUSED');
    const [proposta, ...resto] = await pendentes(t.id);
    expect(resto).toEqual([]);
    expect(proposta.payload).toEqual({ kind: 'LIMITE_ATINGIDO', limit: 'DAILY_TURNS', teammateId: t.id });
    expect(proposta.expiresAt).not.toBeNull();

    // A proposta fica na caixa (expiresAt real no futuro para a rota) e a confirmação reativa o teammate.
    await prisma.actionProposal.update({ where: { id: proposta.id }, data: { expiresAt: new Date(Date.now() + 3600_000) } });
    const res = await request(app).post(`/api/proposals/${proposta.id}/confirm`).set(authHeader(dono));
    expect(res.status).toBe(200);
    expect(await statusDe(t.id)).toBe('ACTIVE');
  });

  it('orçamento do mês: turnos + DocumentAiUsage da mesma credencial estouram; INSTANCE, outra credencial e mês passado não entram', async () => {
    const cred = await prisma.llmCredential.create({
      data: { userId: dono.id, provider: 'openai', secret: Buffer.from('x'), keyVersion: 1, last4: '0000', monthlyTokenBudget: 1000 },
    });
    const t = await teammate('mensal', { provider: 'openai' });
    await turn(t.id, { status: 'DONE', provider: 'openai', promptTokens: 500, completionTokens: 100 });
    await turn(t.id, { status: 'DONE', provider: 'openai', promptTokens: 9000, completionTokens: 0, createdAt: MES_PASSADO });
    await turn(t.id, { status: 'DONE', provider: 'anthropic', promptTokens: 9000, completionTokens: 0 });
    expect(await budget.usedThisMonth(cred.id)).toBe(600); // sem a tabela do RAG, a parcela é zero

    await prisma.$executeRawUnsafe(
      'CREATE TABLE "DocumentAiUsage" ("id" TEXT PRIMARY KEY, "userId" TEXT, "source" TEXT, "credentialId" TEXT, "promptTokens" INTEGER, "completionTokens" INTEGER, "createdAt" DATETIME)',
    );
    const doc = (id: string, source: string, credentialId: string | null, tokens: number, createdAt: number | string) =>
      prisma.$executeRaw`INSERT INTO "DocumentAiUsage" VALUES (${id}, ${dono.id}, ${source}, ${credentialId}, ${tokens}, 0, ${createdAt})`;
    await doc('d1', 'INSTANCE', null, 9000, HOJE.getTime());
    await doc('d2', 'USER', 'outra-credencial', 9000, HOJE.getTime());
    await doc('d3', 'USER', cred.id, 9000, MES_PASSADO.getTime());
    await doc('d4', 'USER', cred.id, 300, HOJE.getTime()); // como o Prisma grava
    expect(await budget.usedThisMonth(cred.id)).toBe(900);
    expect(await run((await turn(t.id)).id)).toBe('DONE');

    await prisma.agentTurn.updateMany({ where: { teammateId: t.id, status: 'PENDING' }, data: { status: 'DONE' } });
    await doc('d5', 'USER', cred.id, 100, '2026-12-15 12:00:00'); // como o default do SQLite grava
    runTurn.mockClear();
    expect(await run((await turn(t.id)).id)).toBe('PAUSED');
    expect(runTurn).not.toHaveBeenCalled();
    expect(await limits.withinBudget(dono.id, 'openai')).toBe(false);
    expect((await pendentes(t.id)).map((p) => (p.payload as { limit: string }).limit)).toEqual(['MONTHLY_TOKENS']);
  });

  it('saltos: acima do teto a thread para (inclusive para turno sem salto) até a proposta ser executada', async () => {
    const t = await teammate('saltos');
    const ch = await prisma.agentChannel.create({ data: { userId: dono.id, name: 'c' } });
    const raiz = await prisma.agentChannelMessage.create({ data: { channelId: ch.id, authorType: 'OWNER', authorId: dono.id, content: 'x' } });
    const menc = (hop: number) => turn(t.id, { trigger: 'MENTION', channelMessageId: raiz.id, hop });

    expect(await run((await menc(4)).id)).toBe('DONE');
    runTurn.mockClear();
    expect(await run((await menc(5)).id)).toBe('PAUSED');
    expect(await run((await menc(0)).id)).toBe('PAUSED');
    expect(runTurn).not.toHaveBeenCalled();
    expect(await statusDe(t.id)).toBe('ACTIVE'); // para a thread, não o teammate
    const [proposta, ...resto] = await pendentes(t.id);
    expect(resto).toEqual([]);
    expect(proposta.payload).toEqual({ kind: 'LIMITE_ATINGIDO', limit: 'HOPS', threadId: raiz.id });

    await prisma.actionProposal.update({ where: { id: proposta.id }, data: { status: 'EXECUTED' } });
    expect(await run((await menc(0)).id)).toBe('DONE');
  });
});
