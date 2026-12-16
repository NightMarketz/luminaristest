import { createHash } from 'node:crypto';
import { z } from 'zod';

export const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
export const instante = z.string().datetime();
export const nomeDeRelease = z.string().regex(/^release-\d{8}-\d{4}$/);
/** Relativo à pasta de evidência: sem raiz, sem letra de unidade, sem `..` (nem depois de quebra de linha, que o `.` não casa). */
const caminhoRelativo = z.string().min(1).regex(/^(?![\\/])(?![A-Za-z]:)(?!([\s\S]*[\\/])?\.\.([\\/]|$))/);

export const Assinatura = z.object({ quem: z.literal('dono'), quando: instante, sha256_manifesto: sha256, frase: z.string().min(1) });
export type Assinatura = z.infer<typeof Assinatura>;

/**
 * BRIEF HARNESS §4.9 (G2–G4): manifesto de evidência da tarefa. `release` e `assinatura` só existem depois do evento
 * `assinado` (emenda da L-20261203-162316-3216) e por isso ficam fora do hash.
 */
export const Manifesto = z.object({
  versao: z.literal(1),
  task_id: z.string(),
  spec_id: z.string(),
  spec_hash: sha256,
  pr: z.number().int(),
  merge_sha: z.string().regex(/^[0-9a-f]{40}$/),
  release: nomeDeRelease.optional(),
  arquivos: z.array(z.object({ caminho: caminhoRelativo, sha256, bytes: z.number().int().nonnegative() })),
  gerado_em: instante,
  assinatura: Assinatura.optional(),
});
export type Manifesto = z.infer<typeof Manifesto>;

/** JSON com as chaves em ordem, sem espaço: o mesmo conteúdo dá o mesmo texto em qualquer máquina. */
export function canonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  if (valor === null || typeof valor !== 'object') return JSON.stringify(valor);
  const campos = Object.entries(valor as Record<string, unknown>).filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${campos.map(([k, v]) => `${JSON.stringify(k)}:${canonico(v)}`).join(',')}}`;
}

export const hashSem = (objeto: object, fora: readonly string[]): string =>
  createHash('sha256').update(canonico(Object.fromEntries(Object.entries(objeto).filter(([k]) => !fora.includes(k))))).digest('hex');

/** Campos do manifesto da tarefa que NÃO entram no hash: os que se gravam depois dele. Todo o resto entra. */
export const FORA_DO_HASH_DA_TAREFA = ['release', 'assinatura'] as const;

/** Recebe o objeto como lido do disco (já validado), para que campo estranho ao schema também mude o hash. */
export const hashDoManifesto = (manifesto: object): string => hashSem(manifesto, FORA_DO_HASH_DA_TAREFA);
