/**
 * BE-INCR-RAG-DOCUMENTOS RAG-PR-C (itens 19–22) pela pilha real: rotas, factory, SQLite e vec0. Só os SDKs `openai` e
 * `@google/genai` são falsos — nenhuma chamada a provedor; as chaves são de mentira.
 */
const mockCalls: { sdk: 'openai' | 'gemini'; apiKey: string; texts: string[] }[] = [];
const mockRefused = new Set<string>();
// Roda no meio do próximo request ao provedor (uma vez; quem quiser repetir se arma de novo).
let mockDuring: (() => unknown) | null = null;
const mockRunDuring = async () => {
  const hook = mockDuring;
  mockDuring = null;
  await hook?.();
};
// Vetor determinístico: texto com "alvo" aponta para o eixo 0; o resto fica mais longe.
const mockVector = (text: string) => Array.from({ length: 768 }, (_v, i) => (i === 0 ? 1 : i === 1 && !text.includes('alvo') ? 1 : 0));

// Geração de contexto (item 26): o resumo sai de um provedor de mentira; nenhum teste chama provedor real.
const mockComplete = async () => ({
  message: { content: JSON.stringify({ summary: 'resumo', documentType: null, entities: [] }) },
  usage: { model: 'fake', promptTokens: 1, completionTokens: 1 },
});
jest.mock('@/lib/llm/OpenAiLlmProvider', () => ({
  ...jest.requireActual('@/lib/llm/OpenAiLlmProvider'),
  OpenAiLlmProvider: jest.fn(() => ({ complete: mockComplete })),
}));
jest.mock('@/lib/llm/GeminiLlmProvider', () => ({
  ...jest.requireActual('@/lib/llm/GeminiLlmProvider'),
  GeminiLlmProvider: jest.fn(() => ({ complete: mockComplete })),
}));
jest.mock('@/lib/llm/AnthropicLlmProvider', () => ({
  ...jest.requireActual('@/lib/llm/AnthropicLlmProvider'),
  AnthropicLlmProvider: jest.fn(() => ({ complete: mockComplete })),
}));
jest.mock('openai', () => {
  class OpenAI {
    constructor(private readonly o: { apiKey: string }) {}
    embeddings = {
      create: async ({ input }: { input: string[] | string }) => {
        const texts = Array.isArray(input) ? input : [input];
        mockCalls.push({ sdk: 'openai', apiKey: this.o.apiKey, texts });
        await mockRunDuring();
        if (texts.includes('cai aqui')) throw Object.assign(new Error('upstream'), { status: 500 });
        // O provedor real repete um pedaço da chave na mensagem do 401.
        if (mockRefused.has(this.o.apiKey)) {
          throw Object.assign(new Error(`Incorrect API key provided: ${this.o.apiKey}`), { status: 401 });
        }
        return { data: texts.map((t, index) => ({ index, embedding: mockVector(t) })), usage: { prompt_tokens: 10 * texts.length } };
      },
    };
  }
  return { __esModule: true, default: OpenAI, OpenAI };
});

jest.mock('@google/genai', () => {
  class ApiError extends Error {
    status = 500;
  }
  class GoogleGenAI {
    constructor(private readonly o: { apiKey: string }) {}
    models = {
      embedContent: async ({ contents }: { contents: string[] }) => {
        mockCalls.push({ sdk: 'gemini', apiKey: this.o.apiKey, texts: contents });
        await mockRunDuring();
        if (mockRefused.has(this.o.apiKey)) {
          throw Object.assign(new Error(`API key not valid: ${this.o.apiKey}`), { status: 400 });
        }
        if (contents.includes('cai aqui')) throw Object.assign(new Error('upstream'), { status: 500 });
        return {
          embeddings: contents.map((t) => ({ values: mockVector(t) })),
          usageMetadata: { promptTokenCount: 7 * contents.length },
        };
      },
    };
  }
  return { GoogleGenAI, ApiError };
});

import request from 'supertest';
import { randomBytes } from 'node:crypto';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { logger } from '@/lib/logger';
import { makeApp, pushTestSchema, authHeader, resetDb, disconnectDb, seedUser, seedDocument } from '@test/helpers';
import { InMemoryTurnQueue } from '@/features/teammates/adapters/InMemoryTurnQueue';
import { setTurnQueue } from '@/features/teammates/adapters/turnQueueRegistry';
import { ChunkReindexService } from '../services/ChunkReindexService';
import { LlmBudgetService } from '@/features/teammates/services/LlmBudgetService';
import { TeammateUsageRepository } from '@/features/teammates/repositories/TeammateUsageRepository';
import { DocumentProcessingPipeline } from '../services/DocumentProcessingPipeline';
import { DocumentProcessingService } from '../services/DocumentProcessingService';
import { UserRepository } from '@/features/users/repositories/UserRepository';
import type { IDocument } from '../models/Document.model';
import { InMemoryDocumentQueue } from '../adapters/InMemoryDocumentQueue';
import { setDocumentQueue } from '../adapters/documentQueueRegistry';
import { DocumentProcessingWorker } from '@/jobs/DocumentProcessingWorker';

const app = makeApp();
setTurnQueue(new InMemoryTurnQueue());
// RAG-PR-D item 28: a reindexação passa pela fila de documentos; o worker real consome.
const documentQueue = new InMemoryDocumentQueue({ backoffMs: 0 });
setDocumentQueue(documentQueue);
new DocumentProcessingWorker({ queue: documentQueue, alert: () => {} }).start();

const OPENAI_KEY = 'sk-openai-USUARIO-SEGREDO-1111';
const GEMINI_KEY = 'AIza-gemini-USUARIO-SEGREDO-2222';
const INSTANCE_KEY = 'sk-instancia-DA-CASA-3333';
const INSTANCE_STAMP = 'openai:text-embedding-3-small@768';
const GEMINI_STAMP = 'gemini:gemini-embedding-001@768';

type User = { id: string; username: string };
let dono: User;
let outro: User;
const logged: unknown[] = [];

const reindexDone = async () => {
  await getFactory().getDocumentReindexService().idle();
  await documentQueue.drain();
};
const reindexAll = (userId: string) =>
  new ChunkReindexService(
    getFactory().getChunkRepository(),
    getFactory().getChunkVectorRepository(),
    getFactory().getUserEmbedder(),
    undefined,
    getFactory().getDocumentRepository(),
  ).reindex({ userId });

async function addKey(user: User, provider: string, apiKey: string, monthlyTokenBudget?: number) {
  const res = await request(app).post('/api/teammates/credentials').set(authHeader(user)).send({ provider, apiKey, monthlyTokenBudget });
  expect(res.status).toBe(201);
  await reindexDone();
  return res.body.data.id as string;
}

/** Documento com um trecho, indexado pelo mesmo caminho do reindex. */
async function indexedDoc(user: User, text: string, fileName: string) {
  const doc = await seedDocument({ userId: user.id, fileName });
  await getFactory().getChunkRepository().create({ documentId: doc.id, index: 0, text });
  await reindexAll(user.id);
  return doc.id;
}

const search = (user: User, query = 'alvo') => request(app).post('/api/documents/search').set(authHeader(user)).send({ query });
const stamps = async (documentId: string) =>
  (await prisma.chunk.findMany({ where: { documentId }, select: { embeddingModel: true } })).map((c) => c.embeddingModel);
const statusOf = async (id: string) => (await prisma.document.findUniqueOrThrow({ where: { id } })).status;
const usageRows = (userId: string) => prisma.documentAiUsage.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
const embedder = () => getFactory().getUserEmbedder();
const pipeline = () =>
  new DocumentProcessingPipeline(
    getFactory().getChunkRepository(),
    getFactory().getChunkVectorRepository(),
    new DocumentProcessingService(),
    getFactory().getDocumentRepository(),
    new UserRepository(),
    embedder(),
  );
const docRow = (id: string) => prisma.document.findUniqueOrThrow({ where: { id } });
/** Documento novo pela pipeline real. */
async function processed(user: User, text: string) {
  const doc = await seedDocument({ userId: user.id, status: 'PENDING' });
  await pipeline().processDocument((await getFactory().getDocumentRepository().findById(doc.id)) as IDocument, text);
  await reindexDone();
  return doc.id;
}
const removeKey = async (user: User, id: string) => {
  expect((await request(app).delete(`/api/teammates/credentials/${id}`).set(authHeader(user))).status).toBe(200);
  await reindexDone();
};
const choose = async (user: User, provider: string) => {
  expect((await request(app).put('/api/documents/embedding-provider').set(authHeader(user)).send({ provider })).status).toBe(200);
  await reindexDone();
};

beforeAll(() => {
  pushTestSchema();
}, 120000);

beforeEach(async () => {
  process.env.LLM_CREDENTIAL_KEYS = `1:${randomBytes(32).toString('base64')}`;
  process.env.LLM_CREDENTIAL_KEY_ACTIVE = '1';
  process.env.OPENAI_API_KEY = INSTANCE_KEY;
  await resetDb();
  dono = await seedUser({ username: 'rag-c-dono' });
  outro = await seedUser({ username: 'rag-c-outro' });
  mockCalls.length = 0;
  mockRefused.clear();
  mockDuring = null;
  logged.length = 0;
  for (const level of ['error', 'warn', 'info', 'debug'] as const) {
    jest.spyOn(logger, level).mockImplementation(((...args: unknown[]) => {
      logged.push(args.map((a) => (a instanceof Error ? `${a.message} ${a.stack}` : a)));
      return logger;
    }) as never);
  }
});

afterEach(async () => {
  await reindexDone();
  jest.restoreAllMocks();
});

afterAll(async () => {
  delete process.env.LLM_CREDENTIAL_KEYS;
  delete process.env.LLM_CREDENTIAL_KEY_ACTIVE;
  delete process.env.OPENAI_API_KEY;
  await disconnectDb();
});

describe('resolução da chave (item 20)', () => {
  it('nenhuma chave → instância; o uso é gravado sem credencial e fora do orçamento', async () => {
    const docId = await indexedDoc(dono, 'alvo do dono', 'a.pdf');
    expect(await stamps(docId)).toEqual([INSTANCE_STAMP]);
    expect((await search(dono)).body.data.stamp).toBe(INSTANCE_STAMP);
    expect(mockCalls.every((c) => c.apiKey === INSTANCE_KEY)).toBe(true);
    expect((await usageRows(dono.id)).map((r) => [r.kind, r.source, r.credentialId, r.documentId, r.promptTokens])).toEqual([
      ['EMBED_INDEX', 'INSTANCE', null, docId, 10],
      ['EMBED_QUERY', 'INSTANCE', null, null, 10],
    ]);
  });

  it('só Anthropic → instância', async () => {
    await addKey(dono, 'anthropic', 'sk-ant-usuario-4444');
    expect(await embedder().currentStamp(dono.id)).toBe(INSTANCE_STAMP);
  });

  it('sem escolha → a primeira chave; com escolha → o provedor escolhido', async () => {
    await addKey(dono, 'gemini', GEMINI_KEY);
    await addKey(dono, 'openai', OPENAI_KEY);
    expect(await embedder().currentStamp(dono.id)).toBe(GEMINI_STAMP);

    const put = await request(app).put('/api/documents/embedding-provider').set(authHeader(dono)).send({ provider: 'openai' });
    expect(put.status).toBe(200);
    expect(await embedder().currentStamp(dono.id)).toBe(INSTANCE_STAMP);
    await embedder().embed(dono.id, ['x'], { kind: 'EMBED_QUERY', documentId: null });
    expect(mockCalls.at(-1)?.apiKey).toBe(OPENAI_KEY);
  });

  it('usuário sem chave e instância sem chave → 503 nomeado, provedor não chamado', async () => {
    delete process.env.OPENAI_API_KEY;
    const res = await search(dono);
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('EMBEDDING_SEM_CREDENCIAL');
    expect(mockCalls).toHaveLength(0);
  });
});

describe('troca de chave com documentos já indexados (item 21)', () => {
  it('cadastrar a primeira chave Gemini reindexa os trechos do usuário; apagar volta para a instância', async () => {
    const docId = await indexedDoc(dono, 'alvo do dono', 'a.pdf');
    const alheio = await indexedDoc(outro, 'alvo do outro', 'b.pdf');
    mockCalls.length = 0;

    const id = await addKey(dono, 'gemini', GEMINI_KEY);
    expect(await stamps(docId)).toEqual([GEMINI_STAMP]);
    expect(await stamps(alheio)).toEqual([INSTANCE_STAMP]);
    expect(mockCalls).toEqual([{ sdk: 'gemini', apiKey: GEMINI_KEY, texts: ['alvo do dono'] }]);
    expect((await search(dono)).body.data.hits.map((h: { documentId: string }) => h.documentId)).toEqual([docId]);

    expect((await request(app).delete(`/api/teammates/credentials/${id}`).set(authHeader(dono))).status).toBe(200);
    await reindexDone();
    expect(await stamps(docId)).toEqual([INSTANCE_STAMP]);
  });

  it('a escolha é de quem pede: a do outro usuário não muda, e sem Bearer → 401', async () => {
    await request(app).put('/api/documents/embedding-provider').set(authHeader(dono)).send({ provider: 'gemini' });
    expect((await request(app).get('/api/documents/embedding-provider').set(authHeader(dono))).body.data).toEqual({ provider: 'gemini' });
    expect((await request(app).get('/api/documents/embedding-provider').set(authHeader(outro))).body.data).toEqual({ provider: null });
    expect((await request(app).get('/api/documents/embedding-provider')).status).toBe(401);
    const bad = await request(app).put('/api/documents/embedding-provider').set(authHeader(dono)).send({ provider: 'anthropic' });
    expect(bad.status).toBe(400);
  });
});

describe('isolamento entre contas', () => {
  it('a chave de uma conta não serve à outra, e o vizinho mais próximo alheio não aparece', async () => {
    await addKey(dono, 'openai', OPENAI_KEY);
    await indexedDoc(dono, 'texto distante do dono', 'meu.pdf');
    await indexedDoc(outro, 'alvo exato do outro', 'alheio.pdf');
    mockCalls.length = 0;

    const res = await search(dono);
    expect(res.body.data.hits.map((h: { fileName: string }) => h.fileName)).toEqual(['meu.pdf']);
    await search(outro);
    expect(mockCalls.map((c) => c.apiKey)).toEqual([OPENAI_KEY, INSTANCE_KEY]);
    expect((await usageRows(outro.id)).every((r) => r.source === 'INSTANCE' && r.credentialId === null)).toBe(true);
  });
});

describe('chave recusada pelo provedor', () => {
  it.each([
    ['openai', OPENAI_KEY],
    ['gemini', GEMINI_KEY],
  ])('%s: erro nomeado, sem cair na instância e sem a chave em resposta ou log', async (provider, key) => {
    const docId = await indexedDoc(dono, 'alvo do dono', 'a.pdf');
    mockRefused.add(key);
    mockCalls.length = 0;
    await addKey(dono, provider, key);

    const res = await search(dono);
    expect(res.status).toBe(502);
    expect(res.body.code).toBe('EMBEDDING_CHAVE_RECUSADA');
    expect(JSON.stringify(res.body)).not.toContain(key);
    expect(JSON.stringify(logged)).not.toContain(key);
    expect(mockCalls.some((c) => c.apiKey === INSTANCE_KEY)).toBe(false);
    // O índice anterior continua gravado; nada recebeu o carimbo novo.
    expect((await usageRows(dono.id)).filter((r) => r.source === 'USER')).toHaveLength(0);
    if (provider === 'gemini') expect(await stamps(docId)).toEqual([INSTANCE_STAMP]);

    const tool = await getFactory()
      .getLuminarisAgentService()
      .handleToolCall({ id: dono.id, userId: dono.id, role: 'USER' } as never, 'search_documents', { query: 'alvo' });
    expect(tool).toMatchObject({ error: 'EMBEDDING_CHAVE_RECUSADA' });
    expect(JSON.stringify(tool)).not.toContain(key);
  });
});

describe('orçamento (item 22)', () => {
  it('estourado → provedor não chamado, documento AWAITING_BUDGET, busca 409; teto aumentado → volta a indexar', async () => {
    const credentialId = await addKey(dono, 'openai', OPENAI_KEY, 10);
    await embedder().embed(dono.id, ['gasta o teto'], { kind: 'EMBED_QUERY', documentId: null });
    mockCalls.length = 0;

    const doc = await seedDocument({ userId: dono.id, status: 'PENDING' });
    await pipeline().processDocument((await getFactory().getDocumentRepository().findById(doc.id)) as IDocument, 'alvo do dono');
    expect(await statusOf(doc.id)).toBe('AWAITING_BUDGET');
    expect(await stamps(doc.id)).toEqual([null]);

    const res = await search(dono);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('RAG_ORCAMENTO_ESGOTADO');
    expect(await reindexAll(dono.id)).toMatchObject({ reindexed: 0, awaitingBudget: 1, failed: 0 });
    expect(mockCalls).toHaveLength(0);

    await prisma.llmCredential.update({ where: { id: credentialId }, data: { monthlyTokenBudget: 1000 } });
    expect(await reindexAll(dono.id)).toMatchObject({ reindexed: 1, awaitingBudget: 0 });
    expect(await statusOf(doc.id)).toBe('COMPLETED');
    expect((await usageRows(dono.id)).map((r) => [r.kind, r.source, r.credentialId, r.documentId])).toEqual([
      ['EMBED_QUERY', 'USER', credentialId, null],
      ['EMBED_INDEX', 'USER', credentialId, doc.id],
    ]);
  });

  it.each([
    ['openai', OPENAI_KEY, 1000],
    ['gemini', GEMINI_KEY, 700],
  ])('%s: o lote 2 falha → a linha do lote 1 fica e entra na soma do mês', async (provider, key, tokens) => {
    const credentialId = await addKey(dono, provider, key, 100_000);
    const texts = [...Array.from({ length: 100 }, (_v, i) => `trecho ${i}`), 'cai aqui'];
    await expect(embedder().embed(dono.id, texts, { kind: 'EMBED_INDEX', documentId: null })).rejects.toMatchObject({
      errorCode: 'EMBEDDING_PROVEDOR_INDISPONIVEL',
    });
    expect(mockCalls.map((c) => c.texts.length)).toEqual([100, 1]);
    expect((await usageRows(dono.id)).map((r) => [r.source, r.credentialId, r.promptTokens])).toEqual([['USER', credentialId, tokens]]);
    expect(await new LlmBudgetService(new TeammateUsageRepository()).usedThisMonth(credentialId)).toBe(tokens);
  });

  it('documento pronto com índice de outro modelo e sem orçamento fica esperando, sem chamar o provedor', async () => {
    const docId = await indexedDoc(dono, 'alvo do dono', 'a.pdf');
    // Chave Gemini com teto já gasto: o documento continua com o carimbo da instância.
    await prisma.chunk.updateMany({ where: { documentId: docId }, data: { embeddingModel: 'gemini:outro@768' } });
    mockRefused.add(GEMINI_KEY);
    const credentialId = await addKey(dono, 'gemini', GEMINI_KEY, 1);
    await prisma.documentAiUsage.create({
      data: { userId: dono.id, kind: 'EMBED_QUERY', source: 'USER', credentialId, model: 'm', promptTokens: 5 },
    });
    mockCalls.length = 0;
    await prisma.document.update({ where: { id: docId }, data: { status: 'COMPLETED' } });
    await reindexAll(dono.id);
    expect(await statusOf(docId)).toBe('AWAITING_BUDGET');
    expect(mockCalls).toHaveLength(0);
  });
});

describe('teto por lote (item 22)', () => {
  // ~46 mil palavras: mais de 100 trechos, dois lotes.
  const grande = 'alvo '.repeat(46_000);

  it.each([
    ['openai', OPENAI_KEY, 1000],
    ['gemini', GEMINI_KEY, 700],
  ])('%s: o teto acaba no 1º lote → o 2º não é chamado, sem índice parcial, AWAITING_BUDGET', async (provider, key, tokens) => {
    const credentialId = await addKey(dono, provider, key, 500);
    mockCalls.length = 0;
    const docId = await processed(dono, grande);

    expect(mockCalls.map((c) => c.texts.length)).toEqual([100]);
    expect((await docRow(docId)).status).toBe('AWAITING_BUDGET');
    const ids = (await prisma.chunk.findMany({ where: { documentId: docId }, select: { id: true } })).map((c) => c.id);
    expect(ids.length).toBeGreaterThan(100);
    expect(new Set(await stamps(docId))).toEqual(new Set([null]));
    const stamp = await embedder().currentStamp(dono.id);
    expect((await getFactory().getChunkVectorRepository().findPresentChunkIds(ids.slice(0, 100), stamp)).size).toBe(0);
    expect((await usageRows(dono.id)).map((r) => [r.credentialId, r.documentId, r.promptTokens])).toEqual([[credentialId, docId, tokens]]);
  });
});

describe('troca de chave durante a indexação (item 21)', () => {
  const found = async (user: User) => (await search(user)).body.data.hits.map((h: { documentId: string }) => h.documentId);

  it('chave cadastrada no meio → o documento termina com o carimbo novo e aparece na busca', async () => {
    mockDuring = () => addKey(dono, 'gemini', GEMINI_KEY);
    const docId = await processed(dono, 'alvo do dono');
    expect((await docRow(docId)).status).toBe('COMPLETED');
    expect(await stamps(docId)).toEqual([GEMINI_STAMP]);
    expect(await found(dono)).toEqual([docId]);
  });

  it('chave apagada no meio → volta ao carimbo da instância e aparece na busca', async () => {
    const id = await addKey(dono, 'gemini', GEMINI_KEY);
    mockDuring = () => removeKey(dono, id);
    const docId = await processed(dono, 'alvo do dono');
    expect((await docRow(docId)).status).toBe('COMPLETED');
    expect(await stamps(docId)).toEqual([INSTANCE_STAMP]);
    expect(await found(dono)).toEqual([docId]);
  });

  it('chave recusada trocada no meio → não fica em ERROR: refaz com a chave nova', async () => {
    mockRefused.add(OPENAI_KEY);
    const id = await addKey(dono, 'openai', OPENAI_KEY);
    mockDuring = async () => {
      await removeKey(dono, id);
      await addKey(dono, 'gemini', GEMINI_KEY);
    };
    const docId = await processed(dono, 'alvo do dono');
    expect((await docRow(docId)).status).toBe('COMPLETED');
    expect(await stamps(docId)).toEqual([GEMINI_STAMP]);
  });

  it('chave recusada trocada por outra do mesmo provedor no meio → COMPLETED com a nova', async () => {
    const nova = 'sk-openai-NOVA-SEGREDO-5555';
    mockRefused.add(OPENAI_KEY);
    const id = await addKey(dono, 'openai', OPENAI_KEY);
    mockDuring = async () => {
      await removeKey(dono, id);
      await addKey(dono, 'openai', nova);
    };
    mockCalls.length = 0;
    const docId = await processed(dono, 'alvo do dono');
    expect((await docRow(docId)).status).toBe('COMPLETED');
    expect(mockCalls.at(-1)?.apiKey).toBe(nova);
  });

  it('um trecho não foi gravado e a chave foi recusada → segue ERROR depois da troca de chave', async () => {
    mockRefused.add(OPENAI_KEY);
    const id = await addKey(dono, 'openai', OPENAI_KEY);
    jest.spyOn(getFactory().getChunkRepository(), 'create').mockRejectedValueOnce(new Error('disco'));
    const docId = await processed(dono, Array.from({ length: 1200 }, (_v, i) => `alvo${i}`).join(' '));
    expect((await docRow(docId)).status).toBe('ERROR');

    await removeKey(dono, id);
    await addKey(dono, 'gemini', GEMINI_KEY);
    expect((await docRow(docId)).status).toBe('ERROR');
  });

  it('a chave muda em toda tentativa → para na 3ª, com erro nomeado', async () => {
    await addKey(dono, 'gemini', GEMINI_KEY);
    await addKey(dono, 'openai', OPENAI_KEY);
    let next = 'openai';
    // Direto no banco: sem disparar a reindexação, que também chamaria o provedor.
    const flip = async () => {
      await prisma.user.update({ where: { id: dono.id }, data: { embeddingProvider: next } });
      next = next === 'openai' ? 'gemini' : 'openai';
      mockDuring = flip;
    };
    mockDuring = flip;
    mockCalls.length = 0;
    const docId = await processed(dono, 'alvo do dono');
    expect(mockCalls).toHaveLength(3);
    expect(await docRow(docId)).toMatchObject({ status: 'ERROR', processingError: expect.stringContaining('mudou durante') });
  });
});

describe('documento em ERROR depois da reindexação', () => {
  it('falhou por chave recusada → volta a COMPLETED quando a chave nova reindexa', async () => {
    mockRefused.add(OPENAI_KEY);
    const id = await addKey(dono, 'openai', OPENAI_KEY);
    const docId = await processed(dono, 'alvo do dono');
    expect((await docRow(docId)).status).toBe('ERROR');

    await removeKey(dono, id);
    await addKey(dono, 'gemini', GEMINI_KEY);
    expect(await docRow(docId)).toMatchObject({ status: 'COMPLETED', processingError: null });
  });

  it('ERROR por outro motivo continua ERROR', async () => {
    const docId = await indexedDoc(dono, 'alvo do dono', 'a.pdf');
    await prisma.document.update({ where: { id: docId }, data: { status: 'ERROR', processingError: 'Document processing failed.' } });
    await reindexAll(dono.id);
    expect((await docRow(docId)).status).toBe('ERROR');
  });
});

describe('troca da escolha (item 21)', () => {
  it('mudar o provedor escolhido reindexa os trechos com a chave escolhida', async () => {
    await addKey(dono, 'gemini', GEMINI_KEY);
    await addKey(dono, 'openai', OPENAI_KEY);
    const docId = await indexedDoc(dono, 'alvo do dono', 'a.pdf');
    expect(await stamps(docId)).toEqual([GEMINI_STAMP]);
    mockCalls.length = 0;

    await choose(dono, 'openai');
    expect(await stamps(docId)).toEqual([INSTANCE_STAMP]);
    expect(mockCalls.map((c) => c.apiKey)).toEqual([OPENAI_KEY]);
  });
});
