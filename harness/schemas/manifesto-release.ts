import { z } from 'zod';
import { Assinatura, hashSem, instante, nomeDeRelease, sha256 } from './manifesto.ts';

/**
 * BRIEF HARNESS §4.9 (emenda da L-20261203-162316-3216, F-HAR-8 a): o pacote de um release. O nome nasce aqui, ao montar o
 * pacote, e o deploy cria a tag com ele. `sha256_manifesto` de cada tarefa é o `hashDoManifesto` do manifesto dela.
 */
export const ManifestoRelease = z.object({
  versao: z.literal(1),
  release: nomeDeRelease,
  tarefas: z.array(z.object({ task_id: z.string(), sha256_manifesto: sha256 })).min(1)
    .refine((t) => new Set(t.map((x) => x.task_id)).size === t.length, 'task_id repetido no release'),
  gerado_em: instante,
  assinatura: Assinatura.optional(),
});
export type ManifestoRelease = z.infer<typeof ManifestoRelease>;

/** Aqui o `release` é o nome do pacote e entra no hash: só a assinatura fica fora. */
export const hashDoManifestoDeRelease = (manifesto: object): string => hashSem(manifesto, ['assinatura']);
