import { z } from 'zod';

/** Eventos que o motor aceita (ADR-HARNESS §2.4). */
export const Evento = z.enum([
  'spec_entregue', 'incidente_critico', 'plano_aprovado', 'despacho', 'saida_lida', 'ci_verde', 'ci_vermelho',
  'revisao_pass', 'revisao_reprova', 'merge_observado', 'e2e_ok', 'pacote_pronto', 'assinado', 'ambiguidade',
  'limite', 'e2e_falhou', 'pr_fechado', 'assinatura_recusada', 'dono_libera', 'dono_cancela',
]);
export type Evento = z.infer<typeof Evento>;
