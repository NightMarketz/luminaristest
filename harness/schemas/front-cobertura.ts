import { z } from 'zod';

const Globs = z.array(z.string().min(1)).min(1);

/**
 * BRIEF HARNESS-COBERTURA-FRONT §4.1: a forma de `harness/gates/front-cobertura.json`. Quem lê o JSON em execução é o
 * `harness/gates/front-papeis.mjs` (que roda só com `node:` e confere a forma à mão); este esquema é a prova de forma.
 */
export const FrontCobertura = z.strictObject({
  versao: z.literal(1),
  escopo: Globs,
  fora: z.array(z.strictObject({
    nome: z.enum(['teste', 'gerado', 'so-tipos', 'barril', 'so-visual']),
    motivo: z.string().min(1),
    globs: Globs.optional(),
    predicado: z.enum(['soTipos', 'barril', 'soVisual']).optional(),
  })).min(1),
  soVisual: z.array(z.string().min(1)),
  papeis: z.array(z.strictObject({
    papel: z.enum(['hook', 'logica', 'pagina', 'componente']),
    globs: Globs,
    regra: z.enum(['teste-direto', 'alcance']),
  })).min(1),
});
export type FrontCobertura = z.infer<typeof FrontCobertura>;
