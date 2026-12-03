import { z } from 'zod';

const teto = z.number().int().positive();

/** BRIEF HARNESS §4.6 (C6, I2): a forma de `harness/limits.json`. */
export const Limites = z.object({
  versao: z.literal(1),
  posse_h: teto,
  despachos_max: teto,
  sessoes_dia: teto,
  rodadas_revisao: teto,
  vagas_pesadas: teto,
  builders_paralelos: teto,
  orcamento: z.object({ percentil: z.number().int().min(1).max(100), fator: z.number().positive(), janela_dias: teto }),
});
export type Limites = z.infer<typeof Limites>;
