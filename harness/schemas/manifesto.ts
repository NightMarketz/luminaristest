import { z } from 'zod';

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const instante = z.string().datetime();
/** Relativo à pasta de evidência: sem raiz, sem letra de unidade, sem `..`. */
const caminhoRelativo = z.string().min(1).regex(/^(?![\\/])(?![A-Za-z]:)(?!(.*[\\/])?\.\.([\\/]|$))/);

/** BRIEF HARNESS §4.9 (G2–G4): manifesto de evidência. `assinatura` só existe depois do evento `assinado` (fase G). */
export const Manifesto = z.object({
  versao: z.literal(1),
  task_id: z.string(),
  spec_id: z.string(),
  spec_hash: sha256,
  pr: z.number().int(),
  merge_sha: z.string().regex(/^[0-9a-f]{40}$/),
  release: z.string().regex(/^release-\d{8}-\d{4}$/),
  arquivos: z.array(z.object({ caminho: caminhoRelativo, sha256, bytes: z.number().int().nonnegative() })),
  gerado_em: instante,
  assinatura: z.object({ quem: z.literal('dono'), quando: instante, sha256_manifesto: sha256, frase: z.string().min(1) }).optional(),
});
export type Manifesto = z.infer<typeof Manifesto>;
