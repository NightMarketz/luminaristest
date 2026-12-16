import { z } from 'zod';
import { Estado } from './estado.ts';
import { Evento } from './evento.ts';

/** BRIEF HARNESS §4.5 (G6): uma linha da trilha JSONL, que só acrescenta. */
export const LinhaAuditoria = z.object({
  versao: z.literal(1),
  ts: z.string().datetime(),
  ator: z.enum(['motor', 'hook', 'dono']),
  tipo: z.enum(['transicao', 'acao']),
  task_id: z.string().optional(),
  de: Estado.optional(),
  para: Estado.optional(),
  evento: Evento.optional(),
  ferramenta: z.string().optional(),
  arquivos: z.array(z.string()).optional(),
  comando: z.string().max(500).optional(), // já sanitizado (H2/J3)
  exit: z.number().int().optional(),
  custo: z.object({ tokens: z.number().int() }).optional(),
});
export type LinhaAuditoria = z.infer<typeof LinhaAuditoria>;
