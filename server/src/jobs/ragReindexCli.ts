/**
 * ragReindexCli — BE-INCR-RAG-DOCUMENTOS RAG-PR-A item 10. Refaz o embedding de todo trecho sem carimbo ou com carimbo
 * diferente do atual (troca de modelo; saída do índice externo antigo).
 *
 * Com `REDIS_URL`, só enfileira `{ documentId }` na fila de documentos (RAG-PR-D item 28): o worker do servidor refaz.
 * Sem Redis não há fila que sobreviva a este processo, então refaz aqui mesmo.
 *
 * Run:
 *   npm run rag:reindex [-- --user <id>]
 */
import prisma from '../lib/prisma';
import { getFactory } from '../lib/factory';
import { ChunkReindexService } from '../features/documents/services/ChunkReindexService';
import { getDocumentQueue } from '../features/documents/adapters/documentQueueRegistry';

function readFlag(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

async function enqueueAll(f: ReturnType<typeof getFactory>, userId: string | undefined): Promise<number> {
  const users = userId ? [userId] : await f.getChunkRepository().findOwnerIdsWithChunks();
  let documents = 0;
  try {
    for (const id of users) documents += await f.getDocumentReindexService().enqueueForUser(id);
  } finally {
    await getDocumentQueue().close();
  }
  console.log(`rag:reindex — ${documents} documento(s) de ${users.length} usuário(s) na fila; o worker do servidor reindexa.`);
  return 0;
}

/** Devolve o código de saída. Nunca chama `process.exit` (testável). */
export async function ragReindex(argv: string[], service?: Pick<ChunkReindexService, 'reindex'>): Promise<number> {
  const userId = readFlag(argv, '--user');
  if (argv.includes('--user') && !userId) {
    console.error('erro: --user exige o id do usuário.');
    return 2;
  }
  const f = getFactory();
  if (!service && process.env.REDIS_URL) return enqueueAll(f, userId);
  const svc = service ?? new ChunkReindexService(f.getChunkRepository(), f.getChunkVectorRepository(), f.getUserEmbedder(), undefined, f.getDocumentRepository());
  const { users, reindexed, awaitingBudget, failed } = await svc.reindex({ userId });
  console.log(`rag:reindex — ${reindexed} trecho(s) reindexado(s) em ${users} usuário(s); ${awaitingBudget} sem orçamento, ${failed} com falha.`);
  return failed > 0 ? 1 : 0;
}

if (require.main === module) {
  ragReindex(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .finally(() => prisma.$disconnect());
}
