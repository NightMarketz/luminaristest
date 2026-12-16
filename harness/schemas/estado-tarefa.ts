import { z } from 'zod';
import { CodigoSaida } from './codigo-saida.ts';
import { Estado } from './estado.ts';
import { Evento } from './evento.ts';
import { LinhaAuditoria } from './linha-auditoria.ts';

/** BRIEF HARNESS §4.5 (C5): o estado gravado de uma tarefa. */
export const EstadoTarefa = z.object({
  versao: z.literal(1),
  task_id: z.string(),
  tipo: z.enum(['lacuna', 'no']),
  estado: Estado,
  spec_id: z.string(),
  spec_hash: z.string().optional(),
  autorizacao: z.string().min(1),
  attempt: z.number().int().min(0),
  rodada_revisao: z.number().int().min(0),
  pr: z.number().int().optional(),
  head_sha: z.string().optional(),
  release: z.string().optional(),
  saidas: z.array(z.object({ attempt: z.number().int(), evento: Evento, sha256: z.string(), codigo_declarado: CodigoSaida })),
  atualizado_em: z.string().datetime(),
  /** A linha desta transição, até a trilha a ter (`gravarComTrilha`). Estado parado com ela: a gravação foi interrompida. */
  linha_pendente: LinhaAuditoria.optional(),
});
export type EstadoTarefa = z.infer<typeof EstadoTarefa>;
