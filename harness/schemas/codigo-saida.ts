import { z } from 'zod';

/** BRIEF HARNESS §4.1 (C2). O agente declara; o motor decide o código final e só emite `SUCCESS` em `DONE`. */
export const CodigoSaida = z.enum([
  'SUCCESS', 'BLOCKED_AMBIGUITY', 'SCOPE_EXCEEDED', 'GATE_FAILED', 'LOOP_DETECTED',
  'BUDGET_EXCEEDED', 'NEEDS_HUMAN', 'INFRA_ERROR', 'NOT_REPRODUCED',
]);
export type CodigoSaida = z.infer<typeof CodigoSaida>;
