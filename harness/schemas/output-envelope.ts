import { z } from 'zod';
import { CodigoSaida } from './codigo-saida.ts';
import { InputEnvelope } from './input-envelope.ts';

/** BRIEF HARNESS §4.4 (C3, F-HAR-5): o que a sessão grava em `.harness/saida/<attempt>.json`. Campo a mais é recusado. */
export const OutputEnvelope = z.strictObject({
  versao: z.literal(1),
  task_id: z.string(),
  attempt: z.number().int().min(1),
  /** O papel de quem escreve o envelope. É declaração dele: barra engano, não fraude. */
  papel: InputEnvelope.shape.role,
  codigo_declarado: CodigoSaida,
  branch: z.string(),
  head_sha: z.string().regex(/^[0-9a-f]{40}$/).optional(),
  pr: z.number().int().optional(),
  arquivos_tocados: z.array(z.string()),
  gates_locais: z.array(z.strictObject({ nome: z.string(), exit: z.number().int() })),
  bloqueio: z.strictObject({ pergunta: z.string(), opcoes: z.array(z.string()).min(2) }).optional(),
  lacunas_registradas: z.array(z.string()),
  resumo: z.string().max(2000),
}).refine((e) => e.codigo_declarado !== 'BLOCKED_AMBIGUITY' || e.bloqueio, 'BLOCKED_AMBIGUITY exige bloqueio');
export type OutputEnvelope = z.infer<typeof OutputEnvelope>;
