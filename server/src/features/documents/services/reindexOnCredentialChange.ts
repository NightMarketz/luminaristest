/**
 * RAG-PR-C item 21: serviço de integração. O `LlmCredentialService` (teammates) não conhece `documents`; aqui, depois
 * do commit de `create`/`remove`, a reindexação do próprio usuário é agendada. Só a forma do serviço é pedida (quem o
 * liga é a factory), sem importar `teammates`.
 */
import type { DocumentReindexService } from './DocumentReindexService';

type Commands<Actor, Input, View, Provider> = {
  create(actor: Actor, input: Input): Promise<View>;
  list(actor: Actor): Promise<View[]>;
  remove(actor: Actor, id: string): Promise<void>;
  findApiKey(userId: string, provider: Provider): Promise<string | null>;
};

export function reindexOnCredentialChange<Actor extends { id: string }, Input, View, Provider>(
  credentials: Commands<Actor, Input, View, Provider>,
  reindex: Pick<DocumentReindexService, 'scheduleForUser'>,
): Commands<Actor, Input, View, Provider> {
  return {
    list: (actor) => credentials.list(actor),
    findApiKey: (userId, provider) => credentials.findApiKey(userId, provider),
    create: async (actor, input) => {
      const view = await credentials.create(actor, input);
      reindex.scheduleForUser(actor.id);
      return view;
    },
    remove: async (actor, id) => {
      await credentials.remove(actor, id);
      reindex.scheduleForUser(actor.id);
    },
  };
}
